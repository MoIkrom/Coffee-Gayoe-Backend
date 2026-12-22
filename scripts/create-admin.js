require("dotenv").config();

const crypto = require("crypto");
const bcrypt = require("bcrypt");
const prisma = require("../src/config/prisma");

async function main() {
  const { SUPER_ADMIN_USERNAME: username, SUPER_ADMIN_EMAIL: email } =
    process.env;

  if (!username || !email) {
    throw new Error(
      "Set SUPER_ADMIN_USERNAME and SUPER_ADMIN_EMAIL before creating the admin."
    );
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    throw new Error(
      `An account with ${email} already exists. No account or password was changed.`
    );
  }

  const password = process.env.SUPER_ADMIN_PASSWORD || crypto.randomBytes(24).toString("hex");
  const hashedPassword = await bcrypt.hash(password, 12);

  await prisma.user.create({
    data: {
      username,
      email,
      password: hashedPassword,
      role: "admin",
    },
  });

  if (!process.env.SUPER_ADMIN_PASSWORD) {
    console.log(`Initial admin password (save it now): ${password}`);
  }
  console.log(`Created admin account: ${email}`);
}

main()
  .catch((error) => {
    console.error("Could not create admin account:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
