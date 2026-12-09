import { Router } from "express";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";

export const calendarRouter = Router();
calendarRouter.use(authMiddleware);

/** GET /api/calendar?month=YYYY-MM — trips + itinerary entries + reminders in that month. */
calendarRouter.get("/", async (req: AuthRequest, res) => {
  const month = (req.query.month as string) || new Date().toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: { message: "month must be YYYY-MM" } });
  const monthStart = `${month}-01`;
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const monthEnd = `${month}-${String(lastDay).padStart(2, "0")}`;

  const trips = await prisma.trip.findMany({
    where: {
      OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }],
      startDate: { lte: monthEnd },
      endDate: { gte: monthStart },
    },
    include: { itinerary: { where: { date: { gte: monthStart, lte: monthEnd } }, orderBy: [{ date: "asc" }, { time: "asc" }] } },
    orderBy: { startDate: "asc" },
  });
  const reminders = await prisma.reminder.findMany({
    where: { userId: req.userId, dueDate: { gte: monthStart, lte: monthEnd } },
    orderBy: { dueDate: "asc" },
  });
  return res.json({ month, trips, reminders });
});
