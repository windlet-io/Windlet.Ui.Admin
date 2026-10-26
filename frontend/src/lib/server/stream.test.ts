import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { proxyEventStream } from './stream';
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

const API = 'https://api.windlet.example';
const STREAM = `${API}/api/best/tenants/platform-001/events/stream`;

function eventFor(locals: Partial<App.Locals>, fetchFn: typeof fetch = vi.fn(), lastEventId?: string, token = 'jwt-1'): RequestEvent {
	const headers = new Headers({ Accept: 'text/event-stream' });
	if (lastEventId) headers.set('Last-Event-ID', lastEventId);
	return {
		locals: { isAuthenticated: false, subject: '', userEmail: '', ...locals },
		url: new URL('https://admin.windlet.example/fleet/events'),
		fetch: fetchFn,
		cookies: { get: () => token },
		request: new Request('https://admin.windlet.example/fleet/events', { headers })
	} as unknown as RequestEvent;
}

const admin = { isAuthenticated: true, subject: 'hanko-1' };

afterEach(() => {
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('proxyEventStream', () => {
	it('refuses an anonymous visitor, in MOCK_MODE too', async () => {
		expect((await proxyEventStream(eventFor({}))).status).toBe(401);
		env.MOCK_MODE = 'true';
		expect((await proxyEventStream(eventFor({}))).status).toBe(401);
	});

	it('serves the scripted stream in MOCK_MODE without touching the API', async () => {
		env.MOCK_MODE = 'true';
		const abort = new AbortController();
		const fetchFn = vi.fn();
		const event = { ...eventFor(admin, fetchFn), request: new Request('https://admin.windlet.example/fleet/events', { signal: abort.signal }) } as unknown as RequestEvent;
		const res = await proxyEventStream(event);
		expect(res.headers.get('Content-Type')).toBe('text/event-stream');
		abort.abort();
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("relays the admin door's stream, found in its manifest, with the session and the resume point", async () => {
		env.WINDLET_API_URL = API;
		const body = new ReadableStream<Uint8Array>({
			start(c) {
				c.enqueue(new TextEncoder().encode('id: 7\ndata: {}\n\n'));
				c.close();
			}
		});
		const fetchFn = servingApi(API, { [STREAM]: () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }) });
		const res = await proxyEventStream(eventFor(admin, asFetch(fetchFn), '6'));
		expect(res.headers.get('Content-Type')).toBe('text/event-stream');
		expect(await res.text()).toContain('id: 7');
		const [url, init] = fetchFn.mock.calls.at(-1) as unknown as [string, RequestInit];
		expect(url).toBe(STREAM);
		const headers = new Headers(init.headers);
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(headers.get('Last-Event-ID')).toBe('6');
	});

	it("maps the API's 401 to not an administrator while the session is in date and to a sign-in prompt once it ended, its 403 to not an administrator and a failure to 502", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const streamAnswers = (status: number) => asFetch(servingApi(API, { [STREAM]: () => new Response('', { status }) }));
		expect((await proxyEventStream(eventFor(admin, streamAnswers(401), undefined, sessionToken(Date.now() / 1000 + 600)))).status).toBe(403);
		expect((await proxyEventStream(eventFor(admin, streamAnswers(401), undefined, sessionToken(Date.now() / 1000 - 1)))).status).toBe(401);
		expect((await proxyEventStream(eventFor(admin, streamAnswers(403)))).status).toBe(403);
		expect((await proxyEventStream(eventFor(admin, streamAnswers(500)))).status).toBe(502);
		const down = asFetch(
			servingApi(API, {
				[STREAM]: () => {
					throw new Error('socket hang up');
				}
			})
		);
		expect((await proxyEventStream(eventFor(admin, down))).status).toBe(502);
	});

	it('is 502, with a log line, when the manifest has no stream', async () => {
		env.WINDLET_API_URL = API;
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const bare = rootManifest(API);
		bare.best.capabilities = bare.best.capabilities.filter((c) => c.name !== 'io.best.agents.events');
		const fetchFn = servingApi(API, { [`${API}/.well-known/best/admin`]: () => answer(200, bare) });
		const res = await proxyEventStream(eventFor(admin, asFetch(fetchFn)));
		expect(res.status).toBe(502);
		expect(logged).toHaveBeenCalledWith(expect.stringContaining('io.best.agents.events'));
		expect(fetchFn.mock.calls.map(([url]) => url)).not.toContain(STREAM);
	});

	it("passes the message of the API's error envelope through", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const envelope = { error: { code: 'INVALID_PARAMETER', message: 'Last-Event-ID must be a number.' } };
		const refused = asFetch(servingApi(API, { [STREAM]: () => answer(400, envelope) }));
		const res = await proxyEventStream(eventFor(admin, refused, 'x'));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'Last-Event-ID must be a number.' });
	});
});
