require("dotenv").config();

const express = require("express");
const path = require("path");
const morgan = require("morgan");
const cors = require("cors");
const multer = require("multer");
const mainRouter = require("./routes/rt_main");

const app = express();

app.use(
  morgan(":method :url :status :res[content-length] - :response-time ms")
);
app.use("/images", express.static(path.resolve(__dirname, "..", "images")));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use(mainRouter);
app.use((req, res) => {
  res.status(404).json({ status: 404, msg: "Path Not Found", data: null });
});
app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const status =
    error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
      ? 413
      : Number.isInteger(error.status) && error.status >= 400
      ? error.status
      : 500;
  if (status >= 500) {
    console.error("Unhandled request error:", error);
  }
  return res.status(status).json({
    status,
    msg: status >= 500 ? "Internal Server Error" : error.message,
    data: null,
  });
});

module.exports = app;
