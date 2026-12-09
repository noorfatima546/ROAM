// Generate a JWT secret for the ROAM API and print it.
// Usage: node scripts/generate-jwt-secret.mjs
// Copy the printed value into Render as the JWT_SECRET env var
// (Render dashboard → roam-api service → Environment).
// Never commit a real secret to git, and never share it in chat.
// No dependencies — Node's built-in crypto only.

import { randomBytes } from "node:crypto";

const secret = randomBytes(32).toString("hex"); // 32 bytes = 64 hex chars
console.log(secret);
console.log();
console.log("Paste the line above as JWT_SECRET in Render (roam-api → Environment).");
console.log("Do not commit it to git or share it.");
