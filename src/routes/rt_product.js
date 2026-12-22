const express = require("express");
const productRouter = express.Router();
const isLogin = require("../middlewares/isLogin");
const allowedRole = require("../middlewares/M_allowedRole");
const upload = require("../config/multerConfig");

const {
  getAllProduct,
  createProduct,
  editProduct,
  getProductbyId,
  deleteProduct,
} = require("../controllers/C_product");

productRouter.get("/", getAllProduct);
productRouter.post(
  "/",
  isLogin(),
  allowedRole("admin"),
  upload.single("image"),
  createProduct
);
productRouter.put(
  "/:id",
  isLogin(),
  allowedRole("admin"),
  upload.single("image"),
  editProduct
);
productRouter.get("/:id", getProductbyId);
productRouter.delete("/:id", isLogin(), allowedRole("admin"), deleteProduct);
module.exports = productRouter;
