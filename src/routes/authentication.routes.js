const authRouter = require("express").Router();
const {
  login,
  logout,
  requestPasswordReset,
  resetPassword,
  refresh,
} = require("../controllers/authentication.controller");
const isAuthenticated = require("../middlewares/require-auth");

authRouter.post("/", login);
authRouter.post("/refresh", refresh);
authRouter.post("/password-reset/request", requestPasswordReset);
authRouter.post("/password-reset/confirm", resetPassword);
authRouter.delete("/", isAuthenticated(), logout);

module.exports = authRouter;
