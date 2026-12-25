const path = require("node:path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

function integerFromEnv(name, defaultValue, { min, max }) {
  const rawValue = process.env[name];
  const value = rawValue === undefined || rawValue === ""
    ? defaultValue
    : Number(rawValue);

  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }

  return value;
}

function listFromEnv(name, defaultValue = "") {
  const rawValue = process.env[name];
  const source = rawValue === undefined || rawValue === ""
    ? defaultValue
    : rawValue;

  return [...new Set(
    String(source)
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  )];
}

function databaseNameFromUri(uri) {
  const withoutQuery = String(uri || "").split("?")[0];
  const afterScheme = withoutQuery.replace(/^mongodb(?:\+srv)?:\/\//i, "");
  const atIndex = afterScheme.lastIndexOf("@");
  const hostAndPath = atIndex >= 0 ? afterScheme.slice(atIndex + 1) : afterScheme;
  const slashIndex = hostAndPath.indexOf("/");
  if (slashIndex === -1) {
    return "";
  }
  return hostAndPath.slice(slashIndex + 1).trim();
}

const mongodbUri = process.env.MONGODB_URI?.trim();

if (!mongodbUri) {
  throw new Error("MONGODB_URI is required.");
}

const mongodbDatabase =
  process.env.MONGODB_DATABASE?.trim() ||
  databaseNameFromUri(mongodbUri) ||
  "Ludo";

const config = Object.freeze({
  port: integerFromEnv("PORT", 8083, { min: 1, max: 65_535 }),
  mongodbUri,
  mongodbDatabase,
  walletCurrency: process.env.APP_WALLET_CURRENCY?.trim().toUpperCase() || "INR",
  houseUserId: process.env.APP_WALLET_HOUSE_USER_ID?.trim() || "house",
  platformFeePerPlayer: integerFromEnv(
    "APP_WALLET_PLATFORM_FEE_PER_PLAYER",
    10,
    { min: 0, max: 1_000_000 },
  ),
  platformFeePercent: integerFromEnv(
    "APP_WALLET_PLATFORM_FEE_PERCENT",
    10,
    { min: 0, max: 100 },
  ),
  payoutRakeBasisPoints: integerFromEnv(
    "APP_WALLET_PAYOUT_RAKE_BASIS_POINTS",
    0,
    { min: 0, max: 10_000 },
  ),
  // Comma-separated browser origins allowed to call this API (admin UI).
  corsOrigins: listFromEnv(
    "CORS_ORIGINS",
    "http://localhost:5174,http://127.0.0.1:5174",
  ),
});

module.exports = { config };
