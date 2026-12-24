const assert = require("node:assert/strict");
const { test } = require("node:test");
const prisma = require("../src/config/prisma");
const transactionRepository = require("../src/repositories/transaction.repository");

test("persists a transaction with its user, line items, and UUID order ID", async () => {
  const originalTransaction = prisma.$transaction;
  let createdData;
  const reservations = [];

  prisma.$transaction = async (callback) =>
    callback({
      product: {
        findMany: async () => [{ id: 8, price: 11000 }],
        updateMany: async (query) => {
          reservations.push(query);
          return { count: 1 };
        },
      },
      transaction: {
        create: async ({ data }) => {
          createdData = data;
          return { id: 4, ...data };
        },
      },
    });

  try {
    const result = await transactionRepository.createTransactions(
      17,
      [{ product_id: 8, quantity: 2 }],
      {
        orderType: "dine_in",
        tableNumber: "12",
      }
    );

    assert.match(
      createdData.orderId,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    assert.equal(createdData.midtransOrderId, createdData.orderId);
    assert.equal(createdData.userId, 17);
    assert.equal(createdData.orderType, "dine_in");
    assert.equal(createdData.tableNumber, "12");
    assert.equal(createdData.stockDeducted, true);
    assert.deepEqual(createdData.items.create, [
      { productId: 8, quantity: 2, price: 11000 },
    ]);
    assert.deepEqual(reservations, [
      {
        where: { id: 8, stock: { gte: 2 } },
        data: { stock: { decrement: 2 } },
      },
    ]);
    assert.equal(result.transaction.totalBelanja, 24200);
  } finally {
    prisma.$transaction = originalTransaction;
  }
});

test("rejects orders that cannot reserve enough stock", async () => {
  const originalTransaction = prisma.$transaction;
  let created = false;
  prisma.$transaction = async (callback) =>
    callback({
      product: {
        findMany: async () => [{ id: 8, price: 11000 }],
        updateMany: async () => ({ count: 0 }),
      },
      transaction: {
        create: async () => {
          created = true;
        },
      },
    });

  try {
    await assert.rejects(
      transactionRepository.createTransactions(
        17,
        [{ product_id: 8, quantity: 2 }],
        { orderType: "takeaway" }
      ),
      { status: 409, message: "One or more products are out of stock" }
    );
    assert.equal(created, false);
  } finally {
    prisma.$transaction = originalTransaction;
  }
});

test("releases a pending order's reserved stock exactly once on failure", async () => {
  const originalTransaction = prisma.$transaction;
  const transaction = { status: "pending", stockDeducted: true };
  const restocks = [];
  prisma.$transaction = async (callback) =>
    callback({
      transaction: {
        findUnique: async () => ({ ...transaction }),
        updateMany: async ({ where, data }) => {
          if (
            transaction.status !== where.status ||
            transaction.stockDeducted !== where.stockDeducted
          ) {
            return { count: 0 };
          }
          Object.assign(transaction, data);
          return { count: 1 };
        },
      },
      transactionItem: {
        findMany: async () => [{ productId: 8, quantity: 2 }],
      },
      product: {
        update: async (query) => restocks.push(query),
      },
    });

  try {
    await transactionRepository.updateTransactionStatus(4, "failed");
    await transactionRepository.updateTransactionStatus(4, "expired");

    assert.deepEqual(transaction, { status: "expired", stockDeducted: false });
    assert.equal(restocks.length, 1);
    assert.deepEqual(restocks[0], {
      where: { id: 8 },
      data: { stock: { increment: 2 } },
    });
  } finally {
    prisma.$transaction = originalTransaction;
  }
});

test("filters and sorts the admin transaction list with database pagination", async () => {
  const originalFindMany = prisma.transaction.findMany;
  const originalCount = prisma.transaction.count;
  let listQuery;
  let countQuery;
  const filters = {
    search: "ayu@example.test",
    sortBy: "totalBelanja",
    sortOrder: "asc",
  };
  prisma.transaction.findMany = async (query) => {
    listQuery = query;
    return [];
  };
  prisma.transaction.count = async (query) => {
    countQuery = query;
    return 0;
  };

  try {
    await transactionRepository.getAllTransactions(15, 15, filters);
    await transactionRepository.getCountTransactions(filters);

    assert.equal(listQuery.skip, 15);
    assert.equal(listQuery.take, 15);
    assert.deepEqual(listQuery.orderBy, [
      { totalBelanja: "asc" },
      { id: "desc" },
    ]);
    assert.equal(
      listQuery.where.OR[2].user.is.OR[1].email.contains,
      filters.search
    );
    assert.deepEqual(countQuery.where, listQuery.where);
  } finally {
    prisma.transaction.findMany = originalFindMany;
    prisma.transaction.count = originalCount;
  }
});
