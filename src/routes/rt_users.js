const express = require("express");
const usersRouter = express.Router();
const allowedRole = require("../middlewares/M_allowedRole");
const isLogin = require("../middlewares/isLogin");
const upload = require("../config/multerConfig");

const {
  register,
  createAdmin,
  getAllUser,
  getProfile,
  getUserbyId,
  editUser,
  editProfile,
  deleteUser,
} = require("../controllers/C_users");

usersRouter.post("/", register);
usersRouter.post("/admins", isLogin(), allowedRole("admin"), createAdmin);
usersRouter.get("/profile", isLogin(), getProfile);
usersRouter.patch(
  "/profile/:id",
  isLogin(),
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
usersRouter.get("/", isLogin(), allowedRole("admin"), getAllUser);
usersRouter.get("/:id", isLogin(), allowedRole("admin"), getUserbyId);
usersRouter.patch("/:id", isLogin(), allowedRole("admin"), editUser);
usersRouter.delete("/:id", isLogin(), allowedRole("admin"), deleteUser);

module.exports = usersRouter;
