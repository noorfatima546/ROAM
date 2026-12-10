// ROAM seed — idempotent (safe to re-run; uses upsert / find-or-create).
// Demo login: noor.fatima@example.com (password is in the task handoff / README demo note).
// Uses the shared `prisma` from src/db: the real Prisma client when generated,
// otherwise the local JSON store (see src/store.ts).
import { prisma } from "../src/db";
import { hashPassword } from "../src/auth";
import { generateAiPlan } from "../src/ai/planGenerator";
import { getCoverForCity } from "../src/covers";

const ROME_COVER = getCoverForCity("Rome");
const LISBON_COVER = getCoverForCity("Lisbon");
const KYOTO_COVER = getCoverForCity("Kyoto");
const LAHORE_COVER = getCoverForCity("Lahore");
const PORTO_COVER = getCoverForCity("Porto");

// Roscioli is a restaurant, not a landmark — its photo must be food, never
// the Rome city cover (Colosseum). Unsplash restaurant photo, HTTP 200
// verified; also the photo lib/data.ts already uses for this place.
const ROSCIOLI_PHOTO = "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80";

async function main() {
  const noor = await prisma.user.upsert({
    where: { email: "noor.fatima@example.com" },
    update: { name: "Noor Fatima", homeCity: "London", currency: "EUR", language: "English" },
    create: {
      name: "Noor Fatima", email: "noor.fatima@example.com",
      password: await hashPassword("roam-demo-123"),
      homeCity: "London", currency: "EUR", language: "English",
    },
  });
  const sara = await prisma.user.upsert({
    where: { email: "sara@example.com" },
    update: { name: "Sara" },
    create: { name: "Sara", email: "sara@example.com", password: await hashPassword("roam-demo-123"), homeCity: "London", currency: "EUR", language: "English" },
  });

  async function trip(title: string, data: any) {
    const existing = await prisma.trip.findFirst({ where: { title, ownerId: noor.id } });
    if (existing) {
      await prisma.itineraryEntry.deleteMany({ where: { tripId: existing.id } });
      return prisma.trip.update({ where: { id: existing.id }, data });
    }
    return prisma.trip.create({ data: { ...data, ownerId: noor.id } });
  }

  // Insert a full AI-generated plan (every day has entries — never a sparse
  // hand-written stub with empty days, which is what Lahore/Lisbon/Kyoto
  // had before: 3–5 entries across 4–5 days, Day 4/5 empty).
  async function insertPlan(tripId: string, plan: Awaited<ReturnType<typeof generateAiPlan>>) {
    for (const day of plan.days) {
      for (const e of day.entries) {
        await prisma.itineraryEntry.create({
          data: {
            tripId, date: day.date, time: e.time, title: e.title, place: e.place,
            durationMin: e.durationMin, costEur: e.costEur, category: e.category, notes: e.notes,
            walkToNextMin: e.walkToNext?.minutes ?? null, walkToNextMetres: e.walkToNext?.metres ?? null,
            aiSuggested: true,
          },
        });
      }
    }
  }

  // --- Rome, 14–18 Mar 2027 — the Figma trip, Noor & Sara ---
  const rome = await trip("Rome with Sara", {
    title: "Rome with Sara", destination: "Rome", city: "Rome", country: "Italy",
    startDate: "2027-03-14", endDate: "2027-03-18", budgetTotalEur: 800,
    coverKey: ROME_COVER.coverKey, coverUrl: ROME_COVER.coverUrl,
  });
  await prisma.tripMember.upsert({
    where: { tripId_email: { tripId: rome.id, email: "sara@example.com" } },
    update: { role: "Editor", relation: "Partner", status: "active", userId: sara.id, name: "Sara" },
    create: { tripId: rome.id, userId: sara.id, name: "Sara", email: "sara@example.com", role: "Editor", relation: "Partner", status: "active" },
  });
  await prisma.tripMember.upsert({
    where: { tripId_email: { tripId: rome.id, email: "noor.fatima@example.com" } },
    update: { role: "Editor", relation: "Partner", status: "active", userId: noor.id, name: "Noor Fatima" },
    create: { tripId: rome.id, userId: noor.id, name: "Noor Fatima", email: "noor.fatima@example.com", role: "Editor", relation: "Partner", status: "active" },
  });
  // Day 1 exactly as specified: 09:00 Sant'Eustachio, 10:00 Pantheon, 12:30 Roscioli.
  const romeDay1 = [
    { date: "2027-03-14", time: "09:00", title: "Coffee at Sant'Eustachio Il Caffè", place: "Sant'Eustachio Il Caffè, Piazza di Sant'Eustachio 82", durationMin: 45, costEur: 4, category: "coffee", notes: "Classic Roman standing espresso.", walkToNextMin: 10, walkToNextMetres: 800, aiSuggested: false },
    { date: "2027-03-14", time: "10:00", title: "Visit the Pantheon", place: "Pantheon, Piazza della Rotonda", durationMin: 90, costEur: 5, category: "sightseeing", notes: "Go early; the oculus light is best mid-morning.", walkToNextMin: 15, walkToNextMetres: 1200, aiSuggested: false },
    { date: "2027-03-14", time: "12:30", title: "Lunch at Roscioli Salumeria", place: "Roscioli Salumeria, Via dei Giubbonari 21", durationMin: 75, costEur: 28, category: "food", notes: "Deli-restaurant; book ahead.", walkToNextMin: 20, walkToNextMetres: 1500, aiSuggested: false },
    { date: "2027-03-14", time: "15:00", title: "Colosseum and Roman Forum", place: "Colosseum, Piazza del Colosseo 1", durationMin: 180, costEur: 18, category: "sightseeing", notes: "Timed ticket — the Forum is included.", aiSuggested: true },
  ];
  const romeRest = [
    { date: "2027-03-15", time: "09:30", title: "Vatican Museums and St Peter's", place: "Vatican Museums", durationMin: 240, costEur: 20, category: "sightseeing", aiSuggested: true },
    { date: "2027-03-15", time: "14:30", title: "Wander Trastevere", place: "Trastevere", durationMin: 120, costEur: 0, category: "sightseeing", aiSuggested: true },
    { date: "2027-03-16", time: "10:00", title: "Trevi Fountain and Piazza Navona", place: "Trevi Fountain", durationMin: 90, costEur: 0, category: "sightseeing", aiSuggested: true },
    { date: "2027-03-16", time: "12:30", title: "Food walk in Testaccio", place: "Testaccio Market", durationMin: 120, costEur: 18, category: "food", aiSuggested: true },
    { date: "2027-03-17", time: "10:00", title: "Villa Borghese gardens and gallery", place: "Villa Borghese", durationMin: 150, costEur: 15, category: "sightseeing", aiSuggested: true },
    { date: "2027-03-18", time: "10:00", title: "Slow morning — coffee in Campo de' Fiori", place: "Campo de' Fiori", durationMin: 90, costEur: 12, category: "food", aiSuggested: true },
  ];
  for (const e of [...romeDay1, ...romeRest]) {
    await prisma.itineraryEntry.create({ data: { ...e, tripId: rome.id } });
  }
  await prisma.budget.upsert({
    where: { tripId: rome.id },
    update: { total: 800, estimated: 740, spent: 312, perCategory: JSON.stringify({ food: 120, sightseeing: 95, transport: 47, stay: 50 }), splits: JSON.stringify([{ name: "Noor", amountEur: 184 }, { name: "Sara", amountEur: 128 }]) },
    create: { tripId: rome.id, total: 800, estimated: 740, spent: 312, perCategory: JSON.stringify({ food: 120, sightseeing: 95, transport: 47, stay: 50 }), splits: JSON.stringify([{ name: "Noor", amountEur: 184 }, { name: "Sara", amountEur: 128 }]) },
  });

  // --- Lisbon, 2–5 May 2027 — full AI plan (was 4 hand-written entries, Days 3–4 empty) ---
  const lisbon = await trip("Lisbon spring break", {
    title: "Lisbon spring break", destination: "Lisbon", city: "Lisbon", country: "Portugal",
    startDate: "2027-05-02", endDate: "2027-05-05", budgetTotalEur: 600,
    coverKey: LISBON_COVER.coverKey, coverUrl: LISBON_COVER.coverUrl,
  });
  await insertPlan(lisbon.id, await generateAiPlan({
    destination: "Lisbon", startDate: "2027-05-02", endDate: "2027-05-05",
    preferences: {
      pace: "Balanced", interests: ["Food", "Architecture"], budgetPerDay: 150,
      style: "Relaxed", mornings: "Slow starts", food: "Local restaurants & markets",
      mustDos: ["Ride Tram 28 through Alfama"], avoid: [],
    },
  }));
  await prisma.budget.upsert({
    where: { tripId: lisbon.id },
    update: { total: 600, estimated: 540, spent: 0, perCategory: "{}", splits: "[]" },
    create: { tripId: lisbon.id, total: 600, estimated: 540, spent: 0, perCategory: "{}", splits: "[]" },
  });

  // --- Kyoto, 12–16 Oct 2027 — full AI plan (was 3 hand-written entries, Days 3–5 empty) ---
  const kyoto = await trip("Kyoto in autumn", {
    title: "Kyoto in autumn", destination: "Kyoto", city: "Kyoto", country: "Japan",
    startDate: "2027-10-12", endDate: "2027-10-16", budgetTotalEur: 1200,
    coverKey: KYOTO_COVER.coverKey, coverUrl: KYOTO_COVER.coverUrl,
  });
  await insertPlan(kyoto.id, await generateAiPlan({
    destination: "Kyoto", startDate: "2027-10-12", endDate: "2027-10-16",
    preferences: {
      pace: "Balanced", interests: ["Food", "History"], budgetPerDay: 240,
      style: "Relaxed", mornings: "Early — before 8am", food: "Local restaurants & markets",
      mustDos: ["Fushimi Inari at sunrise"], avoid: [],
    },
  }));
  await prisma.budget.upsert({
    where: { tripId: kyoto.id },
    update: { total: 1200, estimated: 1100, spent: 0, perCategory: "{}", splits: "[]" },
    create: { tripId: kyoto.id, total: 1200, estimated: 1100, spent: 0, perCategory: "{}", splits: "[]" },
  });

  // --- Lahore, 10–13 Feb 2027 — full AI plan (was 5 hand-written entries, Day 4 empty) ---
  const lahore = await trip("Lahore — homecoming", {
    title: "Lahore — homecoming", destination: "Lahore", city: "Lahore", country: "Pakistan",
    startDate: "2027-02-10", endDate: "2027-02-13", budgetTotalEur: 400,
    coverKey: LAHORE_COVER.coverKey, coverUrl: LAHORE_COVER.coverUrl,
  });
  await insertPlan(lahore.id, await generateAiPlan({
    destination: "Lahore", startDate: "2027-02-10", endDate: "2027-02-13",
    preferences: {
      pace: "Balanced", interests: ["Food", "History"], budgetPerDay: 100,
      style: "Relaxed", mornings: "Slow starts", food: "Local restaurants & markets",
      mustDos: ["Badshahi Mosque"], avoid: [],
    },
  }));
  await prisma.budget.upsert({
    where: { tripId: lahore.id },
    update: { total: 400, estimated: 320, spent: 0, perCategory: "{}", splits: "[]" },
    create: { tripId: lahore.id, total: 400, estimated: 320, spent: 0, perCategory: "{}", splits: "[]" },
  });

  // --- Porto, 10–20 Dec 2027 (11 days, Relaxed, Food + Architecture, Port wine cellar must-do, no nightlife) ---
  const porto = await trip("Porto — slow December", {
    title: "Porto — slow December", destination: "Porto", city: "Porto", country: "Portugal",
    startDate: "2027-12-10", endDate: "2027-12-20", budgetTotalEur: 900,
    coverKey: PORTO_COVER.coverKey, coverUrl: PORTO_COVER.coverUrl,
  });
  await insertPlan(porto.id, await generateAiPlan({
    destination: "Porto", startDate: "2027-12-10", endDate: "2027-12-20",
    preferences: {
      pace: "Relaxed", interests: ["Food", "Architecture"], budgetPerDay: 80,
      style: "Slow mornings, long lunches", mornings: "Slow starts", food: "Local food, wine",
      mustDos: ["Port wine cellar tour and tasting"], avoid: ["nightlife"],
    },
  }));
  await prisma.budget.upsert({
    where: { tripId: porto.id },
    update: { total: 900, estimated: 820, spent: 0, perCategory: "{}", splits: "[]" },
    create: { tripId: porto.id, total: 900, estimated: 820, spent: 0, perCategory: "{}", splits: "[]" },
  });

  // --- Saved places (8, with photos) ---
  const places = [
    { name: "Pantheon", city: "Rome", category: "sightseeing", address: "Piazza della Rotonda, Rome", cost: "€5", duration: "1.5 hours", notes: "Best mid-morning.", photoUrl: ROME_COVER.coverUrl, tripId: rome.id },
    { name: "Roscioli Salumeria", city: "Rome", category: "food", address: "Via dei Giubbonari 21, Rome", cost: "€28", duration: "1.25 hours", notes: "Book ahead.", photoUrl: ROSCIOLI_PHOTO, tripId: rome.id },
    { name: "Sant'Eustachio Il Caffè", city: "Rome", category: "coffee", address: "Piazza di Sant'Eustachio 82, Rome", cost: "€4", duration: "45 min", notes: "Standing espresso.", photoUrl: ROME_COVER.coverUrl, tripId: rome.id },
    { name: "Badshahi Mosque", city: "Lahore", category: "sightseeing", address: "Walled City, Lahore", cost: "Free", duration: "1.5 hours", notes: "Lahore's icon.", photoUrl: LAHORE_COVER.coverUrl, tripId: lahore.id },
    { name: "Taylor's Port Lodge", city: "Porto", category: "activity", address: "Rua do Choupelo 250, Vila Nova de Gaia", cost: "€18", duration: "2 hours", notes: "Port wine cellar must-do.", photoUrl: PORTO_COVER.coverUrl, tripId: porto.id },
    { name: "Livraria Lello", city: "Porto", category: "sightseeing", address: "Rua das Carmelitas 144, Porto", cost: "€8", duration: "1 hour", notes: "Book a timed ticket.", photoUrl: PORTO_COVER.coverUrl, tripId: porto.id },
    { name: "Tram 28", city: "Lisbon", category: "transport", address: "Martim Moniz, Lisbon", cost: "€3", duration: "1 hour", notes: "Board at Martim Moniz.", photoUrl: LISBON_COVER.coverUrl, tripId: lisbon.id },
    { name: "Fushimi Inari Taisha", city: "Kyoto", category: "sightseeing", address: "68 Fukakusa Yabunouchicho, Fushimi, Kyoto", cost: "Free", duration: "2.5 hours", notes: "Go before 08:00.", photoUrl: KYOTO_COVER.coverUrl, tripId: kyoto.id },
  ];
  for (const p of places) {
    const existing = await prisma.savedPlace.findFirst({ where: { name: p.name, city: p.city } });
    if (!existing) await prisma.savedPlace.create({ data: { ...p, userId: noor.id } });
  }

  // --- Travel Inbox ---
  const inbox = [
    { sourceType: "link", sourceUrl: "https://www.instagram.com/p/roscioli-rome", status: "needs-review", name: "Roscioli Salumeria", city: "Rome", category: "food", address: "Via dei Giubbonari 21, Rome", cost: "€28", notes: "Seen on Instagram — deli lunch in Rome.", photoUrl: ROSCIOLI_PHOTO },
    { sourceType: "link", sourceUrl: "https://www.instagram.com/p/tram28-lisbon", status: "needs-review", name: "Tram 28", city: "Lisbon", category: "transport", address: "Martim Moniz, Lisbon", cost: "€3", notes: "Tram ride through Alfama." },
    { sourceType: "note", text: "That port wine cellar in Gaia Sara mentioned", status: "needs-review", name: "Taylor's Port Lodge", city: "Porto", category: "activity", address: "Rua do Choupelo 250, Vila Nova de Gaia", cost: "€18", notes: "From Sara's note." },
    { sourceType: "screenshot", text: "Screenshot of a Kyoto tea house", status: "saved", name: "Camellia Tea House", city: "Kyoto", category: "activity", address: "Gion, Kyoto", cost: "€25", notes: "Tea ceremony — already saved." },
  ];
  for (const item of inbox) {
    const existing = await prisma.inboxItem.findFirst({ where: { name: item.name, city: item.city } });
    if (!existing) await prisma.inboxItem.create({ data: { ...item, userId: noor.id } });
  }
  // Repair: an inbox item with status "saved" must have a Saved Place —
  // the seeded Camellia Tea House used to be "saved" in the Inbox but
  // missing from Saved Places, so confirming it could never show up there.
  // The confirm endpoint dedups by name+city, so this never duplicates.
  for (const item of inbox.filter((i) => i.status === "saved")) {
    const place = await prisma.savedPlace.findFirst({ where: { name: item.name, city: item.city } });
    if (!place) {
      await prisma.savedPlace.create({
        data: { name: item.name, city: item.city, category: item.category, address: item.address, cost: item.cost, notes: item.notes, userId: noor.id },
      });
    }
  }

  // --- Reminders (11) ---
  const reminders = [
    { title: "Check passport validity for Rome", tripId: rome.id, dueDate: "2027-01-14", leadDays: 60, category: "documents", status: "done" },
    { title: "Book flights to Rome", tripId: rome.id, dueDate: "2027-01-28", leadDays: 45, category: "flights", status: "pending" },
    { title: "Book hotel in Rome", tripId: rome.id, dueDate: "2027-02-14", leadDays: 30, category: "stays", status: "pending" },
    { title: "Buy travel insurance", tripId: rome.id, dueDate: "2027-03-01", leadDays: 14, category: "insurance", status: "pending" },
    { title: "Book Roscioli table", tripId: rome.id, dueDate: "2027-03-07", leadDays: 7, category: "food", status: "pending" },
    { title: "Pack for Rome", tripId: rome.id, dueDate: "2027-03-13", leadDays: 1, category: "packing", status: "pending" },
    { title: "Book flights to Lisbon", tripId: lisbon.id, dueDate: "2027-03-15", leadDays: 45, category: "flights", status: "pending" },
    { title: "Book hotel in Lisbon", tripId: lisbon.id, dueDate: "2027-04-02", leadDays: 30, category: "stays", status: "pending" },
    { title: "Check visa requirements for Japan", tripId: kyoto.id, dueDate: "2027-08-12", leadDays: 60, category: "documents", status: "pending" },
    { title: "Book Port wine cellar tour", tripId: porto.id, dueDate: "2027-11-10", leadDays: 30, category: "activity", status: "pending" },
    { title: "Pack warm layers for Porto", tripId: porto.id, dueDate: "2027-12-09", leadDays: 1, category: "packing", status: "pending" },
  ];
  for (const r of reminders) {
    const existing = await prisma.reminder.findFirst({ where: { title: r.title, tripId: r.tripId } });
    if (!existing) await prisma.reminder.create({ data: { ...r, userId: noor.id } });
  }

  // --- Travel Buddies (8), incl. Sarah, 25, Amsterdam, Rome 12–17 Jan, 92% ---
  const buddies = [
    { name: "Sarah", age: 25, homeCity: "Amsterdam", destination: "Rome", startDate: "2027-01-12", endDate: "2027-01-17", matchPercent: 92, interests: ["Food", "Architecture", "Photography"], bio: "Slow mornings, long lunches, always up for a food market." },
    { name: "Marco", age: 29, homeCity: "Milan", destination: "Rome", startDate: "2027-03-14", endDate: "2027-03-18", matchPercent: 88, interests: ["Food", "History"], bio: "Roman at heart, happy to show the non-touristy side." },
    { name: "Aisha", age: 27, homeCity: "London", destination: "Lisbon", startDate: "2027-05-02", endDate: "2027-05-05", matchPercent: 85, interests: ["Food", "Beaches"], bio: "Lisbon first-timer looking for a relaxed travel buddy." },
    { name: "Kenji", age: 31, homeCity: "Osaka", destination: "Kyoto", startDate: "2027-10-12", endDate: "2027-10-16", matchPercent: 90, interests: ["Temples", "Food", "Photography"], bio: "Kyoto local-ish, loves showing the quiet corners." },
    { name: "Elena", age: 26, homeCity: "Barcelona", destination: "Porto", startDate: "2027-12-10", endDate: "2027-12-20", matchPercent: 84, interests: ["Architecture", "Wine"], bio: "Architecture nerd, port wine enthusiast." },
    { name: "Tom", age: 33, homeCity: "Dublin", destination: "Porto", startDate: "2027-12-12", endDate: "2027-12-19", matchPercent: 79, interests: ["Food", "Hiking"], bio: "Slow traveller, likes cooking classes." },
    { name: "Priya", age: 24, homeCity: "Manchester", destination: "Lahore", startDate: "2027-02-10", endDate: "2027-02-13", matchPercent: 87, interests: ["Food", "History", "Markets"], bio: "First trip to Lahore — food first, always." },
    { name: "Jonas", age: 28, homeCity: "Berlin", destination: "Lisbon", startDate: "2027-05-03", endDate: "2027-05-06", matchPercent: 76, interests: ["Surfing", "Nightlife"], bio: "Surf in the morning, old town in the evening." },
  ];
  const travellerIds: Record<string, string> = {};
  for (const b of buddies) {
    const existing = await prisma.traveller.findFirst({ where: { name: b.name, destination: b.destination } });
    const t = existing
      ? await prisma.traveller.update({ where: { id: existing.id }, data: { ...b, interests: JSON.stringify(b.interests) } })
      : await prisma.traveller.create({ data: { ...b, interests: JSON.stringify(b.interests) } });
    travellerIds[b.name] = t.id;
  }

  // Connections + messages (seeded directly; in the app, messages need an accepted connection).
  const sarahConn = await prisma.connection.findFirst({ where: { fromUserId: noor.id, toTravellerId: travellerIds["Sarah"] } });
  const conn = sarahConn ?? (await prisma.connection.create({ data: { fromUserId: noor.id, toTravellerId: travellerIds["Sarah"], status: "accepted" } }));
  const marcoConn = await prisma.connection.findFirst({ where: { fromUserId: noor.id, toTravellerId: travellerIds["Marco"] } });
  if (!marcoConn) await prisma.connection.create({ data: { fromUserId: noor.id, toTravellerId: travellerIds["Marco"], status: "pending" } });
  // Incoming pending request: Tom (Porto) -> Noor.
  const tomConn = await prisma.connection.findFirst({ where: { fromTravellerId: travellerIds["Tom"], toUserId: noor.id } });
  if (!tomConn) await prisma.connection.create({ data: { fromTravellerId: travellerIds["Tom"], toTravellerId: travellerIds["Tom"], toUserId: noor.id, status: "pending" } });
  const msgCount = await prisma.message.count({ where: { fromUserId: noor.id, toId: travellerIds["Sarah"] } });
  if (msgCount === 0) {
    await prisma.message.create({ data: { fromUserId: noor.id, toId: travellerIds["Sarah"], text: "Hi Sarah! Saw you're heading to Rome 12–17 Jan — I'm planning Rome in March, would love to swap tips." } });
    await prisma.message.create({ data: { fromUserId: noor.id, toId: travellerIds["Sarah"], text: "Roscioli is top of my list — have you been?" } });
  }
  void conn;

  // Travel requests
  const tr = await prisma.travelRequest.findFirst({ where: { destination: "Rome", userId: noor.id } });
  if (!tr) {
    await prisma.travelRequest.create({ data: { destination: "Rome", startDate: "2027-01-12", endDate: "2027-01-17", travellers: 1, budgetPerDay: 80, interests: JSON.stringify(["Food", "Architecture"]), notes: "Looking for a relaxed buddy for Rome.", userId: noor.id } });
  }

  // MCP: one read-only ChatGPT connection + a sample activity row.
  await prisma.mcpConnection.upsert({
    where: { provider: "ChatGPT" },
    update: { scope: "read-only", connected: true },
    create: { provider: "ChatGPT", scope: "read-only", connected: true },
  });
  const actCount = await prisma.mcpActivity.count();
  if (actCount === 0) {
    await prisma.mcpActivity.create({ data: { provider: "ChatGPT", tool: "list_trips", status: "ok", detail: "Seed activity" } });
  }

  console.log("Seed complete:");
  console.log(`  users: Noor (${noor.email}) + Sara`);
  console.log(`  trips: Rome, Lisbon, Kyoto, Lahore, Porto (11-day AI plan generated offline)`);
  const placeCount = await prisma.savedPlace.count();
  console.log(`  buddies: ${Object.keys(travellerIds).length}, reminders: 11, saved places: ${placeCount}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
