const authRouter = require("express").Router();
const {
  login,
  logout,
  requestPasswordReset,
  resetPassword,
  refresh,
} = require("../controllers/C_authentication");
const isLogin = require("../middlewares/isLogin");

authRouter.post("/", login);
authRouter.post("/refresh", refresh);
authRouter.post("/password-reset/request", requestPasswordReset);
authRouter.post("/password-reset/confirm", resetPassword);
authRouter.delete("/", isLogin(), logout);

module.exports = authRouter;
