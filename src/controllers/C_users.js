const bcrypt = require("bcrypt");
const fs = require("fs/promises");
const path = require("path");
const wrapper = require("../helpers/wrapper");
const parsePagination = require("../helpers/pagination");
const respondError = require("../helpers/respondError");
const {
  getProfile,
  getAllUser,
  Register,
  getCountUser,
  EditUser,
  EditProfile,
  deleteUser,
} = require("../repo/R_users");

const imageDirectory = path.resolve(__dirname, "..", "..", "images");

function imageUrl(file) {
  return `/images/${file.filename}`;
}

async function removeLocalImage(image) {
  if (typeof image !== "string" || !image.startsWith("/images/")) {
    return;
  }

  const filePath = path.join(imageDirectory, path.basename(image));
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Could not remove profile image:", error);
    }
  }
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function createAccount(req, res, role, successMessage) {
  try {
    const {
      username,
      email,
      password,
      confirmPassword,
      firstname,
      lastname,
      date_of_birth,
      address,
      phone_number,
    } = req.body || {};

    if (
      typeof username !== "string" ||
      !username.trim() ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof confirmPassword !== "string"
    ) {
      return wrapper.response(
        res,
        400,
        "Username, email, password, and confirmPassword are required",
        null
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!validEmail(normalizedEmail)) {
      return wrapper.response(res, 400, "Email is not valid", null);
    }
    if (password.length < 8) {
      return wrapper.response(
        res,
        400,
        "Password must be at least 8 characters",
        null
      );
    }
    if (password !== confirmPassword) {
      return wrapper.response(res, 400, "Password does not match", null);
    }
    if (date_of_birth && Number.isNaN(new Date(date_of_birth).getTime())) {
      return wrapper.response(res, 400, "Invalid date_of_birth", null);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await Register(
      {
        username: username.trim(),
        email: normalizedEmail,
        password: passwordHash,
        role,
      },
      {
        firstname,
        lastname,
        address,
        date_of_birth: date_of_birth || null,
        phone_number,
      }
    );

    return wrapper.response(res, result.status, successMessage, result.data);
  } catch (error) {
    return respondError(res, error);
  }
}

module.exports = {
  register: (req, res) => createAccount(req, res, "user", "Register Success"),
  createAdmin: (req, res) =>
    createAccount(req, res, "admin", "Admin account created"),

  getAllUser: async (req, res) => {
    const pagination = parsePagination(req.query, 20);
    if (!pagination) {
      return wrapper.response(res, 400, "Invalid pagination values", null);
    }

    try {
      const [totalData, result] = await Promise.all([
        getCountUser(),
        getAllUser(pagination.offset, pagination.limit),
      ]);
      return wrapper.response(
        res,
        result.status,
        "Success Get Data",
        result.data,
        {
          page: pagination.page,
          totalPage: Math.ceil(totalData / pagination.limit),
          limit: pagination.limit,
          totalData,
        }
      );
    } catch (error) {
      return respondError(res, error);
    }
  },

  getProfile: async (req, res) => {
    try {
      const result = await getProfile(req.userPayload.user_id);
      if (!result.data.length) {
        return wrapper.response(res, 404, "User not found", null);
      }
      return wrapper.response(res, 200, "Success Get Profile", result.data[0]);
    } catch (error) {
      return respondError(res, error);
    }
  },

  editProfile: async (req, res) => {
    let newImage = req.file ? imageUrl(req.file) : undefined;
    const reject = async (status, message) => {
      if (newImage) {
        await removeLocalImage(newImage);
        newImage = undefined;
      }
      return wrapper.response(res, status, message, null);
    };
    const userId = Number(req.params.id);
    if (!Number.isSafeInteger(userId) || userId < 1) {
      return reject(400, "Invalid user ID");
    }
    if (
      req.userPayload.role !== "admin" &&
      req.userPayload.user_id !== userId
    ) {
      return reject(403, "Forbidden");
    }

    try {
      const current = await getProfile(userId);
      if (!current.data.length) {
        return reject(404, "User not found");
      }

      const {
        username,
        email,
        firstname,
        lastname,
        date_of_birth,
        address,
        phone_number,
      } = req.body || {};

      if (email !== undefined && !validEmail(email)) {
        return reject(400, "Email is not valid");
      }
      if (
        username !== undefined &&
        (typeof username !== "string" || !username.trim())
      ) {
        return reject(400, "Invalid username");
      }
      if (date_of_birth !== undefined && date_of_birth !== "") {
        const date = new Date(date_of_birth);
        if (Number.isNaN(date.getTime())) {
          return reject(400, "Invalid date_of_birth");
        }
      }

      const updateUserData = {
        ...(username !== undefined && { username: username.trim() }),
        ...(email !== undefined && { email: email.trim().toLowerCase() }),
      };
      const updateProfileData = {
        firstname,
        lastname,
        address,
        date_of_birth: date_of_birth === "" ? null : date_of_birth,
        phone_number,
        image: newImage,
      };

      if (
        !Object.keys(updateUserData).length &&
        Object.values(updateProfileData).every((value) => value === undefined)
      ) {
        return reject(400, "No profile fields supplied");
      }

      const [updatedUser, updatedProfile] = await Promise.all([
        Object.keys(updateUserData).length
          ? EditUser(userId, updateUserData)
          : Promise.resolve({ data: current.data }),
        Object.values(updateProfileData).some((value) => value !== undefined)
          ? EditProfile(userId, updateProfileData)
          : Promise.resolve(current.data[0].profile),
      ]);

      if (newImage) {
        const oldImage = current.data[0].profile?.image;
        newImage = undefined;
        try {
          await removeLocalImage(oldImage);
        } catch (cleanupError) {
          console.error(
            "Could not remove previous profile image:",
            cleanupError
          );
        }
      }

      return wrapper.response(res, 200, "Update Profile Success", {
        ...updatedUser.data[0],
        profile: updatedProfile,
      });
    } catch (error) {
      if (newImage) {
        try {
          await removeLocalImage(newImage);
        } catch (cleanupError) {
          console.error(
            "Could not remove uploaded profile image:",
            cleanupError
          );
        }
      }
      return respondError(res, error);
    }
  },

  getUserbyId: async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return wrapper.response(res, 400, "Invalid user ID", null);
    }
    try {
      const result = await getProfile(id);
      if (!result.data.length) {
        return wrapper.response(res, 404, "User not found", null);
      }
      return wrapper.response(res, 200, "Success Get User", result.data[0]);
    } catch (error) {
      return respondError(res, error);
    }
  },

  editUser: async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return wrapper.response(res, 400, "Invalid user ID", null);
    }
    try {
      const { username, email, role } = req.body || {};
      if (username === undefined && email === undefined && role === undefined) {
        return wrapper.response(res, 400, "No user fields supplied", null);
      }
      if (
        username !== undefined &&
        (typeof username !== "string" || !username.trim())
      ) {
        return wrapper.response(res, 400, "Invalid username", null);
      }
      if (email !== undefined && !validEmail(email)) {
        return wrapper.response(res, 400, "Email is not valid", null);
      }
      if (role !== undefined && !["user", "admin"].includes(role)) {
        return wrapper.response(res, 400, "Invalid role", null);
      }

      const result = await EditUser(id, {
        ...(username !== undefined && { username: username.trim() }),
        ...(email !== undefined && { email: email.trim().toLowerCase() }),
        ...(role !== undefined && { role }),
      });
      return wrapper.response(
        res,
        result.status,
        "Success Update Data",
        result.data[0]
      );
    } catch (error) {
      return respondError(res, error);
    }
  },

  deleteUser: async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return wrapper.response(res, 400, "Invalid user ID", null);
    }
    try {
      await deleteUser(id);
      return wrapper.response(res, 200, "Success Delete Data", null);
    } catch (error) {
      return respondError(res, error);
    }
  },
};
