import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import { authRouter } from "./auth";
import { dbMode, prisma } from "./db";
import { aiRouter } from "./routes/ai";
import { bookingsRouter } from "./routes/bookings";
import { buddiesRouter } from "./routes/buddies";
import { budgetRouter } from "./routes/budget";
import { calendarRouter } from "./routes/calendar";
import { discoverRouter } from "./routes/discover";
import { inboxRouter } from "./routes/inbox";
import { itineraryRouter } from "./routes/itinerary";
import { mcpRouter } from "./routes/mcp";
import { placesRouter } from "./routes/places";
import { remindersRouter } from "./routes/reminders";
import { tripsRouter } from "./routes/trips";

const app = express();
const PORT = Number(process.env.PORT || 4000);

// Render runs behind a proxy — trust it so req.ip / secure cookies work.
app.set("trust proxy", 1);

// CORS: CORS_ORIGIN is a comma-separated allow-list (e.g. the Vercel URL
// in production). Auth is via Bearer header, so no credentials are needed.
// If unset, allow all origins in dev; in production that is a misconfig,
// so warn loudly.
const corsOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
if (corsOrigins.length === 0 && process.env.NODE_ENV === "production") {
  console.warn(
    "WARNING: CORS_ORIGIN is unset in production — allowing all origins. " +
      "Set CORS_ORIGIN to the comma-separated list of allowed frontend origins.",
  );
}
app.use(
  cors(
    corsOrigins.length > 0
      ? { origin: corsOrigins }
      : undefined, // no allow-list: cors() default (allow all) — dev only
  ),
);
app.use(express.json({ limit: "1mb" }));

function healthPayload(_req: Request, res: Response) {
  res.json({ status: "ok", service: "roam-api", dbMode, time: new Date().toISOString() });
}

app.get("/api/health", healthPayload);
app.get("/health", healthPayload); // Render health-check path

app.use("/api/auth", authRouter);
app.use("/api/discover", discoverRouter); // POST /api/discover — no auth, discovery is the front door
app.use("/api/trips", tripsRouter);
app.use("/api", itineraryRouter); // /api/trips/:id/itinerary, /api/itinerary/:id
app.use("/api/places", placesRouter);
app.use("/api", budgetRouter); // /api/trips/:id/budget
app.use("/api/inbox", inboxRouter);
app.use("/api/reminders", remindersRouter);
app.use("/api/calendar", calendarRouter);
app.use("/api", buddiesRouter); // /api/buddies/*, /api/connections, /api/messages, /api/travel-requests
app.use("/api/bookings", bookingsRouter);
app.use("/api/mcp", mcpRouter);
app.use("/api/ai", aiRouter); // /api/ai/plan, /api/ai/trips/:id/plan-with-ai

app.use((_req, res) => {
  res.status(404).json({ error: { message: "Not found" } });
});

// Graceful JSON errors — never leak a stack trace to the client.
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(err.status || 500).json({ error: { message: err.message || "Internal server error" } });
});

const server = app.listen(PORT, () => {
  console.log(`ROAM API listening on http://localhost:${PORT}`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down…`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
