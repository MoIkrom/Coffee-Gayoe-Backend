const prisma = require("../config/prisma");
const { Prisma } = require("@prisma/client");
const { randomUUID } = require("crypto");

const transactionDetailsInclude = {
  items: { include: { product: true } },
  user: { select: { id: true, username: true, email: true } },
};

function getTransactionWhere(search) {
  if (!search) return {};

  const searchConditions = [
    { midtransOrderId: { contains: search, mode: "insensitive" } },
    { status: { contains: search, mode: "insensitive" } },
    {
      user: {
        is: {
          OR: [
            { username: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        },
      },
    },
  ];
  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      search
    )
  ) {
    searchConditions.push({ orderId: search });
  }
  if (/^\d+$/.test(search)) {
    const transactionId = Number(search);
    if (Number.isSafeInteger(transactionId)) {
      searchConditions.push({ id: transactionId });
    }
  }
  return { OR: searchConditions };
}

function getTransactionOrderBy(sortBy, sortOrder) {
  const field = {
    createdAt: "createdAt",
    totalBelanja: "totalBelanja",
    orderId: "orderId",
    status: "status",
  }[sortBy];
  return [{ [field]: sortOrder }, { id: "desc" }];
}

module.exports = {
  createTransactions: async (userId, items, fulfillment) => {
    const productIds = [
      ...new Set(items.map((item) => Number(item.product_id))),
    ];
    const orderId = randomUUID();
    const transaction = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, price: true },
      });
      const productsById = new Map(
        products.map((product) => [product.id, product])
      );
      if (productsById.size !== productIds.length) {
        const error = new Error("One or more products do not exist");
        error.status = 400;
        throw error;
      }

      const transactionItems = items.map((item) => ({
        productId: Number(item.product_id),
        quantity: Number(item.quantity),
        price: productsById.get(Number(item.product_id)).price,
      }));
      const quantitiesByProduct = transactionItems.reduce((totals, item) => {
        totals.set(
          item.productId,
          (totals.get(item.productId) || 0) + item.quantity
        );
        return totals;
      }, new Map());
      const subtotal = transactionItems.reduce(
        (total, item) => total + item.price * item.quantity,
        0
      );
      const totalBelanja = subtotal + Math.round(subtotal * 0.1);
      if (!Number.isSafeInteger(totalBelanja) || totalBelanja > 2147483647) {
        const error = new Error(
          "Transaction total exceeds the supported range"
        );
        error.status = 400;
        throw error;
      }

      for (const [productId, quantity] of quantitiesByProduct) {
        const reservation = await tx.product.updateMany({
          where: { id: productId, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });
        if (reservation.count !== 1) {
          const error = new Error("One or more products are out of stock");
          error.status = 409;
          throw error;
        }
      }

      return tx.transaction.create({
        data: {
          orderId,
          midtransOrderId: orderId,
          userId: Number(userId),
          totalBelanja,
          status: "pending",
          orderType: fulfillment.orderType,
          deliveryAddress: fulfillment.deliveryAddress,
          tableNumber: fulfillment.tableNumber,
          stockDeducted: true,
          items: { create: transactionItems },
        },
        include: { items: true },
      });
    });
    return { transaction };
  },
  getTransactionDetails: (transactionId) =>
    prisma.transaction.findUnique({
      where: { id: Number(transactionId) },
      include: transactionDetailsInclude,
    }),
  getTransactionByOrderId: (orderId) =>
    prisma.transaction.findUnique({
      where: { orderId },
      include: transactionDetailsInclude,
    }),
  getTransactionByMidtransOrderId: (midtransOrderId) =>
    prisma.transaction.findUnique({
      where: { midtransOrderId },
      include: transactionDetailsInclude,
    }),
  updateTransactionStatus: (transactionId, status) =>
    prisma.$transaction(async (tx) => {
      const current = await tx.transaction.findUnique({
        where: { id: Number(transactionId) },
        select: { status: true, stockDeducted: true },
      });
      if (!current) {
        const error = new Error("Transaction not found");
        error.status = 404;
        throw error;
      }

      const releaseStock =
        current.stockDeducted && ["failed", "expired"].includes(status);
      const updated = await tx.transaction.updateMany({
        where: {
          id: Number(transactionId),
          status: current.status,
          stockDeducted: current.stockDeducted,
        },
        data: {
          status,
          ...(releaseStock && { stockDeducted: false }),
        },
      });
      if (!updated.count) {
        const latest = await tx.transaction.findUnique({
          where: { id: Number(transactionId) },
          select: { status: true },
        });
        return latest.status;
      }

      if (releaseStock) {
        const items = await tx.transactionItem.findMany({
          where: { transactionId: Number(transactionId) },
          select: { productId: true, quantity: true },
        });
        for (const item of items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
      return status;
    }),
  getDashboardReport: async ({ from, to, bucket, timezone }) => {
    const paidStatuses = ["paid", "settlement", "capture"];
    const dateFormat =
      bucket === "hour"
        ? 'YYYY-MM-DD"T"HH24:00'
        : bucket === "month"
        ? "YYYY-MM"
        : "YYYY-MM-DD";
    const period = Prisma.sql`
      date_trunc(${bucket}, t.created_at AT TIME ZONE ${timezone})
    `;

    const [paid, pendingOrders, trend, topProducts] = await Promise.all([
      prisma.transaction.aggregate({
        where: {
          createdAt: { gte: from, lt: to },
          status: { in: paidStatuses },
        },
        _sum: { totalBelanja: true },
        _count: { _all: true },
      }),
      prisma.transaction.count({
        where: {
          createdAt: { gte: from, lt: to },
          status: "pending",
        },
      }),
      prisma.$queryRaw`
        SELECT
          to_char(${period}, ${dateFormat}) AS "period",
          SUM(t.total_belanja)::bigint AS "revenue",
          COUNT(*)::int AS "orders"
        FROM transactions t
        WHERE t.created_at >= ${from}
          AND t.created_at < ${to}
          AND t.status IN ('paid', 'settlement', 'capture')
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      prisma.$queryRaw`
        SELECT
          p.id,
          p.product_name AS "productName",
          SUM(ti.quantity)::int AS "quantity",
          SUM(ti.quantity * ti.price)::bigint AS "revenue"
        FROM transaction_items ti
        INNER JOIN transactions t ON t.id = ti.transaction_id
        INNER JOIN products p ON p.id = ti.product_id
        WHERE t.created_at >= ${from}
          AND t.created_at < ${to}
          AND t.status IN ('paid', 'settlement', 'capture')
        GROUP BY p.id, p.product_name
        ORDER BY SUM(ti.quantity) DESC, SUM(ti.quantity * ti.price) DESC
        LIMIT 5
      `,
    ]);

    return {
      summary: {
        paidIncome: paid._sum.totalBelanja || 0,
        paidOrders: paid._count._all,
        pendingOrders,
      },
      trend: trend.map((row) => ({
        period: row.period,
        revenue: Number(row.revenue),
        orders: row.orders,
      })),
      topProducts: topProducts.map((row) => ({
        id: row.id,
        productName: row.productName,
        quantity: row.quantity,
        revenue: Number(row.revenue),
      })),
    };
  },
  getCountTransactions: (filters = {}) =>
    prisma.transaction.count({ where: getTransactionWhere(filters.search) }),
  getAllTransactions: async (offset, limit, filters = {}) => {
    const data = await prisma.transaction.findMany({
      where: getTransactionWhere(filters.search),
      skip: offset,
      take: limit,
      include: {
        items: { include: { product: true } },
        user: { select: { id: true, username: true, email: true } },
      },
      orderBy: getTransactionOrderBy(
        filters.sortBy || "createdAt",
        filters.sortOrder || "desc"
      ),
    });
    return { status: 200, data };
  },
  getCountHistory: (userId) =>
    prisma.transaction.count({ where: { userId: Number(userId) } }),
  getHistory: async (id, offset, limit) => {
    const data = await prisma.transaction.findMany({
      where: { userId: Number(id) },
      skip: offset,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        items: {
          include: {
            product: {
              select: { productName: true, price: true, image: true },
            },
          },
        },
      },
    });
    return { status: 200, data };
  },
};
