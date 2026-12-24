const promoRouter = require("express").Router();
const isAuthenticated = require("../middlewares/require-auth");
const allowedRole = require("../middlewares/allow-role");
const promoController = require("../controllers/promo.controller");

promoRouter.get("/", promoController.getAll);
promoRouter.get("/:id", promoController.getById);
promoRouter.post(
  "/",
  isAuthenticated(),
  allowedRole("admin"),
  promoController.create
);
promoRouter.patch(
  "/:id",
  isAuthenticated(),
  allowedRole("admin"),
  promoController.update
);
promoRouter.delete(
  "/:id",
  isAuthenticated(),
  allowedRole("admin"),
  promoController.delete
);

module.exports = promoRouter;
