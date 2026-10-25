import { afterEach, describe, expect, it, vi } from 'vitest';
import { fleetSurface, forgetSurfaces, SurfaceError } from './surface';
import { answer, asFetch, rootManifest, serving, tenantManifest } from './testApi';

const ORIGIN = 'http://localhost:5180';
const FLEET = 'fleet-001';

const ROOT = rootManifest(ORIGIN);
const FLEET_MANIFEST = tenantManifest(ORIGIN, FLEET);

afterEach(() => {
	forgetSurfaces();
});

const both = () =>
	serving({
		[`${ORIGIN}/.well-known/best`]: () => answer(200, ROOT),
		[`${ORIGIN}/.well-known/best/${FLEET}`]: () => answer(200, FLEET_MANIFEST)
	});

describe('fleetSurface', () => {
	it("reads the fleet tenant's manifest where the root manifest says and names its queries, commands and stream", async () => {
		const surface = await fleetSurface(asFetch(both()), ORIGIN, FLEET);
		const base = `${ORIGIN}/api/best/tenants/${FLEET}`;
		expect(surface.query('get-fleet')).toBe(`${base}/queries/get-fleet`);
		expect(surface.query('get-fleet-node', { node: 'node a/1', after: undefined })).toBe(`${base}/queries/get-fleet-node?node=node+a%2F1`);
		expect(surface.commands).toBe(`${base}/commands`);
		expect(surface.events).toBe(`${base}/events/stream`);
	});

	it('reads each manifest once, and each tenant once', async () => {
		const fetchFn = both();
		await fleetSurface(asFetch(fetchFn), ORIGIN, FLEET);
		await fleetSurface(asFetch(fetchFn), ORIGIN, FLEET);
		expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([`${ORIGIN}/.well-known/best`, `${ORIGIN}/.well-known/best/${FLEET}`]);
	});

	it("does not keep a failed read of the tenant's manifest", async () => {
		let up = false;
		const fetchFn = serving({
			[`${ORIGIN}/.well-known/best`]: () => answer(200, ROOT),
			[`${ORIGIN}/.well-known/best/${FLEET}`]: () => (up ? answer(200, FLEET_MANIFEST) : answer(500, {}))
		});
		await expect(fleetSurface(asFetch(fetchFn), ORIGIN, FLEET)).rejects.toBeInstanceOf(SurfaceError);
		up = true;
		expect((await fleetSurface(asFetch(fetchFn), ORIGIN, FLEET)).commands).toBe(`${ORIGIN}/api/best/tenants/${FLEET}/commands`);
	});

	it('reports a missing capability or endpoint as the API not answering', async () => {
		const without = (name: string) => ({ best: { ...FLEET_MANIFEST.best, capabilities: FLEET_MANIFEST.best.capabilities.filter((c) => c.name !== name) } });
		const noStream = {
			best: {
				...FLEET_MANIFEST.best,
				capabilities: FLEET_MANIFEST.best.capabilities.map((c) => (c.name === 'io.best.agents.events' ? { ...c, endpoints: [{ method: 'GET', path: '/events' }] } : c))
			}
		};
		const noTenants = { best: { ...ROOT.best, tenants: undefined } };
		for (const [root, tenant] of [
			[ROOT, without('io.best.agents.commands')],
			[ROOT, without('io.best.agents.queries')],
			[ROOT, noStream],
			[noTenants, FLEET_MANIFEST],
			[{ best: {} }, FLEET_MANIFEST],
			[[], FLEET_MANIFEST]
		]) {
			forgetSurfaces();
			const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => answer(200, root), [`${ORIGIN}/.well-known/best/${FLEET}`]: () => answer(200, tenant) });
			await expect(fleetSurface(asFetch(fetchFn), ORIGIN, FLEET)).rejects.toBeInstanceOf(SurfaceError);
		}
	});

	it('refuses a manifest naming a service off the API origin, so nothing is sent elsewhere', async () => {
		const elsewhere = { best: { ...FLEET_MANIFEST.best, services: { 'io.windlet.platform': { http: { endpoint: 'https://elsewhere.example/api/best/tenants/fleet-001' } } } } };
		const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => answer(200, ROOT), [`${ORIGIN}/.well-known/best/${FLEET}`]: () => answer(200, elsewhere) });
		await expect(fleetSurface(asFetch(fetchFn), ORIGIN, FLEET)).rejects.toBeInstanceOf(SurfaceError);
	});

	it('reports a timeout or a dropped connection as the API not answering', async () => {
		const down = vi.fn(async () => {
			throw new Error('socket hang up');
		});
		await expect(fleetSurface(down as unknown as typeof fetch, ORIGIN, FLEET)).rejects.toBeInstanceOf(SurfaceError);
	});
});
