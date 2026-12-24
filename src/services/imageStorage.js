const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const { Readable } = require("stream");
const cloudinary = require("cloudinary").v2;

const imageDirectory = path.resolve(__dirname, "..", "..", "images");
const cloudinaryEnvironment = [
  process.env.CLOUDINARY_NAME,
  process.env.CLOUDINARY_KEY,
  process.env.CLOUDINARY_SECRET,
];
const hasCloudinaryConfig = cloudinaryEnvironment.every(Boolean);
const hasPartialCloudinaryConfig =
  cloudinaryEnvironment.some(Boolean) && !hasCloudinaryConfig;

if (hasCloudinaryConfig) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_NAME,
    api_key: process.env.CLOUDINARY_KEY,
    api_secret: process.env.CLOUDINARY_SECRET,
    secure: true,
  });
}

function imageStorageError(message) {
  const error = new Error(message);
  error.status = 503;
  return error;
}

function makeImageName(file) {
  const extension = path.extname(file.originalname).toLowerCase();
  return `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${extension}`;
}

function uploadToCloudinary(file, imageName) {
  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(
      {
        folder: "coffee-gayoe",
        public_id: path.parse(imageName).name,
        resource_type: "image",
        overwrite: false,
      },
      (error, result) => {
        if (error) return reject(error);
        if (!result || !result.secure_url) {
          return reject(new Error("Cloudinary did not return an image URL"));
        }
        return resolve(result.secure_url);
      }
    );

    Readable.from(file.buffer).pipe(upload);
  });
}

function cloudinaryPublicId(imageUrl) {
  let url;
  try {
    url = new URL(imageUrl);
  } catch (error) {
    return null;
  }
  if (url.hostname !== "res.cloudinary.com") return null;

  const segments = url.pathname.split("/").filter(Boolean);
  const uploadIndex = segments.findIndex(
    (segment, index) => segment === "upload" && segments[index - 1] === "image"
  );
  if (uploadIndex < 0) return null;

  const imageSegments = segments.slice(uploadIndex + 1);
  if (imageSegments[0] && /^v\d+$/.test(imageSegments[0])) {
    imageSegments.shift();
  }
  if (!imageSegments.length) return null;

  const lastIndex = imageSegments.length - 1;
  imageSegments[lastIndex] = imageSegments[lastIndex].replace(/\.[^.]+$/, "");
  return imageSegments.join("/");
}

async function uploadImage(file) {
  if (hasPartialCloudinaryConfig) {
    throw imageStorageError(
      "Cloudinary image storage is missing required configuration"
    );
  }
  if (hasCloudinaryConfig) {
    return uploadToCloudinary(file, makeImageName(file));
  }
  if (process.env.VERCEL) {
    throw imageStorageError(
      "Configure CLOUDINARY_NAME, CLOUDINARY_KEY, and CLOUDINARY_SECRET to store images"
    );
  }

  const fileName = makeImageName(file);
  await fs.mkdir(imageDirectory, { recursive: true });
  await fs.writeFile(path.join(imageDirectory, fileName), file.buffer);
  return `/images/${fileName}`;
}

async function deleteStoredImage(imageUrl) {
  if (typeof imageUrl !== "string" || !imageUrl) return;

  if (imageUrl.startsWith("/images/")) {
    if (process.env.VERCEL) return;
    try {
      await fs.unlink(path.join(imageDirectory, path.basename(imageUrl)));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    return;
  }

  const publicId = cloudinaryPublicId(imageUrl);
  if (publicId) {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  }
}

module.exports = { deleteStoredImage, uploadImage };
