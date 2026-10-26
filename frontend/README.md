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

On Windows, `scripts/gate.sh all` cannot load the `.svelte.test.ts` files (vite's module runner), so the gate's
check, test and build run in a `node:24` container from what is committed, and the image step on the host, all from
the repository's root (in a scratch worktree, its root):

```bash
rm -rf /tmp/ui-gate && mkdir -p /tmp/ui-gate && git archive HEAD | tar -x -C /tmp/ui-gate
MSYS_NO_PATHCONV=1 docker run --rm -v "$(cygpath -w /tmp/ui-gate):/w" -w /w node:24 bash -c 'for s in check test build; do bash scripts/gate.sh $s || exit 1; done'
(cd /tmp/ui-gate && bash scripts/gate.sh image)
```

The repo's contract is [`../.github/instructions/general.instructions.md`](../.github/instructions/general.instructions.md).
