# TripSplit
**Live Demo :** https://tripsplit-psi-drab.vercel.app/

A collaborative group trip planner and deterministic expense splitter built with TanStack Start, React, Tailwind CSS, and Supabase. Friends can join a trip with a 6-character join code (no accounts or passwords required), plan a shared multi-stop itinerary on an interactive map, log expenses in real time with late-joiner and early-exit fairness, and settle up with the minimum number of transfers.

---

## Overview

Group trips break down when itineraries live in one chat, spreadsheets go stale, and people join mid-trip or leave early. **TripSplit** unifies route planning, shared expense tracking, live multi-viewer sync, and end-of-trip settlement in one shared workspace scoped to an unguessable trip link and 6-character join code.

---

## Features

- **Frictionless Trip Access**: Create a trip or join an existing one with a 6-character code (`find_trip_by_code` RPC), or launch a one-click pre-filled **Rajasthan Royal Road Trip** demo.
- **Collaborative Route Builder**: Add, edit, insert-before, and delete stops using trip-row-locked atomic RPCs (`save_route_stop`, `delete_route_stop`), and select travel modes (`car`, `bus`, `train`, `flight`, `bike`, `walk`) per leg.
- **Smart Expense Splitting**:
  - Integer-subunit (`paise` / `cents`) decimal parsing (`toPaise`) with zero floating-point drift.
  - **Equal Split** (remainder paise distributed deterministically) and **Exact Amounts** allocation (save blocked until remaining unallocated amount equals `0.00`).
  - **Upfront / Fixed Cost** tagging and category/member filtering.
  - Atomic saves (`save_trip_expense` RPC) validating participant shares sum to the exact total.
- **Live Realtime Sync**: Private data-free Supabase broadcast doorbells (`trip-route:<tripId>`, `trip-expenses:<tripId>`) with debounced React Query invalidation and a 5-second polling fallback.
- **Balances & Settlement Analytics**:
  - Live per-member **Paid**, **Consumed**, and **Net Balance** cards.
  - **Settlement & Analytics** tab with 4 KPI cards (Total Trip Cost, Avg Spend/Person, Total Expenses, Simplified Transfers), **Recharts** Category Breakdown Donut Chart, Day-by-Day Spending Bar Chart, Paid vs. Consumed comparison table, and minimized `"X pays Y"` payment cards.
  - One-click **Copy for WhatsApp** summary and **Download CSV** (`tripsplit-report.csv`).
- **Trip Closing Safeguards**: Admin can toggle trip status (`Close Trip & Generate Settlement` / `Reopen Trip`). When `status === 'closed'`, a **Trip Closed** banner is shown and adding, editing, or deleting expenses is blocked in both the UI and Supabase API layer.

---

## Tech Stack

- **Framework**: [TanStack Start](https://tanstack.com/start) + [TanStack Router](https://tanstack.com/router) + [TanStack Query](https://tanstack.com/query)
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix primitives), Lucide icons
- **Charts**: Recharts
- **Maps & Geocoding**: Leaflet + OpenStreetMap tiles + built-in Indian city coordinates + Nominatim fallback
- **Backend / Realtime**: Supabase (PostgreSQL, Row-Level Security scoped via `x-trip-id`, atomic RPCs, private Broadcast channels)
- **AI Integration**: `@lovable.dev/ai-gateway` via TanStack Start server function (`src/lib/stop-guide.server.ts`)
- **Testing**: Vitest + Testing Library (`jsdom`)

---

## Setup Steps

1. **Clone the repository**:
   ```sh
   git clone <repository-url>
   cd tripsplit_
   ```

2. **Install dependencies**:
   ```sh
   npm install
   ```

3. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your Supabase and AI Gateway values:
   ```sh
   cp .env.example .env
   ```

4. **Start the development server**:
   ```sh
   npm run dev
   ```

5. **Run tests & production build**:
   ```sh
   npm test
   npm run build
   ```

---

## Environment Variables

| Variable | Scope | Description |
| --- | --- | --- |
| `SUPABASE_PROJECT_ID` | Server | Supabase project reference ID |
| `SUPABASE_URL` | Server | Supabase API URL |
| `SUPABASE_PUBLISHABLE_KEY` | Server | Supabase publishable/anon API key |
| `VITE_SUPABASE_PROJECT_ID` | Client | Client-exposed Supabase project ID |
| `VITE_SUPABASE_URL` | Client | Client-exposed Supabase API URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Client | Client-exposed Supabase publishable/anon key |
| `LOVABLE_API_KEY` | Server only | API key for Lovable AI Gateway (powers the AI Stop Guide; never prefix with `VITE_`) |

---

## How Late-Joiner / Early-Exit Filtering Works

Every trip member has `joined_at` and optional `left_at` timestamps:

1. **Date Eligibility (`membersPresentAt` in `src/lib/settlementEngine.ts`)**: For any expense timestamp `at`, a member is eligible if and only if `joined_at <= at` and (`left_at === null` or `left_at >= at`).
2. **Pre-selection & Badges (`selectParticipants`, `exclusionBadge`)**: In the Add Expense modal, only date-eligible members are pre-selected. Members outside the expense's date window receive a badge such as `Joined Day 4` or `Left Day 3`.
3. **Date Changes & Overrides**: Changing the expense date resets manual participant overrides. Non-admin members cannot toggle excluded members; admins have a UI-only override toggle when an exception (such as a shared upfront booking) is needed. Marking an expense as `Upfront / Fixed Cost` tags it visually without bypassing date eligibility.

---

## How Minimized Debt Settlement Works

All monetary arithmetic runs in exact integer subunits (`paise` / `cents`, `100` subunits = `1.00` unit) in `src/lib/settlementEngine.ts`:

1. **Net Balances (`computeBalances`)**: For each member, `net = totalPaid - totalConsumed`. Because every expense's splits are validated to sum strictly to `amount_paise`, the sum of all `net` balances across members is always `0`.
2. **Greedy Largest-Debtor to Largest-Creditor Matching (`settle`)**:
   - Positive balances are placed in a creditors list; negative balances (by magnitude) in a debtors list.
   - Each step sorts both lists descending (deterministic tie-breaking by `id`) and matches the largest debtor with the largest creditor for `min(creditor.net, debtor.net)`.
   - Circular debts (e.g., `A -> B -> C -> A`) cancel out automatically, clearing all balances in at most `N - 1` transfers.
3. **Deterministic Category Percentages (`tripAnalytics`)**: Category percentages are computed using largest-remainder allocation (`basisPoints` summing to `10000` and `percentage` summing to `100.0%`).

---

## Extra Features Implemented

- **Interactive Route Map (`src/components/trip/RouteMap.tsx`, `src/lib/geocode.ts`)**: Plots ordered trip stops on an OpenStreetMap Leaflet map with numbered markers and dashed connecting polylines, backed by built-in coordinates for major Indian cities, `localStorage` caching, rate-limited Nominatim geocoding fallback, and a graceful unavailable state.
- **AI Stop Guide (`src/components/trip/StopGuide.tsx`, `src/lib/stop-guide.server.ts`)**: Each stop card includes an **AI Stop Guide** button that invokes a server function to return estimated travel time for the leg, top 3 places to visit, and 3 local food specialties, with graceful error/offline/rate-limit handling and retry support.
- **End-of-Trip Exports (`src/lib/trip-report.ts`)**: Instant WhatsApp-formatted settlement summary copy and full CSV report export (`tripsplit-report.csv`) covering KPIs, categories, daily totals, member balances, settlement transfers, and the full expense ledger.
