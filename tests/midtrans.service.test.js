const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  createSnapTransaction,
  getTransactionIdFromOrderId,
  mapPaymentStatus
} = require("../src/services/midtrans");

test("creates a hosted payment link without requiring frontend callbacks", async (t) => {
  const originalFetch = global.fetch;
  const originalServerKey = process.env.SERVER_KEY_MIDTRANS;
  const originalProduction = process.env.MIDTRANS_IS_PRODUCTION;
  const originalFrontendUrl = process.env.FRONTEND_URL;
  let sentPayload;

  t.after(() => {
    global.fetch = originalFetch;
    if (originalServerKey === undefined) delete process.env.SERVER_KEY_MIDTRANS;
    else process.env.SERVER_KEY_MIDTRANS = originalServerKey;
    if (originalProduction === undefined)
      delete process.env.MIDTRANS_IS_PRODUCTION;
    else process.env.MIDTRANS_IS_PRODUCTION = originalProduction;
    if (originalFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = originalFrontendUrl;
  });

  process.env.SERVER_KEY_MIDTRANS = "sandbox-server-key";
  process.env.MIDTRANS_IS_PRODUCTION = "false";
  delete process.env.FRONTEND_URL;
  global.fetch = async (url, options) => {
    sentPayload = JSON.parse(options.body);
    assert.equal(url, "https://app.sandbox.midtrans.com/snap/v1/transactions");
    return {
      ok: true,
      json: async () => ({
        token: "snap-token",
        redirect_url:
          "https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token"
      })
    };
  };

  const result = await createSnapTransaction({
    orderId: "42",
    amount: 19800,
    items: [
      {
        productId: 7,
        price: 18000,
        quantity: 1,
        product: { productName: "Kopi Gayo" }
      }
    ],
    customer: { username: "Ayu", email: "ayu@example.test" }
  });

  assert.equal(
    result.redirect_url,
    "https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token"
  );
  assert.equal(sentPayload.callbacks, undefined);
  assert.equal(sentPayload.transaction_details.gross_amount, 19800);
  assert.equal(sentPayload.transaction_details.order_id, "42");
});

test("adds the order result callback when the frontend origin is configured", async (t) => {
  const originalFetch = global.fetch;
  const originalServerKey = process.env.SERVER_KEY_MIDTRANS;
  const originalProduction = process.env.MIDTRANS_IS_PRODUCTION;
  const originalFrontendUrl = process.env.FRONTEND_URL;
  let sentPayload;

  t.after(() => {
    global.fetch = originalFetch;
    if (originalServerKey === undefined) delete process.env.SERVER_KEY_MIDTRANS;
    else process.env.SERVER_KEY_MIDTRANS = originalServerKey;
    if (originalProduction === undefined)
      delete process.env.MIDTRANS_IS_PRODUCTION;
    else process.env.MIDTRANS_IS_PRODUCTION = originalProduction;
    if (originalFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = originalFrontendUrl;
  });

  process.env.SERVER_KEY_MIDTRANS = "sandbox-server-key";
  process.env.MIDTRANS_IS_PRODUCTION = "false";
  process.env.FRONTEND_URL = "https://coffee-gayoe.vercel.app";
  global.fetch = async (...args) => {
    sentPayload = JSON.parse(args[1].body);
    return {
      ok: true,
      json: async () => ({
        token: "snap-token",
        redirect_url:
          "https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token"
      })
    };
  };

  await createSnapTransaction({
    orderId: "42",
    amount: 19800,
    items: [
      {
        productId: 7,
        price: 18000,
        quantity: 1,
        product: { productName: "Kopi Gayo" }
      }
    ],
    customer: { username: "Ayu", email: "ayu@example.test" }
  });

  const resultUrl =
    "https://coffee-gayoe.vercel.app/payment/result?order_id=42";
  assert.deepEqual(sentPayload.callbacks, {
    finish: resultUrl,
    unfinish: resultUrl,
    error: resultUrl
  });
});

test("rejects a Snap response with a non-Midtrans redirect URL", async (t) => {
  const originalFetch = global.fetch;
  const originalServerKey = process.env.SERVER_KEY_MIDTRANS;
  const originalProduction = process.env.MIDTRANS_IS_PRODUCTION;
  const originalFrontendUrl = process.env.FRONTEND_URL;

  t.after(() => {
    global.fetch = originalFetch;
    if (originalServerKey === undefined) delete process.env.SERVER_KEY_MIDTRANS;
    else process.env.SERVER_KEY_MIDTRANS = originalServerKey;
    if (originalProduction === undefined)
      delete process.env.MIDTRANS_IS_PRODUCTION;
    else process.env.MIDTRANS_IS_PRODUCTION = originalProduction;
    if (originalFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = originalFrontendUrl;
  });

  process.env.SERVER_KEY_MIDTRANS = "sandbox-server-key";
  process.env.MIDTRANS_IS_PRODUCTION = "false";
  delete process.env.FRONTEND_URL;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ redirect_url: "https://example.test/checkout" })
  });

  await assert.rejects(
    createSnapTransaction({
      orderId: "42",
      amount: 19800,
      items: [
        {
          productId: 7,
          price: 18000,
          quantity: 1,
          product: { productName: "Kopi Gayo" }
        }
      ],
      customer: { username: "Ayu", email: "ayu@example.test" }
    }),
    { message: "Midtrans did not return a valid payment URL", status: 502 }
  );
});

test("maps capture status using Midtrans fraud status", () => {
  assert.equal(mapPaymentStatus("capture", "accept"), "paid");
  assert.equal(mapPaymentStatus("capture", "challenge"), "pending");
});

test("extracts transaction IDs from current and legacy Midtrans order IDs", () => {
  assert.equal(getTransactionIdFromOrderId("42"), 42);
  assert.equal(getTransactionIdFromOrderId("42-k9z2x"), 42);
  assert.equal(getTransactionIdFromOrderId("0"), null);
  assert.equal(getTransactionIdFromOrderId("not-an-order"), null);
});
