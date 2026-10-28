SYSTEM """You are an expert SvelteKit developer working on the Windlet.Ui.Admin frontend. Read this file before touching code in this repo, and before answering any question about how it behaves. It is the repo's contract: when the code and this file disagree, one of them is a bug.

## Project identity

**Windlet** is a platform selling GPU workloads by the second, agent first. **Windlet.Ui.Admin** is the platform owner's app for its fleet, served on `admin.windlet.io`: every node on the platform, labelled fleet or hosted (with the host's account), with its state, devices, readings and the orders it runs.
- **Backend**: the Windlet API, at its admin lane. The API's admin lane is the platform tenant's route: the admin manifest `/.well-known/best/admin` names the service `io.windlet.admin` whose http endpoint is `{origin}/api/best/tenants/platform-001`, with the capabilities `io.best.agents.queries` (`GET /queries/{schema}`), `io.best.agents.commands` (`POST /commands`) and `io.best.agents.events` (`GET /events/stream`, the Synchroniser's admin feed). It lets in a session of the administrators' Hanko project (the API's `AdminJwtSettings`: DotQuant's admin project in production, every person of which is an administrator; DotQuanto Local on the local testbed, where every person is), and an administrator's agent's admin key; no account's credential opens it. The queries and commands it serves are those whose schema's `x-scope` is `admin`. The app does not serve any of this itself and no header asks for it. Until it serves the door the app runs in `MOCK_MODE` against fixtures, and **the fixtures are the app's statement of what the API must serve**. There is no REST host.
- **Origin**: scaffolded from Windlet.Ui's frontend (same stack, `scripts/gate.sh`, review gate, no pull requests for the maintainers) and it copies what it shares rather than sharing a package.
- **Brand**: `Windlet admin` (`BRAND` in `#lib/config.ts`). Look, tokens and components are Windlet.Ui's.

## Design rules every change is held to

How a change gets from a requirement to admin.windlet.io is the workspace's lifecycle,
[`Windlet.Api/SDLC.md`](https://github.com/Amarcode-Studios/Windlet.Api/blob/main/SDLC.md); these are the app's own
rules, and what its reviewer (`.claude/skills/best-reviewer`) reads with it.

- It is a client of the platform like any agent. It shows only what the API serves, and every action on it is a platform command an agent on the admin lane could send, sent as an agent would. A control is shown only for a command the API's catalogue serves.
- Every query, command and stream is sent with the admin's Hanko session as a bearer and nothing else that names a lane, from the server only: the browser's script never reads the session and never reaches the API.
- Three channels, kept apart: facts (nodes' state, orders) come from the admin event stream, current state and readings from queries; telemetry is never an event (spec#132). The stream never recovers what it did not carry, so every open of it re-reads the page's queries, and so does any fact that touches what a page shows (coalesced). The one timer: the fleet and node pages also re-read every 10 s while the tab is shown, and at once when it is shown again, a stopgap until the readings stream (spec#151) brings readings live; no other page polls.
- A job's arguments and a person's email are never shown, and never held in a fixture.
- The words are the protocol's: node, device, order, workload, size, account, key.
- No code comments. Svelte 5 runes throughout; TypeScript strict. Mobile first: every page is verified at 375 px and at desktop width, in light and dark.
- These instructions and the README state the current rule, not its history; the history is in git.

## Spaces and route tree

```
/                                   resolves the session: signed in, to /fleet; otherwise the sign-in prompt (noindex)
/session                            GET: { isAuthenticated, subject?, userEmail?, mockMode } from locals
/fleet                              the fleet: every node with its build under its name (the commit it was built from, as its short sha; `no build reported` when its readings said none), owner, state, last seen, devices (a MIG card as one card with its instances), busy and free, running orders (a placed order that has not started pulling is `queued` and shown as placed); a device is busy or free only as its node reports it, never from an order; an up node says "live · reported HH:MM:SS" (its own report time, never an age), a lost node "seen <ago>" and no busy/free or orders; devices and busy/free come from the reads; state and orders are live from the stream. Filtered on the page, never by the API: text (part of a node's name, its id or its host's account), owner (fleet or hosted), state and market status (takes new orders, takes none, or one status), kept in the address (`?q=&owner=&state=&market=`, an unknown value is no filter) so a reload or a shared link keeps them; the tiles count the nodes shown, and "Showing n of m nodes" with Clear filters says when any applies. Every column orders the table: its header (from 641px; a Sort select and a direction button under it) goes up, down, then back to the fleet's own order (lost first, the fleet's before the hosted, by name), a tie kept in that order, a lost node's busy/free and orders below any known count; the order is kept in the address beside the filters (`&sort=<column>&dir=desc`). GET (not a navigation): { nodes } from get-fleet
/fleet/[node]                       one node: its build (the short sha, the whole one on hover), devices with readings (a device by its short id, the whole one on hover; readings to one decimal) (captioned "reported HH:MM:SS" for an up node, "last reported <ago>" for a lost one), running and recent jobs, each a block rather than a table row: its phase, size and run time, its image whole (wrapping after each `/`), then its order, account, device (by the name the node reports it under, a MIG instance by its profile, with its short id beneath) and queued, started and ended times (a placed job that has not started pulling is `queued`, shown as placed), ids short with the whole one on hover, its key's label, created and last used; the breadcrumb and title show its name. GET: get-fleet-node, by the node's id
/fleet/events                       GET: the admin event stream (SSE), proxied
/activate                           an admin approves or denies the agent that asked for an admin key, by the code it showed (`?code=XXXX-XXXX`, the API's `Onboarding:AdminVerificationUri` with the code): who is asking, when the code expires, then approve (confirmed) or deny with an optional reason. Anonymous, it offers sign-in and returns here with the code. GET: get-admin-registration by `code`; POST: approve-admin-registration or deny-admin-registration (`CorrelationId`, `UserCode`, `Reason`; the API sets the administrator from the session)
/profile                            the signed-in admin's own page, reached from the avatar menu and not from the navigation: who they are (the session's email and Hanko subject) and the agent key they hold (its label and when it was made), with Revoke after a confirmation. Never another administrator's key or any email from the query. GET: get-administrators reduced on the server to `{ key: { label, created_at } | null }` from the `self` entry; POST: revoke-admin-key with empty `data` (the API takes the administrator from the credential). After a revoke the page re-reads every 2 s for up to 30 s (`revokeFollow.ts`) and says "Key revoked" only once the key is gone, else that the revoke was sent and is not showing yet, with Check again
/settings                           the platform's settings (spec#148), in the navigation: each one the API's catalogue lists, its value (bytes shown and typed in GiB), whether it is the default or who set it ("you" or "another administrator", never their id) and when, its default and bounds; a new value is checked against the bounds on the page, confirmed with the command's warning, and sent; Use default sets the default back. The page re-reads after a set the API took or could not confirm, and on the admin feed's `PlatformSettingSet`. GET: get-platform-settings reduced on the server to `set_by_you` in place of `set_by`; POST: set-platform-setting with `Name` and `Value` as text (the API sets the administrator from the session)
/logout                             Hanko logout, full reload to /
/healthz                            liveness, never touches Hanko or the API
/api/health                         { ok } for the connectivity probe: pings the API origin's /healthz (always ok in MOCK_MODE)
```

Everything is `noindex, nofollow` (header, meta and robots.txt). `navItems.ts` is the one list of the rail (desktop) and the bottom nav (phone). A deep page gets the breadcrumb and ContextNav's "< Back"; a node is addressed by its id (a node name is unique only in its account), validated by `^[A-Za-z0-9][A-Za-z0-9-]{0,63}$` before any call.

## Architecture patterns (copied from Windlet.Ui, keep them)

- **Colocated API**: `+page.svelte` and `+server.ts` live together; the page fetches its own path.
- **The catalogue**: `#lib/server/surface.ts` reads `{WINDLET_API_URL}/.well-known/best/admin` once per process and builds every URL from the `io.windlet.admin` service's `http.endpoint` plus its capability's endpoint path: the queries by name, the commands and the event stream. `/.well-known/best/admin` is the only path written in the code. A manifest lacking the service, the capability or the endpoint, or naming one off the API's origin, is the API not answering (502, with a server log line).
- **Thin proxies**: `+server.ts` runs queries through `proxyQueries()` / `proxyRead()` in `#lib/server/proxy.ts` and implements no business logic: anonymous is 401, mock fixture in `MOCK_MODE` (no discovery), query by name with its params. A 403 from the API is "not an admin".
- **Session**: the Hanko session is a cookie the page's script never reads. The server resolves it in `hooks.server.ts`; `withSession()` in `#lib/server/fetchTyped.ts` is the one place that sets `Authorization`.
- **User input is hostile**: free text is sanitised server-side and rendered escaped, never `{@html}`.
- **Environment**: client `import.meta.env.VITE_*` (build time, Docker `--build-arg`); server `$app/env/private`, each variable declared in `src/env.ts` with `defineEnvVars`, never `process.env` and never `$env/*`: `WINDLET_API_URL`, `HANKO_API_URL`, `MOCK_MODE`.
- **Aliases**: `#lib/*` only, a Node subpath import declared in `package.json` `imports`, imported with the module's extension.

## Mock mode

`MOCK_MODE=true` bypasses Hanko in `hooks.server.ts` with a fixed admin (`MOCK_USER`), serves `#lib/server/mockData.ts` (`mockWorld.ts`: the fixtures with the scripted stream's facts told so far folded on, from the server's start, so a read after a fact agrees with it; built from `#lib/mockFixtures.ts`: a fleet node with a MIG card and its instances, another fleet node, a hosted node with its host account, a node lost, running and ended jobs, all with made-up names, and one pending agent request under the code `XKCD-7946`, decided once; a node's devices change as the node would report them, busy once an order started on a device and free once it ended, never from a placement) from every server route, and tells `#lib/mockTimeline.ts` on the events route as SSE frames, a new connection only what is still to come and a resumed one what it missed; the header's `mockMode` shows a "Mock" chip. Fixtures never hold a real node name, a key, an account of a real person, an address, or a job's arguments or an email.

## Read-model contract (`src/lib/apiTypes.ts`)

`FleetNode` (`node_id`, `name`, `owner` fleet or hosted with its account, `state`, `driver`, `build`, `registered_at`, `observed_at`, `devices` as the node reported them, `orders` it runs), `FleetNodeDetail` (`node`, `jobs`, `jobs_truncated`: `jobs` is every live order plus the newest 200 orders, and the flag is true only when an ended order is left out, which the page says under the table; `key`) and the admin events (`#lib/adminEvents.ts`: the account stream's job facts and `NodeStateChanged` with `account` and `node_id` added, `NodeRegistered`, and `PlatformSettingSet` by the setting's name, which the fleet folds pass over), `PlatformSettings` (each setting's `name`, `label`, `description`, `unit`, `value`, `default`, `minimum`, `maximum`, `is_default`, `set_at` and whether the caller set it). The fold (`foldFleet`, `foldFleetNode`) lays only what arrived after the page's reading over it, by sequence, so a reconnect never replays what the reading holds. The rule for when a node is known: an up node is live (the stream tells it lost) and carries the clock time of its own last report (`observed_at`, `reported HH:MM:SS`), so nothing on the page ages against the clock for a healthy node; a lost node carries `seen <ago>` and `last reported <ago>`, and its busy/free and orders are shown as not known. Readings (devices, driver, last seen) are never in the stream: they come only from `get-fleet` and `get-fleet-node`, which a page reads again on a reconnect, on any fact that touches what it shows (`OwnResource.rereadOnFacts`, coalesced through `Reread`) and, until spec#151, every 10 s while shown (`OwnResource.rereadEvery`, `READINGS_EVERY_MS`). A node is shown as its name wherever one is read (`#lib/state/names.svelte.ts`), by its id in the route. The shapes are proposed on spec#129; the API builds them and the fixtures are amended with them.

## Project structure

- Stack: SvelteKit 3, Vite 8, Svelte 5, adapter-node 6, TypeScript 6, Node 24. Configuration is the `sveltekit({ … })` plugin's options in `vite.config.ts`; there is no `svelte.config.js`. The dev server is on 5184 (`strictPort`).
- `src/routes/`: `/`, `/fleet`, `/fleet/[node]`, `/fleet/events`, `/activate`, `/profile`, `/settings`, `/session`, `/logout`, `/healthz`, `/api/health`; `fleet/+layout.svelte` is the shell and session flow.
- `src/lib/components/`, `src/lib/state/` (rune modules: session, connectivity, theme, auth drawer, `live` (the admin stream and its fold), `clock` (the second's tick the page's durations read) and `names` (a node's name by its id)), `src/lib/server/` (`fetchTyped`, `surface`, `proxy`, `reads`, `activation`, `profile`, `settings`, `sendCloudEventCommand`, `sanitise`, `stream`, `mockData`, `mockWorld`, `mockStream`, `utils`), `src/lib/` (`apiTypes`, `activation`, `settingsView`, `cloudEvent`, `adminEvents`, `fleetView`, `recentIds`, `loader.svelte`, `reread`, `sse`, `mockFixtures`, `mockTimeline`, `navItems`, `format`, `ids`, `fetchOwn`, `config`).

## Layout

Header (logo and title, `PrimaryNav` rail from 768px, theme toggle, `UserMenu`), `ContextNav` on deep pages, `MobileBottomNav` under 768px. `AuthDrawer` hosts `HankoAuth`; sign-in ends in a full page load to `/fleet` (to the activate page with its code when that is where it started), never `goto`: the new cookie must reach `hooks.server.ts`. `ConnectivityBanner` and `SessionExpiredBanner` are the only top-of-page signals. `BetaBar` shows while `SHOW_BETA_BAR` is on. Base CSS is the phone; desktop is the `@media (min-width: …)` override. Tokens are `static/shared.css`: dark by default, light under `:root[data-theme="light"]`, the same names in both.

## Toasts and errors

`svelte-5-french-toast` is the only toast mechanism. `handlePromiseError(err, 'Context:')` logs and toasts.

## Deployment

`frontend/Dockerfile` builds with adapter-node (Node 24 alpine, `VITE_*` as build args, port 3000). `.github/workflows/cicd.yaml` runs `scripts/gate.sh all` on every push; on a push to `main` it builds and pushes `ghcr.io/amarcode-studios/windlet-ui-admin:<sha>` and, once the gate is green, opens the DotQuant.Iac pull request that moves `upcloud/windlet/ui-admin/base/deployment.yaml` to it.

## Workflow

- The lifecycle is the workspace's, `Windlet.Api/SDLC.md`: every change on `main`, `scripts/gate.sh all` green, the review before every push.
- Commit as each step lands: one plain sentence saying what changed and why, no type prefix.
- No code comments. No formatters or auto-fixers.
- Tests: vitest on pure functions (`src/lib/*.test.ts`, `src/lib/server/*.test.ts`), on Node's server build; a rune module's test is `*.svelte.test.ts`, run on Svelte's client build (`vitest.client.ts`).

Always follow these patterns when working on the Windlet.Ui.Admin frontend."""
