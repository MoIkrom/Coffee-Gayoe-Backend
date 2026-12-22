const express = require("express");

const mainRouter = express.Router();

const productRouter = require("./rt_product");
const authRouter = require("./rt_authentication");
const transactionRouter = require("./rt_transaction");
const usersRouter = require("./rt_users");
const cartRouter = require("./rt_cart");
const promoRouter = require("./rt_promo");
const prefix = "/api/v1";

mainRouter.use(`${prefix}/product`, productRouter);
mainRouter.use(`${prefix}/auth`, authRouter);
mainRouter.use(`${prefix}/users`, usersRouter);
mainRouter.use(`${prefix}/transactions`, transactionRouter);
mainRouter.use(`${prefix}/cart`, cartRouter);
mainRouter.use(`${prefix}/promos`, promoRouter);
mainRouter.get("/", (req, res) => {
  res.send("Welcome to Coffee Gayoe API");
});

module.exports = mainRouter;
