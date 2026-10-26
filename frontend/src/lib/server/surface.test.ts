import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminSurface, forgetSurfaces, SurfaceError } from './surface';
import { ADMIN_SERVICE, answer, asFetch, rootManifest, serving } from './testApi';

const ORIGIN = 'http://localhost:5180';

const ROOT = rootManifest(ORIGIN);

afterEach(() => {
	forgetSurfaces();
});

const root = () => serving({ [`${ORIGIN}/.well-known/best/admin`]: () => answer(200, ROOT) });

const withManifest = (manifest: unknown) => serving({ [`${ORIGIN}/.well-known/best/admin`]: () => answer(200, manifest) });

describe('adminSurface', () => {
	it('reads the root manifest alone and names the admin door queries, commands and stream', async () => {
		const fetchFn = root();
		const surface = await adminSurface(asFetch(fetchFn), ORIGIN);
		const base = `${ORIGIN}/api/best/tenants/platform-001`;
		expect(surface.query('get-fleet')).toBe(`${base}/queries/get-fleet`);
		expect(surface.query('get-fleet-node', { node: 'node a/1', after: undefined })).toBe(`${base}/queries/get-fleet-node?node=node+a%2F1`);
		expect(surface.commands).toBe(`${base}/commands`);
		expect(surface.events).toBe(`${base}/events/stream`);
		expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([`${ORIGIN}/.well-known/best/admin`]);
	});

	it('reads the manifest once', async () => {
		const fetchFn = root();
		await adminSurface(asFetch(fetchFn), ORIGIN);
		await adminSurface(asFetch(fetchFn), ORIGIN);
		expect(fetchFn).toHaveBeenCalledTimes(1);
	});

	it('does not keep a failed read', async () => {
		let up = false;
		const fetchFn = serving({ [`${ORIGIN}/.well-known/best/admin`]: () => (up ? answer(200, ROOT) : answer(500, {})) });
		await expect(adminSurface(asFetch(fetchFn), ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
		up = true;
		expect((await adminSurface(asFetch(fetchFn), ORIGIN)).commands).toBe(`${ORIGIN}/api/best/tenants/platform-001/commands`);
	});

	it('reports a missing service, capability or endpoint as the API not answering', async () => {
		const without = (name: string) => ({ best: { ...ROOT.best, capabilities: ROOT.best.capabilities.filter((c) => c.name !== name) } });
		const noStream = {
			best: { ...ROOT.best, capabilities: ROOT.best.capabilities.map((c) => (c.name === 'io.best.agents.events' ? { ...c, endpoints: [{ method: 'GET', path: '/events' }] } : c)) }
		};
		const noService = { best: { ...ROOT.best, services: { 'io.windlet.platform': ROOT.best.services['io.windlet.platform'] } } };
		for (const manifest of [without('io.best.agents.commands'), without('io.best.agents.queries'), noStream, noService, { best: {} }, [], 'html']) {
			forgetSurfaces();
			await expect(adminSurface(asFetch(withManifest(manifest)), ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
		}
	});

	it('does not take a capability another service holds for the admin door', async () => {
		const other = { best: { ...ROOT.best, capabilities: ROOT.best.capabilities.map((c) => ({ ...c, service: 'io.windlet.platform' })) } };
		await expect(adminSurface(asFetch(withManifest(other)), ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
	});

	it('refuses a door off the API origin, so nothing is sent elsewhere', async () => {
		const elsewhere = { best: { ...ROOT.best, services: { ...ROOT.best.services, [ADMIN_SERVICE]: { http: { endpoint: 'https://elsewhere.example/api/best/tenants/platform-001' } } } } };
		await expect(adminSurface(asFetch(withManifest(elsewhere)), ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
	});

	it('reports a timeout or a dropped connection as the API not answering', async () => {
		const down = vi.fn(async () => {
			throw new Error('socket hang up');
		});
		await expect(adminSurface(down as unknown as typeof fetch, ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
	});
});
