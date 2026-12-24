const cartRouter = require("express").Router();
const isAuthenticated = require("../middlewares/require-auth");
const { addCart } = require("../controllers/cart.controller");

cartRouter.post("/", isAuthenticated(), addCart);

module.exports = cartRouter;
