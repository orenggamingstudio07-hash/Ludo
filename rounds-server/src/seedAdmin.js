const { closeDatabase, connectDatabase } = require("./config/database");
const { config } = require("./config/env");
const { AdminAuthService, DEFAULT_ADMIN } = require("./services/adminAuthService");

async function main() {
  const database = await connectDatabase();
  try {
    const adminAuthService = new AdminAuthService(database);
    await adminAuthService.ensureIndexes();
    const result = await adminAuthService.seedDefaultAdmin();
    if (result.seeded) {
      console.log(
        `Seeded admin account ${result.email} (displayName=${DEFAULT_ADMIN.displayName}) in database ${config.mongodbDatabase}.`,
      );
    } else {
      console.log(
        `Admin account ${result.email} already exists in database ${config.mongodbDatabase}.`,
      );
    }
  } finally {
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error("Failed to seed admin user.", error);
  process.exit(1);
});
