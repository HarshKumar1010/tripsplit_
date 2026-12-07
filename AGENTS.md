<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- No user accounts: trips are opened by link/join code; RLS scopes every row to the trip id the caller presents. Why: frictionless access was a product requirement.
- All financial parsing, splits, eligibility, balances and greedy settlement are pure functions in `src/lib/settlementEngine.ts`; `money.ts` only formats currency and re-exports compatibility APIs. Why: deterministic integer-subunit calculations must have one tested source.
- Data access runs from the browser via per-trip clients in `src/lib/trip-api.ts` sending `x-trip-id`; RLS matches `current_trip_id()`, and joins resolve codes via RPC. Why: trip links remain the access capability without accounts.
- Route inserts/deletes use trip-row-locked, RLS-scoped RPCs with an anchor stop ID, never client-side index shifts. Why: concurrent edits must preserve a consistent sequence.
- Route updates use data-free private broadcast doorbells authorized by the unguessable trip-ID topic, subscribed once per mounted route with cleanup and debounced invalidation; 5s polling remains for fallback and other tabs. Why: websocket authorization cannot carry the HTTP trip header.
- Shared route ordering and mode values live in `src/lib/route-stops.ts`; realtime subscription lifecycle lives in `src/hooks/use-route-realtime.ts`. Why: isolate sequence rules and channel cleanup from presentation.
- "Current member" is a per-trip localStorage preference only, not a security boundary.
- Expense creation uses an RLS-scoped atomic RPC that validates participant shares sum to the total, including zero shares. Why: readers must never see partially saved expenses.
- Expense/member updates use private data-free trip-capability doorbells subscribed once at the trip workspace with debounced invalidation and reconnect refresh. Why: expenses, balances and settlement share a coherent cache without leaking financial row payloads.
- Date changes reset participant overrides; fixed-cost tagging does not bypass date eligibility, and admin participant overrides are UI-only. Why: no-account trip links cannot securely identify an admin.
