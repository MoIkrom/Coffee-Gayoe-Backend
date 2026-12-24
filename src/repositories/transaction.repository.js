const prisma = require("../config/prisma");
const { Prisma } = require("@prisma/client");
const { randomUUID } = require("crypto");

const transactionDetailsInclude = {
  items: { include: { product: true } },
  user: { select: { id: true, username: true, email: true } },
};

module.exports = {
  createTransactions: async (userId, items) => {
    const productIds = [
      ...new Set(items.map((item) => Number(item.product_id))),
    ];
    const products = await prisma.product.findMany({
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

    const transactionItems = items.map((item) => {
      const productId = Number(item.product_id);
      const quantity = Number(item.quantity);
      return {
        productId,
        quantity,
        price: productsById.get(productId).price,
      };
    });
    const subtotal = transactionItems.reduce(
      (total, item) => total + item.price * item.quantity,
      0
    );
    const totalBelanja = subtotal + Math.round(subtotal * 0.1);
    if (!Number.isSafeInteger(totalBelanja) || totalBelanja > 2147483647) {
      const error = new Error("Transaction total exceeds the supported range");
      error.status = 400;
      throw error;
    }

    const orderId = randomUUID();
    const transaction = await prisma.transaction.create({
      data: {
        orderId,
        midtransOrderId: orderId,
        userId: Number(userId),
        totalBelanja,
        status: "pending",
        items: { create: transactionItems },
      },
      include: { items: true },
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
    prisma.transaction.update({
      where: { id: Number(transactionId) },
      data: { status },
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
  getCountTransactions: () => prisma.transaction.count(),
  getAllTransactions: async (offset, limit) => {
    const data = await prisma.transaction.findMany({
      skip: offset,
      take: limit,
      include: {
        items: { include: { product: true } },
        user: { select: { id: true, username: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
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
