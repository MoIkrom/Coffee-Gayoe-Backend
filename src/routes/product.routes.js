const express = require("express");
const productRouter = express.Router();
const isAuthenticated = require("../middlewares/require-auth");
const allowedRole = require("../middlewares/allow-role");
const upload = require("../config/multerConfig");

const {
  getAllProduct,
  createProduct,
  editProduct,
  getProductbyId,
  deleteProduct,
} = require("../controllers/product.controller");

productRouter.get("/", getAllProduct);
productRouter.post(
  "/",
  isAuthenticated(),
  allowedRole("admin"),
  upload.single("image"),
  createProduct
);
productRouter.put(
  "/:id",
  isAuthenticated(),
  allowedRole("admin"),
  upload.single("image"),
  editProduct
);
productRouter.get("/:id", getProductbyId);
productRouter.delete(
  "/:id",
  isAuthenticated(),
  allowedRole("admin"),
  deleteProduct
);
module.exports = productRouter;
