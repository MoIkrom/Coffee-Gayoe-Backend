const wrapper = require("./wrapper");

function respondError(response, error) {
  let status = Number.isInteger(error.status) ? error.status : 500;
  let message = status === 500 ? "Internal Server Error" : error.message;

  if (error.code === "P2002") {
    status = 409;
    message = "A record with these values already exists";
  } else if (error.code === "P2025") {
    status = 404;
    message = "Record not found";
  } else if (error.code === "P2003") {
    status = 409;
    message = "The record is referenced by other data";
  } else if (error.name === "PrismaClientValidationError") {
    status = 400;
    message = "Invalid request data";
  }

  if (status >= 500) {
    console.error(error);
  }

  return wrapper.response(response, status, message, null);
}

module.exports = respondError;
