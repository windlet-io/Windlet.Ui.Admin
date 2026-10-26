import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOCK_REGISTRATION_ID } from '#lib/mockFixtures.js';
import { decideRegistration, readRegistration, UNCONFIRMED } from './activation';
import { forgetMockDecision } from './mockData';
import { forgetSurfaces } from './surface';
import { NOT_AN_ADMINISTRATOR } from './proxy';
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

const API = 'http://localhost:5180';
const DOOR = `${API}/api/best/tenants/platform-001`;
const LOOKUP = `${DOOR}/queries/get-admin-registration?userCode=XKCD-7946`;
const COMMANDS = `${DOOR}/commands`;
const REGISTRATION_ID = '3f2b8c1e-5a7d-4e9f-8b6c-1d2e3f4a5b6c';
const REGISTRATION = { registrationId: REGISTRATION_ID, agentLabel: 'ops agent', userCode: 'XKCD-7946', expiresAt: '2026-10-26T12:15:00Z', keyModel: 'single-key' };

function getFor(fetchFn: typeof fetch, search: string, isAuthenticated = true, token = 'jwt-1'): RequestEvent {
	const url = new URL(`https://admin.windlet.example/activate${search}`);
	return {
		locals: { isAuthenticated, subject: 'hanko-admin-1', userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => token },
		request: new Request(url)
	} as unknown as RequestEvent;
}

function postFor(fetchFn: typeof fetch, body: unknown, isAuthenticated = true, token = 'jwt-1'): RequestEvent {
	const url = new URL('https://admin.windlet.example/activate');
	return {
		locals: { isAuthenticated, subject: 'hanko-admin-1', userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => token },
		request: new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
	} as unknown as RequestEvent;
}

function sentOne(fetchFn: ReturnType<typeof servingApi>) {
	const calls = fetchFn.mock.calls.filter(([url]) => url === COMMANDS);
	expect(calls).toHaveLength(1);
	const init = calls[0]?.[1] as RequestInit;
	return { headers: new Headers(init.headers), body: JSON.parse(init.body as string) as { type: string; dataschema: string; data: Record<string, unknown> } };
}

afterEach(() => {
	forgetSurfaces();
	forgetMockDecision();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('reading the request a code names', () => {
	it('runs get-admin-registration on the admin door with the code as the agent shows it and the session', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [LOOKUP]: () => answer(200, REGISTRATION) });
		const res = await readRegistration(getFor(asFetch(fetchFn), '?code=xkcd7946'));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual(REGISTRATION);
		const [, init] = fetchFn.mock.calls.find(([url]) => url === LOOKUP) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
	});

	it("strips the characters that would reorder or hide part of the agent's label", async () => {
		env.WINDLET_API_URL = API;
		const label = 'ops‮tnega‬ agent​⁦ here⁩';
		const fetchFn = servingApi(API, { [LOOKUP]: () => answer(200, { ...REGISTRATION, agentLabel: label }) });
		const res = await readRegistration(getFor(asFetch(fetchFn), '?code=XKCD-7946'));
		expect(((await res.json()) as { agentLabel: string }).agentLabel).toBe('opstnega agent here');
	});

	it('refuses an anonymous visitor and a code that is not one, before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		expect((await readRegistration(getFor(asFetch(fetchFn), '?code=XKCD-7946', false))).status).toBe(401);
		expect((await readRegistration(getFor(asFetch(fetchFn), '?code=nope'))).status).toBe(400);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("says the API's words for a code that names nothing and for too many wrong codes", async () => {
		env.WINDLET_API_URL = API;
		const notFound = servingApi(API, { [LOOKUP]: () => answer(404, { error: { code: 'NOT_FOUND', message: 'No pending admin registration for that code.' } }) });
		const missing = await readRegistration(getFor(asFetch(notFound), '?code=XKCD-7946'));
		expect(missing.status).toBe(404);
		expect(await missing.json()).toEqual({ error: 'No pending admin registration for that code.' });
		const throttled = servingApi(API, { [LOOKUP]: () => answer(429, { error: { code: 'RATE_LIMITED', message: 'Too many wrong codes: 5 in 15 minutes.' } }) });
		const tooMany = await readRegistration(getFor(asFetch(throttled), '?code=XKCD-7946'));
		expect(tooMany.status).toBe(429);
		expect(await tooMany.json()).toEqual({ error: 'Too many wrong codes: 5 in 15 minutes.' });
	});

	it('serves the fixture in MOCK_MODE for its code alone, without the API', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		const res = await readRegistration(getFor(fetchFn as unknown as typeof fetch, '?code=XKCD-7946'));
		expect(((await res.json()) as { registrationId: string }).registrationId).toBe(MOCK_REGISTRATION_ID);
		expect((await readRegistration(getFor(fetchFn as unknown as typeof fetch, '?code=CDFG-HJKM'))).status).toBe(404);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('deciding the request', () => {
	it('sends approve-admin-registration on the admin door with the session, naming no administrator', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-1', correlationId: REGISTRATION_ID }) });
		const res = await decideRegistration(postFor(asFetch(fetchFn), { action: 'approve', registrationId: REGISTRATION_ID, userCode: 'xkcd7946', reason: 'ignored' }));
		expect(res.status).toBe(201);
		const command = sentOne(fetchFn);
		expect(command.headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(command.body.type).toBe('ApproveAdminRegistration');
		expect(command.body.dataschema).toBe('approve-admin-registration/1.0');
		expect(command.body.data).toEqual({ CorrelationId: REGISTRATION_ID, UserCode: 'XKCD-7946' });
	});

	it('sends deny-admin-registration with the reason, cleaned', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-2', correlationId: REGISTRATION_ID }) });
		await decideRegistration(postFor(asFetch(fetchFn), { action: 'deny', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946', reason: '  not mine\u0007 ' }));
		const command = sentOne(fetchFn);
		expect(command.body.dataschema).toBe('deny-admin-registration/1.0');
		expect(command.body.data).toEqual({ CorrelationId: REGISTRATION_ID, UserCode: 'XKCD-7946', Reason: 'not mine' });
	});

	it('sends no Reason when the admin gave none or only spaces', async () => {
		env.WINDLET_API_URL = API;
		for (const reason of [undefined, null, '   ']) {
			const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-3', correlationId: REGISTRATION_ID }) });
			await decideRegistration(postFor(asFetch(fetchFn), { action: 'deny', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946', reason }));
			expect(sentOne(fetchFn).body.data).toEqual({ CorrelationId: REGISTRATION_ID, UserCode: 'XKCD-7946' });
		}
	});

	it('refuses an anonymous visitor and a malformed decision before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		const approve = { action: 'approve', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946' };
		expect((await decideRegistration(postFor(asFetch(fetchFn), approve, false))).status).toBe(401);
		for (const body of ['not json', [], { ...approve, action: 'revoke' }, { ...approve, registrationId: 'x' }, { ...approve, userCode: 'nope' }, { action: 'deny', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946', reason: 7 }])
			expect((await decideRegistration(postFor(asFetch(fetchFn), body))).status).toBe(400);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('refuses a reason that cannot be encoded before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		const res = await decideRegistration(postFor(asFetch(fetchFn), { action: 'deny', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946', reason: 'half \ud83d' }));
		expect(res.status).toBe(400);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("says the API's words when the request has left pending or the admin is held back", async () => {
		env.WINDLET_API_URL = API;
		const decide = { action: 'approve', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946' };
		const gone = servingApi(API, { [COMMANDS]: () => answer(404, { error: { code: 'NOT_FOUND', message: 'No pending admin registration for that code.' } }) });
		const missing = await decideRegistration(postFor(asFetch(gone), decide));
		expect(missing.status).toBe(404);
		expect(await missing.json()).toEqual({ error: 'No pending admin registration for that code.' });
		const held = servingApi(API, { [COMMANDS]: () => answer(429, { error: { code: 'RATE_LIMITED', message: 'Too many wrong codes: 5 in 15 minutes.' } }) });
		const tooMany = await decideRegistration(postFor(asFetch(held), decide));
		expect(tooMany.status).toBe(429);
		expect(await tooMany.json()).toEqual({ error: 'Too many wrong codes: 5 in 15 minutes.' });
	});

	it("passes the API's words on a 503 and leaves the decision open, since the API answers 503 whether or not it took the command", async () => {
		env.WINDLET_API_URL = API;
		const decide = { action: 'approve', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946' };
		for (const message of ["The decision is not confirmed yet: the agent's next poll will read it once it is.", 'The platform could not take the command; try again in a moment.']) {
			const fetchFn = servingApi(API, { [COMMANDS]: () => answer(503, { error: { code: 'UNAVAILABLE', message } }) });
			const res = await decideRegistration(postFor(asFetch(fetchFn), decide));
			expect(res.status).toBe(503);
			expect(await res.json()).toEqual({ error: message });
		}
		const silent = servingApi(API, { [COMMANDS]: () => new Response('', { status: 503 }) });
		const res = await decideRegistration(postFor(asFetch(silent), decide));
		expect(res.status).toBe(502);
		expect(((await res.json()) as { unconfirmed?: boolean }).unconfirmed).toBeUndefined();
	});

	it('says a decision whose answer timed out at a gateway was sent and is not confirmed, and offers it no more', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => new Response('', { status: 504 }) });
		const res = await decideRegistration(postFor(asFetch(fetchFn), { action: 'deny', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946' }));
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: UNCONFIRMED, unconfirmed: true });
	});

	it('waits for the API to confirm a decision longer than the API waits for the store', async () => {
		env.WINDLET_API_URL = API;
		vi.useFakeTimers();
		try {
			let aborted = false;
			const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
				if (url !== COMMANDS) return answer(200, rootManifest(API));
				return new Promise<Response>((_, reject) =>
					init?.signal?.addEventListener('abort', () => {
						aborted = true;
						reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
					})
				);
			});
			const pending = decideRegistration(postFor(asFetch(fetchFn), { action: 'approve', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946' }));
			await vi.advanceTimersByTimeAsync(25_000);
			expect(aborted).toBe(false);
			await vi.advanceTimersByTimeAsync(10_000);
			const res = await pending;
			expect(aborted).toBe(true);
			expect(res.status).toBe(503);
			expect(await res.json()).toEqual({ error: UNCONFIRMED, unconfirmed: true });
		} finally {
			vi.useRealTimers();
		}
	});

	it("says the API's words when the requests cannot be read for a moment", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [LOOKUP]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'The admin registrations could not be read; try again.' } }) });
		const res = await readRegistration(getFor(asFetch(fetchFn), '?code=XKCD-7946'));
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: 'The admin registrations could not be read; try again.' });
	});

	it("tells a session the API refuses that it is not an administrator's while it is in date, and to sign in once it has expired", async () => {
		env.WINDLET_API_URL = API;
		const refused = () => answer(401, { error: { code: 'UNAUTHORIZED', message: 'No.' } });
		const decide = { action: 'approve', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946' };
		const now = Date.now() / 1000;
		const inDate = sessionToken(now + 3600);
		const expired = sessionToken(now - 60);
		const lookup = servingApi(API, { [LOOKUP]: refused });
		const decision = servingApi(API, { [COMMANDS]: refused });
		for (const res of [await readRegistration(getFor(asFetch(lookup), '?code=XKCD-7946', true, inDate)), await decideRegistration(postFor(asFetch(decision), decide, true, inDate))]) {
			expect(res.status).toBe(403);
			expect(await res.json()).toEqual({ error: NOT_AN_ADMINISTRATOR });
		}
		for (const res of [await readRegistration(getFor(asFetch(lookup), '?code=XKCD-7946', true, expired)), await decideRegistration(postFor(asFetch(decision), decide, true, expired))]) {
			expect(res.status).toBe(401);
			expect(await res.json()).toEqual({ error: 'Sign in to see this.' });
		}
	});

	it("passes on the API's refusal: a session of a project the admin lane does not take is not an admin", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(403, { error: { code: 'FORBIDDEN', message: 'Not an administrator.' } }) });
		const res = await decideRegistration(postFor(asFetch(fetchFn), { action: 'approve', registrationId: REGISTRATION_ID, userCode: 'XKCD-7946' }));
		expect(res.status).toBe(403);
	});

	it('decides the fixture once in MOCK_MODE, then the code names nothing', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn() as unknown as typeof fetch;
		const approve = { action: 'approve', registrationId: MOCK_REGISTRATION_ID, userCode: 'XKCD-7946' };
		expect((await decideRegistration(postFor(fetchFn, approve))).status).toBe(201);
		expect((await decideRegistration(postFor(fetchFn, approve))).status).toBe(404);
		expect((await readRegistration(getFor(fetchFn, '?code=XKCD-7946'))).status).toBe(404);
	});
});
