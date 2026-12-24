const express = require("express");
const usersRouter = express.Router();
const allowedRole = require("../middlewares/allow-role");
const isAuthenticated = require("../middlewares/require-auth");
const upload = require("../config/multerConfig");

const {
  register,
  createAdmin,
  getAllUser,
  getProfile,
  getUserbyId,
  editUser,
  editProfile,
  changePassword,
  deleteUser,
} = require("../controllers/users.controller");

usersRouter.post("/", register);
usersRouter.post(
  "/admins",
  isAuthenticated(),
  allowedRole("admin"),
  createAdmin
);
usersRouter.get("/profile", isAuthenticated(), getProfile);
usersRouter.patch(
  "/profile/:id",
  isAuthenticated(),
  (req, res, next) => {
    if (
      req.userPayload.role !== "admin" &&
      req.userPayload.user_id !== Number(req.params.id)
    ) {
      return res.status(403).json({ msg: "Forbidden", data: null });
    }
    return next();
  },
  upload.single("image"),
  editProfile
);
usersRouter.patch("/password", isAuthenticated(), changePassword);
usersRouter.get("/", isAuthenticated(), allowedRole("admin"), getAllUser);
usersRouter.get("/:id", isAuthenticated(), allowedRole("admin"), getUserbyId);
usersRouter.patch("/:id", isAuthenticated(), allowedRole("admin"), editUser);
usersRouter.delete("/:id", isAuthenticated(), allowedRole("admin"), deleteUser);

module.exports = usersRouter;
