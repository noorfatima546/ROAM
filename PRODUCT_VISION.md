# ROAM — Product Vision (Noor, 10 Dec 2026)

Source: Noor's own summary, sent 10 Dec 2026. This is the authority for what ROAM is and what to build next. The Figma prototype is the design authority; this document is the product authority.

## One-line definition

ROAM is an AI-powered, all-in-one travel platform that helps people go from wanting to travel to actually experiencing a trip.

> "From the desire to travel to the experience itself."
> "One platform. Every stage of the journey."

## The problem

People shouldn't have to use 10 different apps, websites, social media platforms and spreadsheets to organise one holiday. ROAM brings the entire travel-planning journey together in one place.

## What a user should be able to do

- Get travel inspiration even when they don't know where to go.
- Discover destinations that match their budget, interests and circumstances.
- Plan a complete trip with a personalised itinerary.
- Find attractions, restaurants, accommodation and transport.
- Understand the total cost before committing.
- Find people to travel with.
- Prepare for the trip, including packing, outfits and local information.
- Manage their plans while travelling.

## How it should feel

NOT another travel booking website or a commercial destination-discovery feed. It should feel like a personal travel assistant that understands what someone wants and helps them make it happen.

Example: "I have €350, four days, I'm leaving from Germany, and I want somewhere beautiful, affordable and lively." ROAM should suggest destinations, explain why they match, estimate the costs, and let the user turn their favourite idea into a complete trip. Someone who already knows they want Rome should be able to skip discovery and go straight to planning.

## Seven pillars

### 1. Personalised travel discovery (core)
For people who don't know where to go. User gives: departure city/country, budget, dates/duration, travellers, preferred weather, interests/activities, atmosphere, travel style, transport (train/flight/car/bus). ROAM suggests suitable destinations. Example: €300, Germany, 3 days, cold/snowy, architecture + nightlife, budget-friendly. Each recommendation contains: name + images, estimated transport cost, estimated accommodation cost, daily spending estimate, weather, activities, best areas to stay, travel duration/accessibility, reasons it matches. User can save, compare, or start planning. Principle: personalised, not an endless feed of sponsored/generic content.

### 2. AI trip planner (core — the heart of ROAM)
Select a destination from discovery or enter one directly. Inputs: destination, departure location, dates, days, budget, travellers, interests, pace, accommodation location if known. AI generates:
- A. Day-by-day itinerary (e.g. Rome 3 days: Day 1 Historical Rome, Day 2 Local experiences, Day 3 Art and architecture; each day Morning/Afternoon/Evening). Each activity: name + description, location, estimated duration, opening hours where available, ticket prices, transport directions, distance from previous activity, booking/information link.
- B. Smart optimisation: geographic distance, opening hours, travel time, duration, transport, preferences, daily energy/pace. Never send someone across a city three times in one day when nearby attractions group together.
- C. Editable plans: remove/add activities, change order, move between days, replace recommendations, adjust pace, regenerate ONE day without regenerating the whole trip. AI assists, never dictates.

### 3. Complete travel cost and budget manager (core)
Realistic financial picture before travelling. Categories: Transport (flights/trains/buses), Accommodation (hotels/hostels/apartments), Food, Activities, Local travel (metro/buses/taxis), Shopping (optional), Other (emergency/misc). Capabilities: total estimated cost, cost per person, cost per day, budget remaining, estimated vs actual, cost comparison between destinations, free/paid activity filters, group expense allocation. Example: €400 = Transport €80 + Accommodation €120 + Food €75 + Activities €45 + Local transport €25 + Emergency €55. User adjusts allocations and sees the effect. MUST distinguish verified live prices from estimates — never pretend an estimate is an available booking price.

### 4. Travel services and booking hub (expansion)
Transport (flights, trains, buses, airport transfers, car rentals, local public transport), Accommodation (hotels, hostels, apartments, guesthouses, budget stays, location-based suggestions), Activities (museums, attractions, tours, adventure, restaurants, events, local experiences). Initially external booking links/partner integrations; eventually direct booking. Never make the user restart their research on another platform.

### 5. Travel buddies and social connections (differentiating)
People who want to travel but have no one to go with. Profile: upcoming destinations, dates, budget, interests, travel style, pace, group size, languages, social preferences. Matching on compatibility (e.g. Amsterdam 15–19 Jan €300 nightlife/architecture/food vs 16–20 Jan €350 same interests = match). Capabilities: find people at same destination, overlapping dates, similar budgets, view profiles, request to connect, create group trips, collaboratively plan, share expenses/activities. Safety is part of the design, not an afterthought: privacy controls, blocking/reporting, verified identity options, user-controlled sharing of location and trip details. AI must never make a connection or send a message without Noor's approval.

### 6. Travel preparation assistant (personalisation)
- A. Smart packing list: destination, duration, weather, activities, season, preferences (winter Austria ≠ summer Italy).
- B. Outfit planning: daily outfits, weather-appropriate clothing, activity-based outfits, packing combinations, essentials.
- C. Documents and information: visa/entry info, passport validity reminders, insurance reminders, emergency contacts, local customs, useful phrases, currency, time zones. Visa info must come from reliable, current official sources.
- D. Personal checklist: book transport, confirm accommodation, check documents, arrange insurance, download maps, pack essentials.

### 7. In-trip travel companion (long-term)
Useful after arrival: today's itinerary, directions to next activity, nearby restaurants/attractions, local transport, saved bookings, actual expense tracking, mark activities completed, alternative activities, local tips, emergency info. Example: museum closed in Vienna → recommend another nearby activity fitting interests + remaining budget.

## One continuous journey (not seven disconnected tools)

1. Inspiration — "I want to travel, but I don't know where."
2. Destination selection — compare, select.
3. Trip creation — personalised itinerary.
4. Trip organisation — transport, accommodation, activities, restaurants.
5. Budget management — estimated expenses, manage spending.
6. Social connections — compatible travellers or invite friends.
7. Preparation — packing, outfits, weather, documents, essentials.
8. The actual trip — directions, nearby places, itinerary updates, expense tracking.
9. After travelling — save memories, completed trips, places visited.

## What makes ROAM different

Booking platforms find/book services; inspiration platforms discover places; social media shows content; itinerary planners organise activities; budget apps track expenses; travel communities meet people. ROAM connects these functions. Personalisation-first, not discovery-feed-first: one person wants cheap weekends, another luxury, another castles, another nightlife, another peaceful nature, another has no destination but a strict budget — their ROAM should look different. Personalisation develops over time: ask minimum info first, generate useful recommendations, learn from saved destinations/activities, let users update preferences, improve over time. Users should understand WHY something was recommended and be able to change it.

## App structure (Noor's)

- Discover — Find your next destination.
- My Trips — Create and manage journeys.
- Buddies — Find compatible travellers.
- Prepare — Get ready for your trip.
- Profile and preferences — Travel preferences, saved places, travel history, settings and privacy.
- Discover: personalised suggestions, comparisons, inspiration. My Trips: itinerary, bookings, maps, budget, group planning, trip management. Buddies: profiles, compatibility, connections, group trips. Prepare: packing, outfits, weather, documents, local info. Profile: personalisation settings, saved info, travel history.

## Business and technology

Free, widely usable platform, not just an itinerary generator. Core experience free; revenue from: affiliate commissions (hotel/flight/activity referrals), booking partnerships (revenue share), travel experiences commission, sponsored placements (clearly labelled, relevant), premium services (optional, never restricting essential planning), B2B partnerships (travel providers, tourism boards, businesses). Advertising must NOT be the foundation. Trust and useful recommendations first.
Stack: Frontend Next.js (Vercel), Backend Node.js/Express (Render), Prisma, Neon PostgreSQL, GitHub. MCP integration with AI assistants (ChatGPT read-only) is advanced, not core.

## Phases

- Phase 1 — The useful product (launch priority): destination discovery by budget/preferences; AI day-by-day itineraries; editable itineraries; activity/attraction recommendations; maps + local transport info; budget calculator; free/paid activity options; accommodation + transport search links; save/manage trips; responsive mobile interface.
- Phase 2 — The complete travel companion: buddy matching, group trip planning, shared itineraries, shared expenses, packing assistant, outfit recommendations, weather-based preparation, documents + local info hub, in-trip itinerary management.
- Phase 3 — The travel ecosystem: direct flight/accommodation booking, integrated activity bookings, transport ticket integrations, more advanced AI personalisation, real-time itinerary adjustments, offline travel assistance, international provider partnerships, more advanced social/community features.

Solo founder, zero-investment constraint — build Phase 1 genuinely useful before operationally complicated features (payments, direct bookings, social messaging).

## What is actually built so far (Noor's own assessment, 10 Dec 2026)

GitHub project, Next.js frontend + Node/Express backend, Vercel + Render deployments, Neon Postgres via Prisma, MCP exploration, database/deployment work started. NOT all seven pillars implemented — they are the vision/spec. Local-store vs persistent DB config needed verification before relying on real user data (since verified: Render /health returns dbMode prisma, Neon connected).

## Five principles ROAM should never lose

1. Personal, not generic: recommendations reflect the individual, not what's trending.
2. Useful, not commercial: help users make good decisions, even if that means recommending free activities or cheaper alternatives.
3. Affordable and accessible: essential planning features free.
4. Connected, not fragmented: discovery, planning, budgeting and preparation work together.
5. User controlled AI: users can edit, reject and understand AI recommendations.
