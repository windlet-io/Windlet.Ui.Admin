# Windlet.Ui.Admin frontend

SvelteKit 3, Vite 8, Svelte 5 runes, TypeScript 6, adapter-node 6; Node 24 and npm 11. Kit's configuration lives in
`vite.config.ts` (the `sveltekit({ … })` options); there is no `svelte.config.js`.

```bash
npm ci
cp .env.example .env
npm run dev          # http://localhost:5184
npm run check        # svelte-check
npm test             # vitest
npm run build        # adapter-node output in build/
```

With `MOCK_MODE=true` the server skips Hanko, signs you in as the fixed mock admin and serves the fixtures, which are
the app's statement of what the Windlet API must serve to an admin. The mock reads follow the scripted stream: a
read at a moment is the fixtures with the facts told so far folded on, so a page that reads again after a fact sees
what the stream said. Against the API, set `MOCK_MODE=false` and
`WINDLET_API_URL` to its origin, with no path. The server reads the API's admin manifest `/.well-known/best/admin` once, and runs the queries, the commands and the event stream at the
endpoints its `io.windlet.admin` service names (`{origin}/api/best/tenants/platform-001`, the admin lane), each with the admin's Hanko session as a
bearer; the API takes the caller from that credential.

On Windows, `scripts/gate.sh all` runs on the host from Git Bash, on the working tree, with the dev server on 5184
stopped first: its `npm ci` fails with EPERM while a server holds `node_modules`.

`vitest.client.ts` imports only types from vitest. On Windows, Vitest's loader of an environment file turns the `?v=`
query Vite puts on a package that file imports into `%3Fv=`, and the worker fails to start with `Cannot find module
vitest/dist/runtime.js?v=…`.

`/menu` edits the menu's offers and filters with `set-offers` (spec#257), each list sent whole: an offer's memory, host
memory and disk in GiB and its price per hour, a filter's floors with the offers it accepts and their price range
worked out on the page by the API's rule, and the device names no offer names, each added to an offer from there. A
node's page says what each card sells as, or "sells as nothing" with a link to `/menu?add=<device name>`. In mock mode
set-offers sets the fixtures for the server's life.

The repo's contract is [`../.github/instructions/general.instructions.md`](../.github/instructions/general.instructions.md).
