import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inboxOf, readInbox, readThread, REPLY_UNCONFIRMED, requestedReply, submitReply, threadOf } from './support';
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

const ID = 'a1b2c3d4-0000-4000-8000-000000000001';
const API = 'http://localhost:5180';
const DOOR = `${API}/api/best/tenants/platform-001`;
const OPEN = `${DOOR}/queries/list-open-support-threads?limit=200`;
const ALL = `${DOOR}/queries/list-feedbacks?limit=200`;
const THREAD = `${DOOR}/queries/get-account-support-thread?account=acct-1&limit=1000`;
const COMMANDS = `${DOOR}/commands`;

function eventFor(fetchFn: typeof fetch, init?: { body?: unknown; raw?: string }, isAuthenticated = true): RequestEvent {
	const url = new URL('https://admin.windlet.example/support');
	const request = init ? new Request(url, { method: 'POST', body: init.raw ?? JSON.stringify(init.body) }) : new Request(url);
	return { locals: { isAuthenticated, subject: 'mock-admin', userEmail: '' }, url, fetch: fetchFn, cookies: { get: () => 'jwt-1' }, request } as unknown as RequestEvent;
}

afterEach(() => {
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('reading support through the API', () => {
	it('runs both lists under the session, each asked for its limit', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [OPEN]: () => answer(200, { waiting: 1, threads: [{ account: 'acct-1', last_message: 'hello', messages: 1, unanswered: 1 }] }), [ALL]: () => answer(200, { feedbacks: [] }) });
		const res = await readInbox(eventFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ waiting: 1, threads: [{ account: 'acct-1', last_message: 'hello' }], feedbacks: [] });
		for (const query of [OPEN, ALL]) {
			const [, init] = fetchFn.mock.calls.find(([url]) => url === query) as unknown as [string, RequestInit];
			expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
		}
	});

	it("reads one account's thread by its account", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [THREAD]: () => answer(200, { messages: [{ id: 'm-1', author: 'user', message: 'hello', at: '2026-11-03T10:00:00Z' }], last_author: 'user' }) });
		const res = await readThread(eventFor(asFetch(fetchFn)), 'acct-1');
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ account: 'acct-1', last_author: 'user', messages: [{ id: 'm-1', message: 'hello' }] });
	});

	it('refuses an anonymous visitor and an account that cannot be one before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		expect((await readInbox(eventFor(asFetch(fetchFn), undefined, false))).status).toBe(401);
		expect((await readThread(eventFor(asFetch(fetchFn), undefined, false), 'acct-1')).status).toBe(401);
		expect((await readThread(eventFor(asFetch(fetchFn)), '../acct-1')).status).toBe(404);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('serves its fixtures in MOCK_MODE, with no email in them, without the API', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		const inbox = await (await readInbox(eventFor(fetchFn as unknown as typeof fetch))).text();
		const thread = await (await readThread(eventFor(fetchFn as unknown as typeof fetch), 'mock-account')).text();
		expect(JSON.parse(inbox)).toMatchObject({ waiting: 1, threads: [{ account: 'mock-account' }] });
		expect(JSON.parse(thread)).toMatchObject({ account: 'mock-account', messages: [{ author: 'user' }] });
		expect(inbox + thread).not.toContain('@');
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('sending an answer', () => {
	const body = { replyId: ID, message: 'Looking now' };

	it('sends submit-support-reply with the id, the account and the words, the administrator left to the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-1', correlationId: ID }) });
		const res = await submitReply(eventFor(asFetch(fetchFn), { body }), 'acct-1');
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual({ id: 'e-1', correlationId: ID });
		const [, init] = fetchFn.mock.calls.find(([url]) => url === COMMANDS) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
		const sent = JSON.parse(init.body as string) as { type: string; dataschema: string; data: unknown };
		expect(sent.type).toBe('SubmitSupportReply');
		expect(sent.dataschema).toBe('submit-support-reply/1.0');
		expect(sent.data).toEqual({ ReplyId: ID, TenantId: 'acct-1', Message: 'Looking now' });
	});

	it('refuses what it cannot send before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		expect((await submitReply(eventFor(asFetch(fetchFn), { body }, false), 'acct-1')).status).toBe(401);
		expect((await submitReply(eventFor(asFetch(fetchFn), { body }), '../acct-1')).status).toBe(404);
		expect((await submitReply(eventFor(asFetch(fetchFn), { body: { replyId: ID, message: ' ' } }), 'acct-1')).status).toBe(400);
		expect((await submitReply(eventFor(asFetch(fetchFn), { raw: 'not json' }), 'acct-1')).status).toBe(400);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("passes the API's own words on a refusal, a closed account's among them", async () => {
		env.WINDLET_API_URL = API;
		const refused = servingApi(API, { [COMMANDS]: () => answer(400, { error: { code: 'INVALID_PAYLOAD', message: 'That account is closed.' } }) });
		const res = await submitReply(eventFor(asFetch(refused), { body }), 'acct-1');
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'That account is closed.' });
		const unsettled = servingApi(API, { [COMMANDS]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Not showing yet.' } }) });
		const busy = await submitReply(eventFor(asFetch(unsettled), { body }), 'acct-1');
		expect(busy.status).toBe(503);
		expect(await busy.json()).toEqual({ error: 'Not showing yet.' });
	});

	it('says an answer it could not confirm can be sent again', async () => {
		env.WINDLET_API_URL = API;
		const timedOut = servingApi(API, { [COMMANDS]: () => new Response('', { status: 504 }) });
		const res = await submitReply(eventFor(asFetch(timedOut), { body }), 'acct-1');
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: REPLY_UNCONFIRMED });
	});

	it('takes an answer in MOCK_MODE without the API', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		expect((await submitReply(eventFor(fetchFn as unknown as typeof fetch, { body }), 'mock-account')).status).toBe(201);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('what the support page reads', () => {
	it('keeps the lines of what a person wrote, drops what cannot be shown, and never breaks on a lone surrogate', () => {
		const { threads, feedbacks, waiting } = inboxOf(
			{ waiting: 3, threads: [{ account: 'acct-1', waiting_since: '2026-11-03T10:00:00Z', last_message_at: 'not a time', last_message: 'one\ntwo\u0007\ud800', page: '', messages: 2, unanswered: 'x' }] },
			{ feedbacks: [{ id: 'm-1', account: 'acct-1', message: 'hello', page: '/a', context: { route: '/a', blank: ' ', count: 3 }, trail: ['10:00:00 opened /a', 7], at: '2026-11-03T10:00:00Z' }] }
		);
		expect(waiting).toBe(3);
		expect(threads[0]).toEqual({ account: 'acct-1', waiting_since: '2026-11-03T10:00:00Z', last_message_at: null, last_message: 'one\ntwo\ufffd', page: null, messages: 2, unanswered: 0 });
		expect(feedbacks[0]).toMatchObject({ context: { route: '/a' }, trail: ['10:00:00 opened /a'] });
	});

	it('reads an empty answer as nothing waiting', () => {
		expect(inboxOf({}, {})).toEqual({ waiting: 0, threads: [], feedbacks: [] });
		expect(threadOf('acct-1', {})).toEqual({ account: 'acct-1', messages: [], last_author: null });
	});

	it('takes only the email states it knows, and only the author it knows as an answer', () => {
		const { messages } = threadOf('acct-1', {
			messages: [
				{ id: 'r-1', author: 'support', message: 'a', at: '2026-11-03T10:00:00Z', answered_by: 'admin-1', answered_by_self: true, email: 'closed' },
				{ id: 'r-2', author: 'support', message: 'b', at: '2026-11-03T10:00:00Z', email: 'pending' },
				{ id: 'm-1', author: 'someone', message: 'c', at: '2026-11-03T10:00:00Z', answered_by_self: 'yes' }
			]
		});
		expect(messages.map((m) => m.email)).toEqual(['closed', null, null]);
		expect(messages.map((m) => m.author)).toEqual(['support', 'support', 'user']);
		expect(messages.map((m) => m.answered_by_self)).toEqual([true, false, false]);
	});
});

describe('an answer asked for', () => {
	it('names its id and words, cleaned and within the bound', () => {
		expect(requestedReply({ replyId: ID, message: '  line one\nline two\u0007 ' })).toEqual({ replyId: ID, message: 'line one\nline two' });
	});

	it.each([[null], [{}], [{ replyId: 'not-a-uuid', message: 'a' }], [{ replyId: ID, message: '   ' }], [{ replyId: ID, message: 7 }], [{ replyId: ID, message: 'x'.repeat(4001) }], [{ replyId: ID, message: '\ud800' }]])('refuses %j', (body) => {
		expect(requestedReply(body)).toBeNull();
	});
});
