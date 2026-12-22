const multer = require("multer");
const crypto = require("crypto");
const path = require("path");

const storage = multer.diskStorage({
  destination: path.resolve(__dirname, "..", "..", "images"),
  filename: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(
      null,
      `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${extension}`
    );
  },
});

module.exports = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const allowedTypes = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    };
    const extension = path.extname(file.originalname).toLowerCase();

    if (allowedTypes[extension] === file.mimetype) {
      return callback(null, true);
    }
    const error = new Error("Only JPG, PNG, and WebP image files are allowed");
    error.status = 400;
    return callback(error);
  },
});
