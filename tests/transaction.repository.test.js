const assert = require("node:assert/strict");
const { test } = require("node:test");
const prisma = require("../src/config/prisma");
const transactionRepository = require("../src/repositories/transaction.repository");

test("persists a transaction with its user, line items, and UUID order ID", async () => {
  const originalFindMany = prisma.product.findMany;
  const originalCreate = prisma.transaction.create;
  let createdData;

  prisma.product.findMany = async () => [{ id: 8, price: 11000 }];
  prisma.transaction.create = async ({ data }) => {
    createdData = data;
    return { id: 4, ...data };
  };

  try {
    const result = await transactionRepository.createTransactions(17, [
      { product_id: 8, quantity: 2 },
    ]);

    assert.match(
      createdData.orderId,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    assert.equal(createdData.midtransOrderId, createdData.orderId);
    assert.equal(createdData.userId, 17);
    assert.deepEqual(createdData.items.create, [
      { productId: 8, quantity: 2, price: 11000 },
    ]);
    assert.equal(result.transaction.totalBelanja, 24200);
  } finally {
    prisma.product.findMany = originalFindMany;
    prisma.transaction.create = originalCreate;
  }
});
