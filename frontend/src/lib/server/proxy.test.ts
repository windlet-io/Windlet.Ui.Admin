import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FetchError } from './fetchTyped';
import { apiErrorText, proxyRead, refusalOf } from './proxy';
import { forgetSurfaces } from './surface';
import { answer, asFetch, rootManifest, servingApi, sessionToken } from './testApi';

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

function eventFor(locals: Partial<App.Locals>, fetchFn: typeof fetch = vi.fn(), token = 'jwt-1'): RequestEvent {
	return {
		locals: { isAuthenticated: false, subject: '', userEmail: '', ...locals },
		url: new URL('https://admin.windlet.example/fleet'),
		fetch: fetchFn,
		cookies: { get: () => token },
		request: new Request('https://admin.windlet.example/fleet')
	} as unknown as RequestEvent;
}

afterEach(() => {
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('proxyRead', () => {
	const API = 'https://api.windlet.example';
	const QUERIES = `${API}/api/best/tenants/platform-001/queries`;
	const read = { query: 'get-fleet', mock: () => ({ nodes: ['mock'] }) };
	const admin = { isAuthenticated: true, subject: 'hanko-1' };

	it('answers 401 to an anonymous visitor, in MOCK_MODE too', async () => {
		expect((await proxyRead(eventFor({}), read)).status).toBe(401);
		env.MOCK_MODE = 'true';
		expect((await proxyRead(eventFor({}), read)).status).toBe(401);
	});

	it('serves the fixture in MOCK_MODE without touching the API, and 404 when it has none', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		const res = await proxyRead(eventFor(admin, fetchFn), read);
		expect(await res.json()).toEqual({ nodes: ['mock'] });
		expect(fetchFn).not.toHaveBeenCalled();
		expect((await proxyRead(eventFor(admin, fetchFn), { ...read, mock: () => null })).status).toBe(404);
	});

	it("runs the query by name on the admin door, with the session and the params", async () => {
		env.WINDLET_API_URL = `${API}/`;
		const fetchFn = servingApi(API, { [`${QUERIES}/get-fleet-node?node=node-a1`]: () => answer(200, { served: true }) });
		const res = await proxyRead(eventFor(admin, asFetch(fetchFn)), { ...read, query: 'get-fleet-node', params: { node: 'node-a1', after: undefined } });
		expect(await res.json()).toEqual({ served: true });
		const [url, init] = fetchFn.mock.calls.at(-1) as unknown as [string, RequestInit];
		expect(url).toBe(`${QUERIES}/get-fleet-node?node=node-a1`);
		const headers = new Headers(init.headers);
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(headers.get('Accept')).toBe('application/json');
	});

	it('is 503 with no API configured', async () => {
		expect((await proxyRead(eventFor(admin), read)).status).toBe(503);
	});

	it('is 502, with a log line, when the manifest lacks the queries', async () => {
		env.WINDLET_API_URL = API;
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const bare = rootManifest(API);
		bare.best.capabilities = bare.best.capabilities.filter((c) => c.name !== 'io.best.agents.queries');
		const fetchFn = servingApi(API, { [`${API}/.well-known/best/admin`]: () => answer(200, bare) });
		const res = await proxyRead(eventFor(admin, asFetch(fetchFn)), read);
		expect(res.status).toBe(502);
		expect(await res.json()).toEqual({ error: 'The Windlet API did not answer. Try again in a moment.' });
		expect(logged).toHaveBeenCalledWith(expect.stringContaining('io.best.agents.queries'));
	});

	it("passes the API's refusal through with its text, and 502 when it does not answer", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const refused = servingApi(API, { [`${QUERIES}/get-fleet`]: () => answer(400, { error: { code: 'INVALID_PARAMETER', message: 'limit is at most 500.' } }) });
		const res = await proxyRead(eventFor(admin, asFetch(refused)), read);
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'limit is at most 500.' });
		const down = servingApi(API, { [`${QUERIES}/get-fleet`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'boom' } }) });
		expect((await proxyRead(eventFor(admin, asFetch(down)), read)).status).toBe(502);
	});

	it('tells a signed-in person who is not an admin from a missing page', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const forbidden = servingApi(API, { [`${QUERIES}/get-fleet`]: () => answer(401, {}) });
		const res = await proxyRead(eventFor(admin, asFetch(forbidden), sessionToken(Date.now() / 1000 + 600)), read);
		expect(res.status).toBe(403);
		expect(await res.json()).toEqual({ error: "This sign-in is not an administrator's. Sign in with an administrator's account." });
	});
});

describe('refusalOf', () => {
	it("maps the API's 401 for a session still in date to not an administrator, for one that ended to a sign-in prompt, its 403 to not an administrator and 404 to not found", async () => {
		const live = sessionToken(Date.now() / 1000 + 600);
		const refused = refusalOf(new FetchError(401, 'HTTP 401'), live);
		expect(refused.status).toBe(403);
		expect(await refused.json()).toEqual({ error: "This sign-in is not an administrator's. Sign in with an administrator's account." });
		const ended = refusalOf(new FetchError(401, 'HTTP 401'), sessionToken(Date.now() / 1000 - 1));
		expect(ended.status).toBe(401);
		expect(await ended.json()).toEqual({ error: 'Sign in to see this.' });
		expect(refusalOf(new FetchError(401, 'HTTP 401'), 'not-a-jwt').status).toBe(401);
		expect(refusalOf(new FetchError(401, 'HTTP 401')).status).toBe(401);
		expect(refusalOf(new FetchError(403, 'HTTP 403'), live).status).toBe(403);
		expect(await refusalOf(new FetchError(404, 'HTTP 404')).json()).toEqual({ error: 'Not found.' });
	});

	it("passes through only the message of BEST's error envelope, bounded", async () => {
		const res = refusalOf(new FetchError(400, 'HTTP 400', JSON.stringify({ error: { code: 'INVALID_PARAMETER', message: 'x'.repeat(400) } })));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toHaveLength(300);
		expect(apiErrorText(new FetchError(429, 'HTTP 429', JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Slow down.', details: { retry_after: 3 } } })))).toBe('Slow down.');
		expect(apiErrorText(new FetchError(413, 'HTTP 413', '<html><body>Request Entity Too Large</body></html>'))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', JSON.stringify({ message: 'no' })))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', JSON.stringify({ error: 'a bare string' })))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', JSON.stringify({ error: { code: 'X', message: 1 } })))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', JSON.stringify({ error: null })))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', ''))).toBeNull();
		expect(await refusalOf(new FetchError(429, 'HTTP 429', 'slow down')).json()).toEqual({ error: 'The Windlet API refused this request.' });
	});

	it('answers 502 for anything that is not a refusal', () => {
		expect(refusalOf(new Error('socket hang up')).status).toBe(502);
		expect(refusalOf(new FetchError(504, 'timed out')).status).toBe(502);
	});
});
