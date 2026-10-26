import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOCK_NODE_IDS } from '#lib/mockFixtures.js';
import { readFleet, readFleetNode } from './reads';
import { forgetSurfaces } from './surface';
import { answer, asFetch, servingApi } from './testApi';

const env = vi.hoisted(() => ({ MOCK_MODE: '', WINDLET_API_URL: '' }));

vi.mock('$app/env/private', () => ({
	get MOCK_MODE() {
		return env.MOCK_MODE;
	},
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	HANKO_API_URL: ''
}));

const API = 'https://api.windlet.example';
const QUERIES = `${API}/api/best/tenants/platform-001/queries`;

function eventFor(params: Record<string, string>, fetchFn: typeof fetch = vi.fn()): RequestEvent {
	return {
		params,
		locals: { isAuthenticated: true, subject: 'hanko-1', userEmail: '' },
		url: new URL('https://admin.windlet.example/fleet'),
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request('https://admin.windlet.example/fleet')
	} as unknown as RequestEvent;
}

afterEach(() => {
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('readFleet', () => {
	it('serves every node of the fixtures in MOCK_MODE', async () => {
		env.MOCK_MODE = 'true';
		const body = (await (await readFleet(eventFor({}))).json()) as { nodes: { node_id: string }[] };
		expect(body.nodes.map((n) => n.node_id)).toContain(MOCK_NODE_IDS.mig);
		expect(body.nodes.length).toBeGreaterThan(2);
	});

	it("runs get-fleet on the admin door", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [`${QUERIES}/get-fleet`]: () => answer(200, { nodes: [] }) });
		const res = await readFleet(eventFor({}, asFetch(fetchFn)));
		expect(await res.json()).toEqual({ nodes: [] });
	});
});

describe('readFleetNode', () => {
	it("serves a node's page from the fixtures in MOCK_MODE, and 404 for a node it does not hold", async () => {
		env.MOCK_MODE = 'true';
		const page = (await (await readFleetNode(eventFor({ node: MOCK_NODE_IDS.mig }))).json()) as { node: { node_id: string }; jobs: unknown[]; key: unknown };
		expect(page.node.node_id).toBe(MOCK_NODE_IDS.mig);
		expect(page.jobs.length).toBeGreaterThan(0);
		expect(typeof (page as { jobs_truncated?: unknown }).jobs_truncated).toBe('boolean');
		expect((await readFleetNode(eventFor({ node: 'nothing-here' }))).status).toBe(404);
	});

	it('refuses a malformed node id before any call', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = vi.fn();
		expect((await readFleetNode(eventFor({ node: '../etc' }, fetchFn))).status).toBe(404);
		expect((await readFleetNode(eventFor({ node: 'a b' }, fetchFn))).status).toBe(404);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('passes the node id to get-fleet-node as its node parameter', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [`${QUERIES}/get-fleet-node?node=${MOCK_NODE_IDS.mig}`]: () => answer(200, { served: true }) });
		const res = await readFleetNode(eventFor({ node: MOCK_NODE_IDS.mig }, asFetch(fetchFn)));
		expect(await res.json()).toEqual({ served: true });
	});
});
