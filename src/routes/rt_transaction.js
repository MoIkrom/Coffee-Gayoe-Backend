const express = require("express");
const transactionstRouter = express.Router();
const isLogin = require("../middlewares/isLogin");
const allowedRole = require("../middlewares/M_allowedRole");

const {
  createTransaction,
  getTransaction,
  getHistory,
  getDashboardReport,
  midtransNotification,
  getPaymentStatus,
} = require("../controllers/C_transaction");

transactionstRouter.get(
  "/reports",
  isLogin(),
  allowedRole("admin"),
  getDashboardReport
);
transactionstRouter.post("/midtrans/notification", midtransNotification);
transactionstRouter.get("/", isLogin(), allowedRole("admin"), getTransaction);
transactionstRouter.post("/", isLogin(), createTransaction);
transactionstRouter.get("/history/:id", isLogin(), getHistory);
transactionstRouter.get("/:id/status", isLogin(), getPaymentStatus);

module.exports = transactionstRouter;
