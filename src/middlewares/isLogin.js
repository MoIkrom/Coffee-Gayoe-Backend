const jwt = require("jsonwebtoken");
const { isSessionValid } = require("../helpers/redisSessions");

module.exports = () => async (req, res, next) => {
  const token = req.header("x-access-token");
  if (!token) {
    return res.status(401).json({ msg: "You have to Login first", data: null });
  }

  try {
    const payload = jwt.verify(token, process.env.SECRET_KEY, {
      issuer: process.env.ISSUER,
    });
    if (!(await isSessionValid(payload.session_id, payload.user_id))) {
      return res
        .status(401)
        .json({ msg: "Session is no longer valid", data: null });
    }

    req.userPayload = payload;
    return next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(403).json({ msg: error.message, data: null });
    }
    console.error("Authentication check failed:", error.message);
    return res
      .status(500)
      .json({ msg: "Unable to verify session", data: null });
  }
};
