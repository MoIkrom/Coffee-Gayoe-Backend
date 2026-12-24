const crypto = require("crypto");

function getMidtransConfig() {
  const serverKey = process.env.SERVER_KEY_MIDTRANS;
  if (!serverKey) {
    const error = new Error("Midtrans server key is not configured");
    error.status = 503;
    throw error;
  }

  const production = process.env.MIDTRANS_IS_PRODUCTION === "true";
  return {
    serverKey,
    snapUrl: production
      ? "https://app.midtrans.com/snap/v1/transactions"
      : "https://app.sandbox.midtrans.com/snap/v1/transactions",
    apiUrl: production
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com",
  };
}

function authorizationHeader(serverKey) {
  return `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
}

async function midtransRequest(url, serverKey, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: authorizationHeader(serverKey),
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(15000),
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(
      body?.status_message || "Midtrans could not process the payment request"
    );
    error.status = 502;
    throw error;
  }
  return body;
}

async function createSnapTransaction({ orderId, amount, items, customer }) {
  const config = getMidtransConfig();
  const frontendUrl = process.env.FRONTEND_URL;
  if (!frontendUrl) {
    const error = new Error("Frontend URL is not configured");
    error.status = 503;
    throw error;
  }

  const returnUrl = new URL("/payment/result", frontendUrl);
  returnUrl.searchParams.set("order_id", orderId);

  const itemDetails = items.map((item) => ({
    id: String(item.productId),
    price: item.price,
    quantity: item.quantity,
    name: item.product.productName.slice(0, 50),
  }));
  const subtotal = itemDetails.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );
  const tax = amount - subtotal;
  if (tax > 0) {
    itemDetails.push({
      id: "tax",
      price: tax,
      quantity: 1,
      name: "Tax",
    });
  }

  return midtransRequest(config.snapUrl, config.serverKey, {
    method: "POST",
    body: JSON.stringify({
      transaction_details: {
        order_id: orderId,
        gross_amount: amount,
      },
      item_details: itemDetails,
      customer_details: {
        first_name: (customer.username || "Coffee Gayoe customer").slice(0, 50),
        email: customer.email,
      },
      callbacks: {
        finish: returnUrl.toString(),
        unfinish: returnUrl.toString(),
        error: returnUrl.toString(),
      },
    }),
  });
}

async function getTransactionStatus(orderId) {
  const config = getMidtransConfig();
  return midtransRequest(
    `${config.apiUrl}/v2/${encodeURIComponent(orderId)}/status`,
    config.serverKey,
    { method: "GET" }
  );
}

function verifyNotificationSignature(notification, serverKey) {
  if (
    !notification ||
    typeof notification.order_id !== "string" ||
    typeof notification.status_code !== "string" ||
    typeof notification.gross_amount !== "string" ||
    typeof notification.signature_key !== "string" ||
    !serverKey
  ) {
    return false;
  }

  const expected = crypto
    .createHash("sha512")
    .update(
      `${notification.order_id}${notification.status_code}${notification.gross_amount}${serverKey}`
    )
    .digest("hex");
  const received = Buffer.from(notification.signature_key, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  return (
    received.length === expectedBuffer.length &&
    crypto.timingSafeEqual(received, expectedBuffer)
  );
}

function mapPaymentStatus(status) {
  if (status === "settlement" || status === "capture") return "paid";
  if (status === "pending") return "pending";
  if (status === "expire") return "expired";
  if (status === "refund" || status === "partial_refund") return "refunded";
  if (status === "cancel" || status === "deny" || status === "failure") {
    return "failed";
  }
  return null;
}

module.exports = {
  createSnapTransaction,
  getTransactionStatus,
  mapPaymentStatus,
  verifyNotificationSignature,
};
