const express = require("express");
const transactionstRouter = express.Router();
const isLogin = require("../middlewares/isLogin");
const allowedRole = require("../middlewares/M_allowedRole");

const {
  createTransaction,
  getTransaction,
  getHistory,
} = require("../controllers/C_transaction");

transactionstRouter.get("/", isLogin(), allowedRole("admin"), getTransaction);
transactionstRouter.post("/", isLogin(), createTransaction);
transactionstRouter.get("/history/:id", isLogin(), getHistory);

module.exports = transactionstRouter;
