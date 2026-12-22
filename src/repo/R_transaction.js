const prisma = require("../config/prisma");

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
    const totalBelanja = transactionItems.reduce(
      (total, item) => total + item.price * item.quantity,
      0
    );
    if (!Number.isSafeInteger(totalBelanja) || totalBelanja > 2147483647) {
      const error = new Error("Transaction total exceeds the supported range");
      error.status = 400;
      throw error;
    }

    const transaction = await prisma.transaction.create({
      data: {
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
      include: {
        items: { include: { product: true } },
        user: { select: { id: true, username: true, email: true } },
      },
    }),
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
