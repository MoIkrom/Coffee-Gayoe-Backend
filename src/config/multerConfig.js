const multer = require("multer");
const path = require("path");

module.exports = multer({
  storage: multer.memoryStorage(),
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
