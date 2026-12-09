import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";

export const remindersRouter = Router();
remindersRouter.use(authMiddleware);

const reminderSchema = z.object({
  title: z.string().min(1),
  tripId: z.string().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  leadDays: z.number().int().min(0).default(7),
  category: z.string().default("general"),
  status: z.enum(["pending", "done", "overdue"]).optional(),
});

function toIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, "") + "T090000Z";
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

remindersRouter.get("/export.ics", async (req: AuthRequest, res) => {
  const reminders = await prisma.reminder.findMany({ where: { userId: req.userId }, orderBy: { dueDate: "asc" } });
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ROAM//Reminders//EN", "CALSCALE:GREGORIAN",
    ...reminders.flatMap((r: any) => [
      "BEGIN:VEVENT",
      `UID:${r.id}@roam`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z`,
      `DTSTART:${toIcsDate(r.dueDate)}`,
      `SUMMARY:${icsEscape(r.title)}`,
      `DESCRIPTION:${icsEscape(`ROAM reminder — ${r.category}`)}`,
      `STATUS:${r.status === "done" ? "COMPLETED" : "CONFIRMED"}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="roam-reminders.ics"');
  return res.send(lines.join("\r\n"));
});

remindersRouter.get("/", async (req: AuthRequest, res) => {
  const { tripId, status } = req.query as Record<string, string | undefined>;
  const reminders = await prisma.reminder.findMany({
    where: { userId: req.userId, ...(tripId ? { tripId } : {}), ...(status ? { status } : {}) },
    orderBy: { dueDate: "asc" },
  });
  return res.json({ reminders });
});

remindersRouter.post("/", async (req: AuthRequest, res) => {
  const parsed = reminderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const d = parsed.data;
  const reminder = await prisma.reminder.create({ data: { ...d, userId: req.userId, status: d.status ?? "pending" } });
  return res.status(201).json({ reminder });
});

remindersRouter.patch("/:id", async (req: AuthRequest, res) => {
  const parsed = z.object({
    status: z.enum(["pending", "done", "overdue"]).optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    title: z.string().optional(),
    leadDays: z.number().int().min(0).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const updated = await prisma.reminder.updateMany({ where: { id: req.params.id, userId: req.userId }, data: parsed.data });
  if (updated.count === 0) return res.status(404).json({ error: { message: "Reminder not found" } });
  return res.json({ reminder: await prisma.reminder.findUnique({ where: { id: req.params.id } }) });
});

remindersRouter.delete("/:id", async (req: AuthRequest, res) => {
  await prisma.reminder.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  return res.json({ deleted: true });
});
