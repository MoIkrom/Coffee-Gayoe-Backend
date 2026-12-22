const promoRouter = require("express").Router();
const isLogin = require("../middlewares/isLogin");
const allowedRole = require("../middlewares/M_allowedRole");
const promoController = require("../controllers/C_promo");

promoRouter.get("/", promoController.getAll);
promoRouter.get("/:id", promoController.getById);
promoRouter.post("/", isLogin(), allowedRole("admin"), promoController.create);
promoRouter.patch(
  "/:id",
  isLogin(),
  allowedRole("admin"),
  promoController.update
);
promoRouter.delete(
  "/:id",
  isLogin(),
  allowedRole("admin"),
  promoController.delete
);

module.exports = promoRouter;
