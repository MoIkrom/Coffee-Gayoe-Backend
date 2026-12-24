module.exports =
  (...allowedRoles) =>
  (req, res, next) => {
    const role = req.userPayload?.role;
    if (!role) {
      return res
        .status(401)
        .json({ msg: "Authentication required", data: null });
    }
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ msg: "Forbidden", data: null });
    }
    return next();
  };
