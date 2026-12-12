// Fetch client for the ROAM API (apps/api, http://localhost:4000/api).
// Every helper unwraps the backend's { trips } / { trip } / { entries } …
// response envelopes and returns plain data. When the API is down it throws
// ApiError; pages show an empty / sign-in state — never seed data.
const BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api").replace(/\/$/, "");

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) { super(message); this.status = status; }
}

function token(): string | null {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem("roam_token"); } catch { return null; }
}

export function setToken(t: string | null) {
  if (typeof window === "undefined") return;
  try { if (t) localStorage.setItem("roam_token", t); else localStorage.removeItem("roam_token"); } catch { /* ignore */ }
  try { window.dispatchEvent(new Event("roam:auth-changed")); } catch { /* ignore */ }
}

// True when a token is stored — lets pages branch on signed-in state
// without calling ensureDemoSession (which must never auto-sign-in in prod).
export function isSignedIn(): boolean {
  return token() !== null;
}

// Sign out: clears the stored token (the server-side JWT itself stays
// valid until expiry — there is no token revocation yet).
export function logout() {
  setToken(null);
}

function isLocalApi(): boolean {
  return (
    BASE.startsWith("http://localhost:") ||
    BASE.startsWith("http://127.0.0.1:") ||
    BASE.startsWith("https://localhost:")
  );
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(init.headers as Record<string, string>) };
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  // AI generation is slow (Render free tier takes ~50s to wake), so /ai/*
  // and /discover (which can call an LLM + resolve covers) get a longer
  // timeout than normal calls.
  const timeoutMs = path.startsWith("/ai/") || path.startsWith("/discover") ? 90_000 : 30_000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("The ROAM service is taking too long to respond — it may be waking up. Try again in a moment.", 408);
    }
    throw new ApiError("Couldn't reach the ROAM service. Check your connection and try again.", 0);
  } finally {
    clearTimeout(timeout);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 401) {
      // Signed out (or token expired) — never report this as "unreachable".
      let message = "You're signed out — sign in to continue.";
      try { const j = JSON.parse(text); if (j?.error?.message && typeof j.error.message === "string" && !/^\s*\{/.test(j.error.message)) message = j.error.message; } catch { /* keep default */ }
      throw new ApiError(message, 401);
    }
    let message = text || `Request failed (${res.status})`;
    try { const j = JSON.parse(text); if (j?.error?.message) message = j.error.message; } catch { /* keep text */ }
    throw new ApiError(message, res.status);
  }
  return res.json() as Promise<T>;
}

export const api = {
  base: BASE,
  get: <T>(p: string) => req<T>(p),
  post: <T>(p: string, body?: unknown) => req<T>(p, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T>(p: string, body?: unknown) => req<T>(p, { method: "PUT", body: JSON.stringify(body ?? {}) }),
  patch: <T>(p: string, body?: unknown) => req<T>(p, { method: "PATCH", body: JSON.stringify(body ?? {}) }),
  del: <T>(p: string) => req<T>(p, { method: "DELETE" }),
};

// --- Auth ---
export const login = async (email: string, password: string) => {
  const r = await api.post<{ user: any; token: string }>("/auth/login", { email, password });
  setToken(r.token);
  return r.user;
};
// Demo session for LOCAL development only: the API seeds Noor as the demo
// user. Call before live API calls; returns true when a token is available,
// false when the API is down (callers then fall back to seed data). Never
// throws. In production (non-localhost API URL) this does NOTHING —
// auto-signing every visitor in as the demo user with a publicly known
// password would give strangers Noor's account. Real users sign in on
// /login instead.
export const ensureDemoSession = async (): Promise<boolean> => {
  if (token()) return true;
  if (!isLocalApi()) return false;
  try {
    await login("noor.fatima@example.com", "roam-demo-123");
    return true;
  } catch {
    return false;
  }
};
export const register = async (body: any) => {
  const r = await api.post<{ user: any; token: string }>("/auth/register", body);
  setToken(r.token);
  return r.user;
};
export const getMe = () => api.get<{ user: any }>("/auth/me").then((r) => r.user);
export const updateMe = (body: any) => api.patch<{ user: any }>("/auth/me", body).then((r) => r.user);
export const changePassword = (currentPassword: string, newPassword: string) =>
  api.patch<{ message: string }>("/auth/me/password", { currentPassword, newPassword });
// Forgot/reset: the API stores a single-use reset token (1h) but no email
// provider is connected yet, so no reset email can actually be delivered.
// requestPasswordReset still returns the generic success message — the
// /forgot-password page says plainly that email delivery isn't set up yet.
export const requestPasswordReset = (email: string) =>
  api.post<{ message: string }>("/auth/forgot-password", { email });
export const resetPassword = (token: string, newPassword: string) =>
  api.post<{ message: string }>("/auth/reset-password", { token, newPassword });
export const updateNotifications = (body: any) =>
  api.patch<{ user: any; notifications: any }>("/auth/me/notifications", body);

// --- Trips (backend returns { trips } / { trip }) ---
export const getTrips = () => api.get<{ trips: any[] }>("/trips").then((r) => r.trips);
export const getTrip = (id: string) => api.get<{ trip: any }>(`/trips/${id}`).then((r) => r.trip);
export const createTrip = (body: any) => api.post<{ trip: any }>("/trips", body).then((r) => r.trip);
export const deleteTrip = (id: string) => api.del(`/trips/${id}`);
export const inviteMember = (tripId: string, body: any) => api.post(`/trips/${tripId}/members`, body);
export const updateMemberRole = (tripId: string, memberId: string, body: any) => api.patch(`/trips/${tripId}/members/${memberId}`, body);
export const removeMember = (tripId: string, memberId: string) => api.del(`/trips/${tripId}/members/${memberId}`);
export const updateTripCover = (tripId: string, body: any) => api.post(`/trips/${tripId}/cover`, body);

// --- Itinerary (backend returns { entries } / { entry }) ---
export const getItinerary = (tripId: string) => api.get<{ entries: any[] }>(`/trips/${tripId}/itinerary`).then((r) => r.entries);
export const addItinerary = (tripId: string, body: any) => api.post<{ entry: any }>(`/trips/${tripId}/itinerary`, body).then((r) => r.entry);
export const deleteItineraryEntry = (entryId: string) => api.del(`/itinerary/${entryId}`);

// --- Saved Places (backend returns { places } / { place }; add-to-itinerary is POST /places/:id/add-to-itinerary) ---
export const getPlaces = (params?: { city?: string; tripId?: string }) => {
  const q = new URLSearchParams(params as Record<string, string>).toString();
  return api.get<{ places: any[] }>(q ? `/places?${q}` : "/places").then((r) => r.places);
};
export const createPlace = (body: any) => api.post<{ place: any }>("/places", body).then((r) => r.place);
export const addPlaceToItinerary = (placeId: string, body: { tripId: string; date: string; time: string }) =>
  api.post<{ entry: any }>(`/places/${placeId}/add-to-itinerary`, body).then((r) => r.entry);

// --- Budget (backend returns { budget, expenses, estimate } ; expenses: { id, tripId, label, amount, category, payer, date, note }) ---
// estimate is the whole-trip split (Flights / Stay / Food / Transport / Sights / Other) that adds up to the total budget.
export const getBudget = (tripId: string) =>
  api.get<{ budget: any; expenses: any[]; estimate?: any }>(`/trips/${tripId}/budget`).then((r) => ({ budget: r.budget, expenses: r.expenses || [], estimate: r.estimate || null }));
export const addExpense = (tripId: string, body: { label: string; amount: number; category: "Flights" | "Stay" | "Food" | "Transport" | "Sights" | "Other"; payer: string; date?: string; note?: string }) =>
  api.post<{ expense: any; budget: any }>(`/trips/${tripId}/budget/expenses`, body);
export const deleteExpense = (tripId: string, expenseId: string) =>
  api.del<{ budget: any }>(`/trips/${tripId}/budget/expenses/${expenseId}`).then((r) => r.budget);

// --- Travel Inbox (backend returns { items } / { item, place? }) ---
export const getInbox = (status?: string) => api.get<{ items: any[] }>(status ? `/inbox?status=${status}` : "/inbox").then((r) => r.items);
export const addInbox = (body: any) => api.post<any>("/inbox", body);
// Confirm posts field overrides straight to POST /inbox/:id/confirm —
// there is no separate confirmInbox() helper (it took no body, so the
// overrides could never travel through it).
export const deleteInbox = (id: string) => api.del(`/inbox/${id}`);

// --- Reminders (backend returns { reminders } / { reminder }) ---
export const getReminders = (tripId?: string) => api.get<{ reminders: any[] }>(tripId ? `/reminders?tripId=${tripId}` : "/reminders").then((r) => r.reminders);
export const createReminder = (body: any) => api.post<{ reminder: any }>("/reminders", body).then((r) => r.reminder);
export const updateReminder = (id: string, body: any) => api.patch<{ reminder: any }>(`/reminders/${id}`, body).then((r) => r.reminder);
export const deleteReminder = (id: string) => api.del(`/reminders/${id}`);
export const remindersIcsUrl = () => `${BASE}/reminders/export.ics`;

// --- Calendar (backend returns { month, trips, reminders }) ---
export const getCalendar = (month?: string) => api.get<any>(month ? `/calendar?month=${month}` : "/calendar");

// --- Travel Buddies (backend: GET /buddies/discovery?destination=, POST /buddies/:id/interested) ---
export const getBuddies = (params?: { destination?: string; startDate?: string; endDate?: string }) => {
  const q = new URLSearchParams(params as Record<string, string>).toString();
  return api.get<{ travellers: any[] }>(q ? `/buddies/discovery?${q}` : "/buddies/discovery").then((r) => r.travellers);
};
export const getBuddy = (id: string) => api.get<{ traveller: any }>(`/buddies/${id}`).then((r) => r.traveller);
export const expressInterest = (id: string) => api.post(`/buddies/${id}/interested`, {});
export const reportBuddy = (id: string, body: { reason: string; details?: string }) =>
  api.post<{ report: any }>(`/buddies/${id}/report`, body).then((r) => r.report);
export const blockBuddy = (id: string) => api.post<{ block: any }>(`/buddies/${id}/block`, {});
export const unblockBuddy = (id: string) => api.post<{ blocked: boolean }>(`/buddies/${id}/unblock`, {});
export const getBlockedBuddies = () => api.get<{ blocked: any[] }>("/buddies/blocked").then((r) => r.blocked);
export const getConnections = () => api.get<{ connections: any[] }>("/connections").then((r) => r.connections);
export const acceptConnection = (id: string) => api.post(`/connections/${id}/accept`, {});
export const declineConnection = (id: string) => api.post(`/connections/${id}/decline`, {});
export const getMessages = (withId?: string) => api.get<{ messages: any[] }>(withId ? `/messages?with=${withId}` : "/messages").then((r) => r.messages);
export const sendMessage = (body: any) => api.post("/messages", body);
export const createTravelRequest = (body: any) => api.post("/travel-requests", body);
export const getTravelRequests = () => api.get<{ travelRequests: any[] }>("/travel-requests").then((r) => r.travelRequests);

// --- Bookings: NO fake prices. POST /bookings/search returns prefilled Booking.com + Skyscanner URLs + saved search. ---
export const searchBookings = (body: { type: "stays" | "flights"; destination: string; checkIn: string; checkOut: string; adults?: number }) =>
  api.post<any>("/bookings/search", body);
export const getBookingSearches = () => api.get<{ searches: any[] }>("/bookings/searches").then((r) => r.searches);

// --- Discover: POST /api/discover { departure, totalBudget, days, ... } -> { source: "gemini"|"openai"|"offline", suggestions: [...] } ---
// No auth — discovery is the front door and works signed out.
export const discover = (body: any) => api.post<{ source: string; suggestions: any[] }>("/discover", body);

// --- AI: POST /ai/plan { destination, startDate, endDate, preferences } -> { plan } ---
export const generateAiPlan = (body: any) => api.post<{ plan: any }>("/ai/plan", body).then((r) => r.plan);
export const planTripWithAi = (tripId: string, body: any) => api.post<{ plan: any }>(`/ai/trips/${tripId}/plan-with-ai`, body).then((r) => r.plan);

// --- MCP: GET /mcp/tools, POST /mcp/run { tool, args } ---
export const getMcpTools = () => api.get<{ tools: any[] }>("/mcp/tools").then((r) => r.tools);
export const runMcpTool = (tool: string, args: any) => api.post<any>("/mcp/run", { tool, args });
export const getMcpConnections = () => api.get<{ connections: any[] }>("/mcp/connections").then((r) => r.connections);
export const connectMcp = (body: any) => api.post("/mcp/connections", body);
export const disconnectMcp = (provider: string) => api.del(`/mcp/connections/${provider}`);
export const getMcpActivity = () => api.get<{ activity: any[] }>("/mcp/activity").then((r) => r.activity);
