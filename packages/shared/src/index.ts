// ROAM shared types — used by apps/api and apps/web.
// Keep this file free of Node/Prisma imports so the web app can import it directly.

export type MemberRole = "Editor" | "Viewer";
export type MemberRelation = "Friend" | "Partner" | "Family" | "TravelBuddy";
export type MemberStatus = "active" | "invited";

export interface User {
  id: string;
  name: string;
  email: string;
  homeCity?: string | null;
  currency?: string | null;
  language?: string | null;
  travelStyle?: string | null;
  pace?: string | null;
  interests?: string[];
  budgetPerDay?: number | null;
  /** Default TOTAL budget for a whole trip, incl. flights + hotel. */
  totalBudget?: number | null;
  bio?: string | null;
  avatarUrl?: string | null;
  notifications?: NotificationPreferences;
  createdAt: string;
}

export type UserProfile = User;

export type ReminderLeadTime = "same-day" | "1-day" | "3-days" | "1-week";

export interface NotificationPreferences {
  emailReminders: boolean;
  push: boolean;
  reminderLeadTime: ReminderLeadTime;
  tripUpdates: boolean;
  buddyMessages: boolean;
  weeklyDigest: boolean;
}

export interface TripMember {
  id: string;
  tripId: string;
  userId?: string | null;
  name: string;
  email?: string | null;
  role: MemberRole;
  relation: MemberRelation;
  status: MemberStatus;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  city: string;
  country?: string | null;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  budgetTotalEur?: number | null;
  coverKey?: string | null;
  coverUrl?: string | null;
  ownerId: string;
  createdAt: string;
  members?: TripMember[];
  itinerary?: ItineraryEntry[];
}

export type EntryCategory =
  | "coffee"
  | "sightseeing"
  | "food"
  | "activity"
  | "transport"
  | "stay"
  | "free-time"
  | "nightlife"
  | "shopping"
  | "other";

export interface ItineraryEntry {
  id: string;
  tripId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  title: string;
  place?: string | null;
  durationMin?: number | null;
  costEur?: number | null;
  category: EntryCategory;
  notes?: string | null;
  walkToNextMin?: number | null;
  walkToNextMetres?: number | null;
  aiSuggested: boolean;
}

export interface SavedPlace {
  id: string;
  name: string;
  city: string;
  category: string;
  address?: string | null;
  cost?: string | null;
  duration?: string | null;
  notes?: string | null;
  photoUrl?: string | null;
  tripId?: string | null;
  userId?: string | null;
  createdAt: string;
}

export interface BudgetSplit {
  userId?: string;
  name: string;
  amountEur: number;
}

export interface Budget {
  id: string;
  tripId: string;
  total: number;
  estimated: number;
  spent: number;
  perCategory: Record<string, number>;
  splits: BudgetSplit[];
}

export type InboxSourceType = "link" | "note" | "screenshot";
export type InboxStatus = "needs-review" | "saved";

export interface InboxItem {
  id: string;
  sourceType: InboxSourceType;
  sourceUrl?: string | null;
  text?: string | null;
  status: InboxStatus;
  name?: string | null;
  city?: string | null;
  category?: string | null;
  address?: string | null;
  cost?: string | null;
  notes?: string | null;
  photoUrl?: string | null;
  userId?: string | null;
  createdAt: string;
}

export interface Reminder {
  id: string;
  title: string;
  tripId?: string | null;
  dueDate: string; // YYYY-MM-DD
  leadDays: number;
  category: string;
  status: "pending" | "done" | "overdue";
  userId?: string | null;
}

export interface BookingSearch {
  id: string;
  type: "stays" | "flights";
  destination: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  bookingUrl?: string | null;
  skyscannerUrl?: string | null;
  userId?: string | null;
  createdAt: string;
}

export interface Traveller {
  id: string;
  name: string;
  age: number;
  homeCity: string;
  destination: string;
  startDate: string;
  endDate: string;
  matchPercent: number;
  interests: string[];
  bio?: string | null;
  photoUrl?: string | null;
}

export type ExpenseCategory = "Stay" | "Food" | "Transport" | "Sights" | "Other";

export interface BudgetExpense {
  id: string;
  tripId: string;
  label: string;
  amount: number;
  category: ExpenseCategory;
  payer: string;
  date?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface BuddyReport {
  id: string;
  reporterId: string;
  travellerId: string;
  reason: string;
  details?: string | null;
  status: string;
  createdAt: string;
}

export interface BuddyBlock {
  id: string;
  blockerId: string;
  travellerId: string;
  createdAt: string;
}

export type ConnectionStatus = "pending" | "accepted" | "declined";

export interface Connection {
  id: string;
  fromUserId?: string | null;
  toTravellerId: string;
  fromTravellerId?: string | null;
  toUserId?: string | null;
  status: ConnectionStatus;
  createdAt: string;
}

export type ConnectionDirection = "incoming" | "outgoing";

export interface ConnectionWithDirection extends Connection {
  direction: ConnectionDirection;
  traveller?: Traveller | null;
}

export interface ChatMessage {
  id: string;
  fromUserId: string;
  toId: string;
  text: string;
  createdAt: string;
}

export interface TravelRequest {
  id: string;
  destination: string;
  startDate: string;
  endDate: string;
  travellers: number;
  /** TOTAL budget for the whole trip, incl. flights + hotel. */
  totalBudget?: number | null;
  budgetPerDay?: number | null;
  interests: string[];
  notes?: string | null;
  userId?: string | null;
  createdAt: string;
}

export type McpProvider = "ChatGPT" | "Claude" | "Gemini";
export type McpScope = "read-only" | "read-write";

export interface McpConnection {
  id: string;
  provider: McpProvider;
  scope: McpScope;
  connected: boolean;
  createdAt: string;
}

export interface McpActivity {
  id: string;
  provider?: string | null;
  tool: string;
  status: string;
  detail?: string | null;
  createdAt: string;
}

export type Pace = "Relaxed" | "Balanced" | "Packed";

export interface TripPreferences {
  pace: Pace;
  interests: string[];
  /** Total budget for the WHOLE trip, including flights + hotel. The input
   *  Noor enters — never treated as a per-day amount. */
  totalBudget?: number | null;
  /** Kept for backward compatibility: derived from total ÷ days when a
   *  total is given; total = per-day x days when only this is given. */
  budgetPerDay?: number | null;
  style?: string | null;
  mornings?: string | null;
  food?: string | null;
  mustDos: string[];
  avoid: string[];
}

export interface AiPlanRequest {
  destination: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  preferences: TripPreferences;
}

export interface AiPlanDayEntry {
  time: string;
  title: string;
  place: string;
  durationMin: number;
  costEur: number;
  category: EntryCategory;
  notes?: string;
  walkToNext?: { minutes: number; metres: number } | null;
}

export interface AiPlanDay {
  date: string;
  entries: AiPlanDayEntry[];
}

export interface AiSuggestedPlace {
  name: string;
  category: string;
  address?: string;
  cost?: string;
  why: string;
}

export interface AiPlanResponse {
  destination: string;
  startDate: string;
  endDate: string;
  days: AiPlanDay[];
  suggestedPlaces: AiSuggestedPlace[];
}

export interface ApiError {
  message: string;
  code?: string;
  retryable?: boolean;
}

export interface Cover {
  coverKey: string;
  coverUrl: string | null;
  label: string;
}
