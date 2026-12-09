import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";

export const bookingsRouter = Router();
bookingsRouter.use(authMiddleware);

function yymmdd(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${y.slice(2)}${m}${d}`;
}

function slug(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Booking search — NO fake prices, NO fake availability, NO fake results.
 * ROAM is "a plan, not a reservation": we return prefilled search links to
 * Booking.com (stays) and Skyscanner (flights) plus the saved search, and
 * the user books on the provider's own site.
 */
bookingsRouter.post("/search", async (req: AuthRequest, res) => {
  const parsed = z.object({
    type: z.enum(["stays", "flights"]),
    destination: z.string().min(1),
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    adults: z.number().int().min(1).default(2),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const { type, destination, checkIn, checkOut, adults } = parsed.data;

  const bookingUrl =
    `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(destination)}` +
    `&checkin=${checkIn}&checkout=${checkOut}&group_adults=${adults}&no_rooms=1`;
  // Skyscanner's flight search path takes an origin and a destination; we
  // use London as the origin (Noor's home city) and the destination city
  // slug — Skyscanner resolves the city to its airports on its own site.
  const skyscannerUrl =
    `https://www.skyscanner.com/transport/flights/lond/${slug(destination)}/` +
    `${yymmdd(checkIn)}/${yymmdd(checkOut)}/?adultsv2=${adults}&cabinclass=economy`;

  const search = await prisma.bookingSearch.create({
    data: { type, destination, checkIn, checkOut, adults, bookingUrl, skyscannerUrl, userId: req.userId },
  });
  return res.status(201).json({
    search,
    // Convenience: the link the user actually needs for this search type.
    url: type === "stays" ? bookingUrl : skyscannerUrl,
    note: "Prices and availability live on Booking.com / Skyscanner — ROAM never invents them.",
  });
});

bookingsRouter.get("/searches", async (req: AuthRequest, res) => {
  const searches = await prisma.bookingSearch.findMany({ where: { userId: req.userId }, orderBy: { createdAt: "desc" } });
  return res.json({ searches });
});
