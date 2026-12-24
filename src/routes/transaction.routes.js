const express = require("express");
const transactionstRouter = express.Router();
const isAuthenticated = require("../middlewares/require-auth");
const allowedRole = require("../middlewares/allow-role");

const {
  createTransaction,
  getTransaction,
  getHistory,
  getDashboardReport,
  midtransNotification,
  getPaymentStatus,
} = require("../controllers/transaction.controller");

transactionstRouter.get(
  "/reports",
  isAuthenticated(),
  allowedRole("admin"),
  getDashboardReport
);
transactionstRouter.post("/midtrans/notification", midtransNotification);
transactionstRouter.get(
  "/",
  isAuthenticated(),
  allowedRole("admin"),
  getTransaction
);
transactionstRouter.post("/", isAuthenticated(), createTransaction);
transactionstRouter.get("/history/:id", isAuthenticated(), getHistory);
transactionstRouter.get("/:id/status", isAuthenticated(), getPaymentStatus);

module.exports = transactionstRouter;
