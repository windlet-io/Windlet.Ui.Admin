# Windlet.Ui.Admin

Windlet.Ui.Admin is the platform owner's app for the Windlet fleet, served on `admin.windlet.io`: every node on the platform, fleet or hosted, with its state, devices, readings and the orders it runs (facts and each node's readings arrive live on the API's event stream, the readings as telemetry with no id; the queries give the state a page starts from). It is a client of the Windlet API like any agent: it reads the API's BEST surface through its own server under the admin's Hanko session, and shows a control only for a command the API's catalogue serves. The API's admin lane is the platform tenant's route: the admin manifest `/.well-known/best/admin` names the service `io.windlet.admin` whose http endpoint is `{origin}/api/best/tenants/platform-001`, with the capabilities `io.best.agents.queries` (`GET /queries/{schema}`), `io.best.agents.commands` (`POST /commands`) and `io.best.agents.events` (`GET /events/stream`, the Synchroniser's admin feed). It lets in a session of the administrators' Hanko project (the API's `AdminJwtSettings`: DotQuant's admin project in production, every person of which is an administrator; DotQuanto Local on the local testbed, where every person is), and an administrator's agent's admin key; no account's credential opens it. The queries and commands it serves are those whose schema's `x-scope` is `admin`. The app does not serve any of this itself and no header asks for it. An admin approves an agent that asked for an admin key on `/activate`, the page the API's `Onboarding:AdminVerificationUri` names (`https://admin.windlet.io/activate`), with the code the agent showed them. **Until the API serving the admin feed is deployed, the app runs on its fixtures (`MOCK_MODE=true`).** The plan is [amarcode-studios/Windlet.Ui#29](https://git.dotquant.io/amarcode-studios/Windlet.Ui/issues/29); how it is built and shipped is the workspace's lifecycle, [`Windlet.Api/SDLC.md`](https://git.dotquant.io/amarcode-studios/Windlet.Api/src/branch/main/SDLC.md), with this repository's own rules in [`.github/instructions/general.instructions.md`](.github/instructions/general.instructions.md).

## Run locally

The app is SvelteKit in `frontend/`, on Node 24 or newer. Its dev server is on port 5184, in Windlet's block of local ports (5180-5189).

With fixtures, no API and no Hanko (`MOCK_MODE=true` signs you in as a fixed mock admin):

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
```

Open http://localhost:5184/; the activate page's fixture request is http://localhost:5184/activate?code=XKCD-7946, the profile with its agent key and Revoke is http://localhost:5184/profile (Profile in the avatar menu), the platform's settings, the registry quota first, are http://localhost:5184/settings (one account's own quota on its One account tab, against the real API only), what the services logged is http://localhost:5184/logs, and who wrote to Windlet and the answer box are http://localhost:5184/support.

Against the Windlet API, set `MOCK_MODE=false`, `WINDLET_API_URL` to the API's origin with no path (`http://localhost:5180` for a local `dotnet run`), and `HANKO_API_URL` and `VITE_HANKO_API_URL` to the Hanko project's API URL; locally DotQuanto Local, which the testbed's API takes for its administrators too, so whoever signs in there is one. DotQuanto Local allows `http://localhost:5173`, so open the app there (`ssh -N -L 5173:localhost:5184 <host>` from another machine).

## The gate

```bash
scripts/gate.sh all
```

runs, inside `frontend/`, install, `svelte-check --fail-on-warnings`, `vitest run`, `vite build` and the Docker image build, and ends in `GATE GREEN` or `GATE RED`. `check`, `test`, `build` and `image` run one step each. Every change goes to `main` through it and through the review gate, `/best-review`, before a push.

## Deploy

On a push to `main`, git.dotquant.io runs `.github/workflows/cicd.yaml`'s gate. `C:/code/deploy-local/deploy-local.py` runs the workflow here: the gate, then `git.dotquant.io/amarcode-studios/windlet-ui-admin:<sha>` built with the admin Hanko project's URL, then the DotQuant.Iac pull request that moves the admin app's `deployment.yaml` to it; `Windlet.Api/testbed/deploy-prod.sh ui-admin` runs it when that pull request is not there yet, then merges it. The container serves on port 3000 with the server environment above.
