import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetMockRevoke } from './mockData';
import { readProfile, REVOKE_UNCONFIRMED, revokeKey } from './profile';
import { NOT_AN_ADMINISTRATOR } from './proxy';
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

const API = 'http://localhost:5180';
const DOOR = `${API}/api/best/tenants/platform-001`;
const ADMINISTRATORS = `${DOOR}/queries/get-administrators`;
const COMMANDS = `${DOOR}/commands`;

const SELF = { adminId: '00000000-0000-4000-8000-000000000001', email: 'someone@example.com', keyLabel: 'Claude Code on a laptop', keyCreatedAt: '2026-10-26T21:11:15.5963518Z', self: true };
const OTHER = { adminId: '00000000-0000-4000-8000-000000000002', email: 'other@example.com', keyLabel: 'Another admin agent', keyCreatedAt: '2026-10-25T08:00:00Z', self: false };

function getFor(fetchFn: typeof fetch, isAuthenticated = true, token = 'jwt-1'): RequestEvent {
	const url = new URL('https://admin.windlet.example/profile');
	return {
		locals: { isAuthenticated, subject: 'hanko-admin-1', userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => token },
		request: new Request(url)
	} as unknown as RequestEvent;
}

function postFor(fetchFn: typeof fetch, isAuthenticated = true, token = 'jwt-1'): RequestEvent {
	const url = new URL('https://admin.windlet.example/profile');
	return {
		locals: { isAuthenticated, subject: 'hanko-admin-1', userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => token },
		request: new Request(url, { method: 'POST' })
	} as unknown as RequestEvent;
}

afterEach(() => {
	forgetSurfaces();
	forgetMockRevoke();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('reading the profile', () => {
	it('runs get-administrators on the admin door under the session and returns only the own key', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [ADMINISTRATORS]: () => answer(200, { administrators: [OTHER, SELF] }) });
		const res = await readProfile(getFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		const text = await res.text();
		expect(JSON.parse(text)).toEqual({ key: { label: 'Claude Code on a laptop', created_at: '2026-10-26T21:11:15.5963518Z' } });
		expect(text).not.toContain('example.com');
		expect(text).not.toContain('Another admin agent');
		const [, init] = fetchFn.mock.calls.find(([url]) => url === ADMINISTRATORS) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
	});

	it('returns a null key when no entry is the caller', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [ADMINISTRATORS]: () => answer(200, { administrators: [OTHER] }) });
		expect(await (await readProfile(getFor(asFetch(fetchFn)))).json()).toEqual({ key: null });
		const empty = servingApi(API, { [ADMINISTRATORS]: () => answer(200, { administrators: [] }) });
		expect(await (await readProfile(getFor(asFetch(empty)))).json()).toEqual({ key: null });
	});

	it("cleans the label of the characters that would reorder or hide part of it", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [ADMINISTRATORS]: () => answer(200, { administrators: [{ ...SELF, keyLabel: 'ops‮tnega‬ agent​' }] }) });
		const body = (await (await readProfile(getFor(asFetch(fetchFn)))).json()) as { key: { label: string } };
		expect(body.key.label).toBe('opstnega agent');
	});

	it('refuses an anonymous visitor before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		expect((await readProfile(getFor(asFetch(fetchFn), false))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('serves the fixture in MOCK_MODE without the API, the own key alone', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		const res = await readProfile(getFor(fetchFn as unknown as typeof fetch));
		const text = await res.text();
		expect(JSON.parse(text)).toEqual({ key: { label: 'Claude Code on a laptop', created_at: '2026-10-26T21:11:15.5963518Z' } });
		expect(text).not.toContain('example.com');
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('revoking the key', () => {
	it('sends revoke-admin-key on the admin door under the session with an empty data object', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-1', correlationId: SELF.adminId }) });
		const res = await revokeKey(postFor(asFetch(fetchFn)));
		expect(res.status).toBe(201);
		const calls = fetchFn.mock.calls.filter(([url]) => url === COMMANDS);
		expect(calls).toHaveLength(1);
		const init = calls[0]?.[1] as RequestInit;
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
		const sent = JSON.parse(init.body as string) as { type: string; dataschema: string; data: unknown };
		expect(sent.type).toBe('RevokeAdminKey');
		expect(sent.dataschema).toBe('revoke-admin-key/1.0');
		expect(sent.data).toEqual({});
	});

	it('refuses an anonymous visitor before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		expect((await revokeKey(postFor(asFetch(fetchFn), false))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("passes the API's own words on a refusal", async () => {
		env.WINDLET_API_URL = API;
		for (const status of [404, 409, 422]) {
			const fetchFn = servingApi(API, { [COMMANDS]: () => answer(status, { error: { code: 'REFUSED', message: 'No admin key is held for this administrator.' } }) });
			const res = await revokeKey(postFor(asFetch(fetchFn)));
			expect(res.status).toBe(status);
			expect(await res.json()).toEqual({ error: 'No admin key is held for this administrator.' });
		}
	});

	it("passes a 503's own words on as a refusal, since the API also answers 503 before it has sent the revoke", async () => {
		env.WINDLET_API_URL = API;
		for (const message of ['The administrators could not be read; try again in a moment.', 'The revocation is not confirmed yet: the key stops working within moments.']) {
			const fetchFn = servingApi(API, { [COMMANDS]: () => answer(503, { error: { code: 'UNAVAILABLE', message } }) });
			const res = await revokeKey(postFor(asFetch(fetchFn)));
			expect(res.status).toBe(503);
			expect(await res.json()).toEqual({ error: message });
		}
	});

	it('says a revoke whose answer timed out at a gateway may have been taken and is to be followed', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => new Response('', { status: 504 }) });
		const res = await revokeKey(postFor(asFetch(fetchFn)));
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: REVOKE_UNCONFIRMED, unconfirmed: true });
	});

	it("tells a session the API refuses that it is not an administrator's while it is in date, and to sign in once it has expired", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(401, { error: { code: 'UNAUTHORIZED', message: 'No.' } }) });
		const now = Date.now() / 1000;
		const inDate = await revokeKey(postFor(asFetch(fetchFn), true, sessionToken(now + 3600)));
		expect(inDate.status).toBe(403);
		expect(await inDate.json()).toEqual({ error: NOT_AN_ADMINISTRATOR });
		const expired = await revokeKey(postFor(asFetch(fetchFn), true, sessionToken(now - 60)));
		expect(expired.status).toBe(401);
		expect(await expired.json()).toEqual({ error: 'Sign in to see this.' });
	});

	it('removes the own key from the fixture in MOCK_MODE without the API', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		const res = await revokeKey(postFor(fetchFn as unknown as typeof fetch));
		expect(res.status).toBe(201);
		expect(await (await readProfile(getFor(fetchFn as unknown as typeof fetch))).json()).toEqual({ key: null });
		expect(fetchFn).not.toHaveBeenCalled();
	});
});
