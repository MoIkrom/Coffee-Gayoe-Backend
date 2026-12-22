const cartRouter = require("express").Router();
const isLogin = require("../middlewares/isLogin");
const { addCart } = require("../controllers/C_cart");

cartRouter.post("/", isLogin(), addCart);

module.exports = cartRouter;
