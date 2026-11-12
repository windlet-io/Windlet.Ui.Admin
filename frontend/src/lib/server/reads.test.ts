import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOCK_NODE_IDS } from '#lib/mockFixtures.js';
import type { LogsAnswer } from '#lib/apiTypes.js';
import { readFleet, readFleetNode, readLogs, readSiteAnalytics } from './reads';
import { forgetSurfaces } from './surface';
import { answer, asFetch, servingApi, sessionToken } from './testApi';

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

describe('readLogs', () => {
	const SUMMARY = { from: 'a', to: 'b', lines: 0, errors: 0, services: [], levels: [], bucket: '1m', timeline: [] };

	function logsEvent(search: string, fetchFn: typeof fetch = vi.fn(), token = 'jwt-1', isAuthenticated = true): RequestEvent {
		return {
			params: {},
			locals: { isAuthenticated, subject: 'hanko-1', userEmail: '' },
			url: new URL(`https://admin.windlet.example/logs${search}`),
			fetch: fetchFn,
			cookies: { get: () => token },
			request: new Request(`https://admin.windlet.example/logs${search}`)
		} as unknown as RequestEvent;
	}

	async function mockAnswer(search: string): Promise<LogsAnswer> {
		env.MOCK_MODE = 'true';
		return (await (await readLogs(logsEvent(search))).json()) as LogsAnswer;
	}

	it('asks anonymous visitors to sign in, in MOCK_MODE too', async () => {
		expect((await readLogs(logsEvent('', vi.fn(), 'jwt-1', false))).status).toBe(401);
		env.MOCK_MODE = 'true';
		expect((await readLogs(logsEvent('', vi.fn(), 'jwt-1', false))).status).toBe(401);
	});

	it('runs both queries with the filters, the summary without limit or after, the lines with limit', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, {
			[`${QUERIES}/list-log-lines?service=api&level=Error&limit=50`]: () => answer(200, { from: 'a', to: 'b', lines: [{ message: 'one' }], after: '1_2' }),
			[`${QUERIES}/get-log-summary?service=api&level=Error`]: () => answer(200, SUMMARY)
		});
		const res = await readLogs(logsEvent('?service=api&level=Error&unknown=x', asFetch(fetchFn)));
		expect(await res.json()).toEqual({ summary: SUMMARY, lines: [{ message: 'one' }], after: '1_2' });
	});

	it('asks for 100 lines when the page shows 100, and 50 for any smaller page or a limit it does not offer', async () => {
		env.WINDLET_API_URL = API;
		const hundred = servingApi(API, { [`${QUERIES}/list-log-lines?limit=100&after=1_2`]: () => answer(200, { lines: [], after: null }) });
		expect((await readLogs(logsEvent('?after=1_2&limit=100', asFetch(hundred)))).status).toBe(200);
		const odd = servingApi(API, { [`${QUERIES}/list-log-lines?limit=50&after=1_2`]: () => answer(200, { lines: [], after: null }) });
		expect((await readLogs(logsEvent('?after=1_2&limit=5000', asFetch(odd)))).status).toBe(200);
		const ten = servingApi(API, { [`${QUERIES}/list-log-lines?limit=50&after=1_2`]: () => answer(200, { lines: [], after: null }) });
		expect((await readLogs(logsEvent('?after=1_2&limit=10', asFetch(ten)))).status).toBe(200);
	});

	it('reads only the next page of lines when given after, passing it as the cursor', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [`${QUERIES}/list-log-lines?limit=50&after=1_2`]: () => answer(200, { lines: [], after: null }) });
		const res = await readLogs(logsEvent('?after=1_2', asFetch(fetchFn)));
		expect(await res.json()).toEqual({ summary: null, lines: [], after: null });
		expect(fetchFn.mock.calls.some(([url]) => url.includes('get-log-summary'))).toBe(false);
	});

	it('strips control characters from the text and drops a text left empty', async () => {
		env.WINDLET_API_URL = API;
		const lines = { [`${QUERIES}/list-log-lines?text=placed&limit=50`]: () => answer(200, { lines: [], after: null }), [`${QUERIES}/get-log-summary?text=placed`]: () => answer(200, SUMMARY) };
		expect((await readLogs(logsEvent('?text=%00placed%07', asFetch(servingApi(API, lines))))).status).toBe(200);
		const bare = { [`${QUERIES}/list-log-lines?limit=50`]: () => answer(200, { lines: [], after: null }), [`${QUERIES}/get-log-summary`]: () => answer(200, SUMMARY) };
		expect((await readLogs(logsEvent('?text=%00', asFetch(servingApi(API, bare))))).status).toBe(200);
	});

	it('asks for an order on the lines alone: the summary takes none', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, {
			[`${QUERIES}/list-log-lines?limit=50&sort=service&order=asc`]: () => answer(200, { lines: [], after: null }),
			[`${QUERIES}/get-log-summary`]: () => answer(200, SUMMARY)
		});
		expect((await readLogs(logsEvent('?sort=service&order=asc', asFetch(fetchFn)))).status).toBe(200);
	});

	it('answers 404 when the host serves no such queries, for the page to say it has no log store', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect((await readLogs(logsEvent('', asFetch(servingApi(API))))).status).toBe(404);
	});

	it("carries a refused parameter's message to the page", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const refused = () => answer(400, { error: { code: 'INVALID_PARAMETER', message: 'from must be before to.' } });
		const fetchFn = servingApi(API, { [`${QUERIES}/list-log-lines?from=b&to=a&limit=50`]: refused, [`${QUERIES}/get-log-summary?from=b&to=a`]: refused });
		const res = await readLogs(logsEvent('?from=b&to=a', asFetch(fetchFn)));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'from must be before to.' });
	});

	it('tells a signed-in person who is not an admin so', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const forbidden = () => answer(401, {});
		const fetchFn = servingApi(API, { [`${QUERIES}/list-log-lines?limit=50`]: forbidden, [`${QUERIES}/get-log-summary`]: forbidden });
		expect((await readLogs(logsEvent('', asFetch(fetchFn), sessionToken(Date.now() / 1000 + 600)))).status).toBe(403);
	});

	describe('in MOCK_MODE', () => {
		it('pages the lines newest first by after, with the summary on the first page only', async () => {
			const first = await mockAnswer('');
			expect(first.lines).toHaveLength(50);
			expect(first.summary?.lines).toBeGreaterThan(50);
			expect(first.after).toMatch(/^[0-9]{1,18}_[0-9]{1,18}$/);
			const times = first.lines.map((l) => Date.parse(l.at));
			expect(times).toEqual([...times].sort((a, b) => b - a));
			const next = await mockAnswer(`?after=${first.after}`);
			expect(next.summary).toBeNull();
			expect(next.lines.length).toBeGreaterThan(0);
			expect(Date.parse(next.lines[0]?.at ?? '')).toBeLessThan(times[times.length - 1] ?? 0);
		});

		it('leaves a service out of the lines and still lists it among the services', async () => {
			const body = await mockAnswer('?excludeService=telemetry');
			expect(body.lines.some((l) => l.service === 'telemetry')).toBe(false);
			expect(body.summary?.services.map((s) => s.name)).toContain('telemetry');
		});

		it('narrows by service, level, text and correlation id, and splits the timeline as the query does', async () => {
			expect((await mockAnswer('?service=market')).lines.every((l) => l.service === 'market')).toBe(true);
			const errors = await mockAnswer('?level=Error');
			expect(errors.lines.every((l) => l.level === 'Error')).toBe(true);
			expect(errors.summary?.errors).toBe(errors.summary?.lines);
			expect((await mockAnswer('?text=projection%20caught')).lines.every((l) => l.service === 'synchroniser')).toBe(true);
			expect((await mockAnswer('?correlationId=a1b2c3d4-order')).lines.every((l) => l.correlationId === 'a1b2c3d4-order')).toBe(true);
			const now = Date.now();
			const hour = await mockAnswer(`?from=${new Date(now - 3_600_000).toISOString()}&to=${new Date(now).toISOString()}`);
			expect(hour.summary?.bucket).toBe('1m');
			expect((await mockAnswer('')).summary?.bucket).toBe('30m');
			const services = (await mockAnswer('?sort=service&order=asc')).lines.map((l) => l.service);
			expect(services).toEqual([...services].sort((a, b) => a.localeCompare(b)));
			const backwards = (await mockAnswer('?sort=service&order=desc')).lines.map((l) => l.service);
			expect(backwards).toEqual([...backwards].sort((a, b) => b.localeCompare(a)));
			const newest = (await mockAnswer('')).lines[0]?.message;
			expect((await mockAnswer('?sort=at&order=asc')).lines[0]?.message).not.toBe(newest);
			expect((await mockAnswer('?sort=toString')).lines[0]?.message).toBe(newest);
		});

		it("holds a placeholder for every line's text, no job's arguments and no email", async () => {
			const body = await mockAnswer('');
			const text = JSON.stringify(body);
			expect(text).not.toMatch(/@|"args"|"email"/i);
			expect(body.lines.every((l) => l.message.startsWith('Placeholder line:'))).toBe(true);
		});
	});
});

describe('readSiteAnalytics', () => {
	const visitorsEvent = (search: string, fetchFn: typeof fetch = vi.fn()) =>
		({ ...eventFor({}, fetchFn), url: new URL(`https://admin.windlet.example/visitors${search}`) }) as RequestEvent;
	const figures = { days: 7, from: '2026-11-06', to: '2026-11-12', realtime_countries: [{ country: 'Italy', users: 1 }], countries: [{ country: 'Italy', users: 9 }], device_categories: [{ category: 'desktop', users: 9 }], sources: [{ channel: 'Direct', source: '(direct)', users: 9 }], realtime_users: 1, active_users: 9, daily: [], top_pages: [], top_events: [] };

	it('runs get-site-analytics for the window asked, and 30 days for any other', async () => {
		env.WINDLET_API_URL = API;
		const week = servingApi(API, { [`${QUERIES}/get-site-analytics?days=7`]: () => answer(200, figures) });
		expect(await (await readSiteAnalytics(visitorsEvent('?days=7', asFetch(week)))).json()).toEqual({ configured: true, ...figures });
		const month = servingApi(API, { [`${QUERIES}/get-site-analytics?days=30`]: () => answer(200, { ...figures, days: 30 }) });
		expect((await (await readSiteAnalytics(visitorsEvent('?days=14', asFetch(month)))).json()).days).toBe(30);
	});

	it('is not set up when the API has no such query, and an error when Google does not answer', async () => {
		env.WINDLET_API_URL = API;
		const off = servingApi(API, { [`${QUERIES}/get-site-analytics?days=30`]: () => answer(404, { code: 'NOT_FOUND', message: 'No such query.' }) });
		expect(await (await readSiteAnalytics(visitorsEvent('', asFetch(off)))).json()).toEqual({ configured: false });
		const down = servingApi(API, { [`${QUERIES}/get-site-analytics?days=30`]: () => answer(503, { code: 'ANALYTICS_UNAVAILABLE', message: 'Google Analytics did not answer.' }) });
		const res = await readSiteAnalytics(visitorsEvent('', asFetch(down)));
		expect(res.status).toBeGreaterThanOrEqual(500);
		expect(await res.json()).not.toHaveProperty('configured');
	});

	it('is not set up in MOCK_MODE', async () => {
		env.MOCK_MODE = 'true';
		expect(await (await readSiteAnalytics(visitorsEvent(''))).json()).toEqual({ configured: false });
	});
});
