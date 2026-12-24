const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const Module = require("node:module");
const { test } = require("node:test");

const serverKey = "midtrans-test-server-key";
const orderId = "1b3c2a8e-99e9-4bf8-83ef-2a347093f815";
const transaction = {
  id: 4,
  orderId,
  midtransOrderId: orderId,
  totalBelanja: 22000,
  status: "pending",
};
const updates = [];

const originalLoad = Module._load;
Module._load = function loadWithTransactionMocks(request, parent, isMain) {
  if (
    request === "../repositories/transaction.repository" &&
    parent.filename.endsWith("transaction.controller.js")
  ) {
    return {
      getTransactionByMidtransOrderId: async () => transaction,
      updateTransactionStatus: async (...args) => updates.push(args),
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const controller = require("../src/controllers/transaction.controller");
Module._load = originalLoad;

test("accepts a valid signed UUID payment notification and returns HTTP 200", async (t) => {
  const originalServerKey = process.env.SERVER_KEY_MIDTRANS;
  t.after(() => {
    if (originalServerKey === undefined) delete process.env.SERVER_KEY_MIDTRANS;
    else process.env.SERVER_KEY_MIDTRANS = originalServerKey;
  });
  process.env.SERVER_KEY_MIDTRANS = serverKey;
  updates.length = 0;

  const notification = {
    order_id: orderId,
    status_code: "200",
    gross_amount: "22000.00",
    transaction_status: "settlement",
    fraud_status: "accept",
  };
  notification.signature_key = crypto
    .createHash("sha512")
    .update(
      `${notification.order_id}${notification.status_code}${notification.gross_amount}${serverKey}`
    )
    .digest("hex");

  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  await controller.midtransNotification({ body: notification }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.status, "paid");
  assert.deepEqual(updates, [[transaction.id, "paid"]]);
});
