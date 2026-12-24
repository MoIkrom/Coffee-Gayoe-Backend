const express = require("express");

const mainRouter = express.Router();

const productRouter = require("./product.routes");
const authRouter = require("./authentication.routes");
const transactionRouter = require("./transaction.routes");
const usersRouter = require("./users.routes");
const cartRouter = require("./cart.routes");
const promoRouter = require("./promo.routes");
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
