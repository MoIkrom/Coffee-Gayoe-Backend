const assert = require("assert");
const http = require("http");
const app = require("../index");

const routeModules = {
  auth: require("../src/routes/authentication.routes"),
  users: require("../src/routes/users.routes"),
  products: require("../src/routes/product.routes"),
  transactions: require("../src/routes/transaction.routes"),
  cart: require("../src/routes/cart.routes"),
  promos: require("../src/routes/promo.routes"),
};
const midtrans = require("../src/services/midtrans");

const expectedRoutes = {
  auth: [
    "POST /",
    "POST /refresh",
    "POST /password-reset/request",
    "POST /password-reset/confirm",
    "DELETE /",
  ],
  users: [
    "POST /",
    "POST /admins",
    "GET /profile",
    "PATCH /profile/:id",
    "PATCH /password",
    "GET /",
    "GET /:id",
    "PATCH /:id",
    "DELETE /:id",
  ],
  products: ["GET /", "POST /", "PUT /:id", "GET /:id", "DELETE /:id"],
  transactions: [
    "GET /reports",
    "POST /midtrans/notification",
    "GET /",
    "POST /",
    "GET /history/:id",
    "GET /:id/status",
  ],
  cart: ["POST /"],
  promos: ["GET /", "GET /:id", "POST /", "PATCH /:id", "DELETE /:id"],
};

function routeList(router) {
  return router.stack
    .filter((layer) => layer.route)
    .flatMap((layer) =>
      Object.keys(layer.route.methods).map(
        (method) => `${method.toUpperCase()} ${layer.route.path}`
      )
    )
    .sort();
}

function assertAdminCreationRequiresAdmin() {
  const adminCreateLayer = routeModules.users.stack.find(
    (layer) => layer.route && layer.route.path === "/admins"
  );
  assert.ok(adminCreateLayer, "admin creation route should be registered");

  const roleGuard = adminCreateLayer.route.stack[1].handle;
  let statusCode;
  let responseBody;
  let nextCalled = false;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  roleGuard({ userPayload: { role: "user" } }, response, () => {
    nextCalled = true;
  });
  assert.strictEqual(statusCode, 403, "regular users must be forbidden");
  assert.strictEqual(responseBody.msg, "Forbidden");
  assert.strictEqual(nextCalled, false);

  roleGuard({ userPayload: { role: "admin" } }, response, () => {
    nextCalled = true;
  });
  assert.strictEqual(nextCalled, true, "admins should pass the role guard");
}

function assertMidtransHelpers() {
  const crypto = require("crypto");
  const notification = {
    order_id: "42",
    status_code: "200",
    gross_amount: "27500.00",
  };
  notification.signature_key = crypto
    .createHash("sha512")
    .update(
      `${notification.order_id}${notification.status_code}${notification.gross_amount}test-server-key`
    )
    .digest("hex");

  assert.strictEqual(
    midtrans.verifyNotificationSignature(notification, "test-server-key"),
    true
  );
  assert.strictEqual(
    midtrans.verifyNotificationSignature(notification, "wrong-server-key"),
    false
  );
  assert.strictEqual(midtrans.mapPaymentStatus("settlement"), "paid");
  assert.strictEqual(midtrans.mapPaymentStatus("capture", "accept"), "paid");
  assert.strictEqual(
    midtrans.mapPaymentStatus("capture", "challenge"),
    "pending"
  );
  assert.strictEqual(midtrans.mapPaymentStatus("expire"), "expired");
  assert.strictEqual(midtrans.mapPaymentStatus("refund"), "refunded");
  assert.strictEqual(midtrans.mapPaymentStatus("pending"), "pending");
}

function request(server, method, route, body) {
  const address = server.address();
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: address.port,
        path: route,
        method,
        headers:
          body === undefined ? {} : { "Content-Type": "application/json" },
      },
      (res) => {
        let responseBody = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          responseBody += chunk;
        });
        res.on("end", () => {
          try {
            let parsedBody = responseBody;
            try {
              parsedBody = responseBody ? JSON.parse(responseBody) : null;
            } catch (error) {
              parsedBody = responseBody;
            }
            resolve({
              status: res.statusCode,
              body: parsedBody,
            });
          } catch (error) {
            reject(error);
          }
        });
      }
    );
    req.on("error", reject);
    if (body !== undefined) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function main() {
  for (const [name, router] of Object.entries(routeModules)) {
    assert.deepStrictEqual(
      routeList(router),
      expectedRoutes[name].sort(),
      `${name} route registration`
    );
  }
  assertAdminCreationRequiresAdmin();
  assertMidtransHelpers();

  const server = app.listen(0);
  try {
    const cases = [
      ["GET", "/", undefined, 200],
      ["GET", "/api/v1/not-a-route", undefined, 404],
      ["POST", "/api/v1/auth", {}, 400],
      ["POST", "/api/v1/auth/refresh", {}, 400],
      ["POST", "/api/v1/auth/password-reset/request", { email: "bad" }, 400],
      ["POST", "/api/v1/auth/password-reset/confirm", {}, 400],
      ["DELETE", "/api/v1/auth", undefined, 401],
      ["POST", "/api/v1/users", {}, 400],
      ["POST", "/api/v1/users/admins", {}, 401],
      ["GET", "/api/v1/users/profile", undefined, 401],
      ["PATCH", "/api/v1/users/profile/1", {}, 401],
      ["PATCH", "/api/v1/users/password", {}, 401],
      ["GET", "/api/v1/users", undefined, 401],
      ["GET", "/api/v1/users/1", undefined, 401],
      ["PATCH", "/api/v1/users/1", {}, 401],
      ["DELETE", "/api/v1/users/1", undefined, 401],
      ["GET", "/api/v1/product?page=0", undefined, 400],
      ["GET", "/api/v1/product/not-an-id", undefined, 400],
      ["POST", "/api/v1/product", {}, 401],
      ["PUT", "/api/v1/product/1", {}, 401],
      ["DELETE", "/api/v1/product/1", undefined, 401],
      ["GET", "/api/v1/transactions", undefined, 401],
      [
        "GET",
        "/api/v1/transactions/reports?from=2026-01-01T00:00:00.000Z&to=2026-01-02T00:00:00.000Z&bucket=day&timezone=UTC",
        undefined,
        401,
      ],
      [
        "GET",
        "/api/v1/transactions/1b3c2a8e-99e9-4bf8-83ef-2a347093f815/status",
        undefined,
        401,
      ],
      ["POST", "/api/v1/transactions", {}, 401],
      ["POST", "/api/v1/transactions/midtrans/notification", {}, 400],
      ["GET", "/api/v1/transactions/history/1", undefined, 401],
      ["GET", "/api/v1/transactions/1/status", undefined, 401],
      ["POST", "/api/v1/cart", {}, 401],
      ["GET", "/api/v1/promos/not-an-id", undefined, 400],
      ["POST", "/api/v1/promos", {}, 401],
      ["PATCH", "/api/v1/promos/1", {}, 401],
      ["DELETE", "/api/v1/promos/1", undefined, 401],
    ];

    for (const [method, route, body, expectedStatus] of cases) {
      const result = await request(server, method, route, body);
      assert.strictEqual(
        result.status,
        expectedStatus,
        `${method} ${route} returned ${result.status}, expected ${expectedStatus}`
      );
    }

    console.log(
      `Passed ${Object.keys(expectedRoutes).length} route maps and ${
        cases.length
      } HTTP smoke checks.`
    );
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
