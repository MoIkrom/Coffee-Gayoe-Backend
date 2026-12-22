require("dotenv").config();

const app = require("./src/app");
const redis = require("./src/config/redis");
const prisma = require("./src/config/prisma");
const port = Number(process.env.PORT) || 8080;

async function startServer() {
  // if (!process.env.REDIS_URL) {
  //   throw new Error("REDIS_URL must be configured before starting the API");
  // }
  // await redis.connect();

  const server = app.listen(port, () => {
    console.log(`Server is running at port ${port}`);
  });

  const shutdown = () => {
    server.close(async () => {
      try {
        if (redis.isOpen) {
          await redis.quit();
        }
        await prisma.$disconnect();
      } catch (error) {
        console.error("Error during shutdown:", error.message);
        process.exitCode = 1;
      }
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("Unable to start API:", error.message);
    process.exitCode = 1;
  });
}

module.exports = app;
