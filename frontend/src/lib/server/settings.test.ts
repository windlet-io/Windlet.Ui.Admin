import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetMockSettings } from './mockData';
import { readSettings, SET_UNCONFIRMED, setSetting, settingsOf } from './settings';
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

const API = 'http://localhost:5180';
const DOOR = `${API}/api/best/tenants/platform-001`;
const SETTINGS = `${DOOR}/queries/get-platform-settings`;
const COMMANDS = `${DOOR}/commands`;
const GIB = 1024 ** 3;

const QUOTA = {
	name: 'registry.quota_bytes',
	category: 'Storage',
	label: 'Registry quota per account',
	description: 'What each account may keep in the registry.',
	type: 'integer',
	unit: 'bytes',
	value: 100 * GIB,
	default: 50 * GIB,
	minimum: GIB,
	maximum: 10240 * GIB,
	is_default: false,
	set_by: '00000000-0000-4000-8000-000000000002',
	set_by_self: false,
	set_at: '2026-10-28T10:00:00Z'
};

describe('the settings page', () => {
	it('carries a setting that holds text as text, with no bounds', () => {
		const shown = settingsOf({
			settings: [QUOTA, { ...QUOTA, name: 'console.model', type: 'text', unit: 'name', value: 'gpt-next', default: 'gpt-5.6-luna', minimum: null, maximum: null }]
		} as never);
		expect(shown.settings[0]).toMatchObject({ kind: 'number', value: 100 * GIB, minimum: GIB });
		expect(shown.settings[1]).toEqual(expect.objectContaining({ kind: 'text', value: 'gpt-next', default: 'gpt-5.6-luna' }));
		expect(shown.settings[1]).not.toHaveProperty('minimum');
	});

	it('carries the category and the unit the API serves, a list of sites marked as one, and the currency an amount is in', () => {
		const shown = settingsOf(
			{
				settings: [
					{ ...QUOTA, name: 'funding.min_top_up', category: 'Funding', unit: 'millionths' },
					{ ...QUOTA, name: 'jobs.allowed_sites', category: 'Jobs', type: 'sites', unit: 'hosts', value: 'a.example', default: 'a.example', minimum: null, maximum: null }
				]
			} as never,
			'EUR'
		);
		expect(shown.settings[0]).toMatchObject({ category: 'Funding', unit: 'millionths', currency: 'EUR' });
		expect(shown.settings[1]).toMatchObject({ category: 'Jobs', kind: 'text', list: true });
	});

	it('does not show the price settings, since a team\'s own cards carry no price (Windlet.Ui#234)', () => {
		const shown = settingsOf({ settings: [QUOTA, { ...QUOTA, name: 'price.small.datacenter.base' }, { ...QUOTA, name: 'price.fleet_return_multiplier' }] } as never);
		expect(shown.settings.map((s) => s.name)).toEqual(['registry.quota_bytes']);
	});
});

function eventFor(fetchFn: typeof fetch, init?: { method: string; body?: unknown }, isAuthenticated = true, path = '/settings'): RequestEvent {
	const url = new URL(`https://admin.windlet.example${path}`);
	const request = init ? new Request(url, { method: init.method, body: init.body === undefined ? undefined : JSON.stringify(init.body) }) : new Request(url);
	return {
		locals: { isAuthenticated, subject: 'mock-admin', userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request
	} as unknown as RequestEvent;
}

const post = (fetchFn: typeof fetch, body: unknown, isAuthenticated = true) => eventFor(fetchFn, { method: 'POST', body }, isAuthenticated);

afterEach(() => {
	forgetSurfaces();
	forgetMockSettings();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('reading the settings', () => {
	it('still serves the settings when the menu cannot be read, an amount then in no named currency', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [SETTINGS]: () => answer(200, { settings: [QUOTA] }), [`${DOOR}/queries/get-menu`]: () => answer(500, {}) });
		const res = await readSettings(eventFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		expect((JSON.parse(await res.text()) as { settings: { currency: string }[] }).settings[0]?.currency).toBe('units');
	});

	it('runs get-platform-settings under the session and never passes on who set a value, only whether it was the caller', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [SETTINGS]: () => answer(200, { settings: [QUOTA] }), [`${DOOR}/queries/get-menu`]: () => answer(200, { currency: 'EUR' }) });
		const res = await readSettings(eventFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		const text = await res.text();
		expect(JSON.parse(text)).toEqual({
			settings: [
				{
					kind: 'number',
					name: 'registry.quota_bytes',
					category: 'Storage',
					label: 'Registry quota per account',
					description: 'What each account may keep in the registry.',
					unit: 'bytes',
					currency: 'EUR',
					value: 100 * GIB,
					default: 50 * GIB,
					minimum: GIB,
					maximum: 10240 * GIB,
					is_default: false,
					set_by_you: false,
					set_at: '2026-10-28T10:00:00Z'
				}
			]
		});
		expect(text).not.toContain(QUOTA.set_by);
		const [, init] = fetchFn.mock.calls.find(([url]) => url === SETTINGS) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
	});

	const OWN = {
		name: 'registry.quota_bytes',
		label: 'Registry quota per account',
		description: 'What each account may keep in the registry.',
		unit: 'bytes',
		global: 50 * GIB,
		override: 200 * GIB,
		value: 200 * GIB,
		minimum: GIB,
		maximum: 10240 * GIB,
		set_by: '00000000-0000-4000-8000-000000000002',
		set_by_self: true,
		set_at: '2026-11-06T01:00:00Z'
	};

	it("reads one account's own values with get-account-settings, the platform's as their default, never who set them (Windlet.Ui#47)", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, {
			[SETTINGS]: () => answer(200, { settings: [QUOTA] }),
			[`${DOOR}/queries/get-menu`]: () => answer(200, { currency: 'EUR' }),
			[`${DOOR}/queries/get-account-settings?account=acct-1`]: () => answer(200, { account: 'acct-1', settings: [OWN, { ...OWN, name: 'storage.quota_bytes', override: null, value: 50 * GIB, set_by: null, set_by_self: false, set_at: null }] })
		});
		const res = await readSettings(eventFor(asFetch(fetchFn), undefined, true, '/settings?account=acct-1'));
		expect(res.status).toBe(200);
		const text = await res.text();
		const body = JSON.parse(text) as { account: { id: string; settings: Record<string, unknown>[] }; refused: string | null };
		expect(body.refused).toBeNull();
		expect(body.account.id).toBe('acct-1');
		expect(body.account.settings[0]).toEqual({
			kind: 'number',
			name: 'registry.quota_bytes',
			category: 'Storage',
			label: 'Registry quota per account',
			description: 'What each account may keep in the registry.',
			unit: 'bytes',
			currency: 'EUR',
			value: 200 * GIB,
			default: 50 * GIB,
			minimum: GIB,
			maximum: 10240 * GIB,
			is_default: false,
			set_by_you: true,
			set_at: '2026-11-06T01:00:00Z'
		});
		expect(body.account.settings[1]).toMatchObject({ is_default: true, set_by_you: false, set_at: null, value: 50 * GIB, category: 'General' });
		expect(text).not.toContain(OWN.set_by);
	});

	it("passes on the API's refusal of an account in its own words, and refuses one that is no id before reaching it", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, {
			[SETTINGS]: () => answer(200, { settings: [QUOTA] }),
			[`${DOOR}/queries/get-menu`]: () => answer(200, { currency: 'EUR' }),
			[`${DOOR}/queries/get-account-settings?account=fleet-001`]: () => answer(400, { error: { code: 'INVALID_PARAMETER', message: "account: the fleet's account rents nothing." } })
		});
		const body = (await (await readSettings(eventFor(asFetch(fetchFn), undefined, true, '/settings?account=fleet-001'))).json()) as { settings: unknown[]; account: unknown; refused: string };
		expect(body).toMatchObject({ account: null, refused: "account: the fleet's account rents nothing." });
		expect(body.settings).toHaveLength(1);
		expect((await readSettings(eventFor(asFetch(servingApi(API)), undefined, true, '/settings?account=two%20words'))).status).toBe(400);
	});

	it('refuses an anonymous visitor before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		expect((await readSettings(eventFor(asFetch(fetchFn), undefined, false))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('setting a value', () => {
	it('sends set-platform-setting with the name and the value as text, the administrator left to the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-1', correlationId: 'platform-001' }) });
		const res = await setSetting(post(asFetch(fetchFn), { name: 'registry.quota_bytes', value: String(100 * GIB) }));
		expect(res.status).toBe(201);
		const [, init] = fetchFn.mock.calls.find(([url]) => url === COMMANDS) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
		const sent = JSON.parse(init.body as string) as { type: string; dataschema: string; data: unknown };
		expect(sent.type).toBe('SetPlatformSetting');
		expect(sent.dataschema).toBe('set-platform-setting/1.0');
		expect(sent.data).toEqual({ Name: 'registry.quota_bytes', Value: String(100 * GIB) });
	});

	it('refuses a name or a value it cannot send before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		for (const body of [null, {}, { name: 'Registry Quota', value: '1' }, { name: 'registry.quota_bytes', value: 5 }, { name: 'registry.quota_bytes', value: '   ' }, { name: 'console.model', value: 'x'.repeat(4097) }]) {
			expect((await setSetting(post(asFetch(fetchFn), body))).status).toBe(400);
		}
		expect((await setSetting(post(asFetch(fetchFn), { name: 'registry.quota_bytes', value: '1' }, false))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("sends set-account-setting for one account, its own whole number or the platform's again (Windlet.Ui#47)", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-1', correlationId: 'acct-1' }) });
		expect((await setSetting(post(asFetch(fetchFn), { name: 'registry.quota_bytes', value: String(200 * GIB), account: 'acct-1' }))).status).toBe(201);
		expect((await setSetting(post(asFetch(fetchFn), { name: 'registry.quota_bytes', value: 'default', account: 'acct-1' }))).status).toBe(201);
		const sent = fetchFn.mock.calls.filter(([url]) => url === COMMANDS).map(([, init]) => JSON.parse((init as RequestInit).body as string) as { type: string; dataschema: string; data: unknown });
		expect(sent.map((s) => [s.type, s.dataschema])).toEqual([
			['SetAccountSetting', 'set-account-setting/1.0'],
			['SetAccountSetting', 'set-account-setting/1.0']
		]);
		expect(sent.map((s) => s.data)).toEqual([
			{ TenantId: 'acct-1', Name: 'registry.quota_bytes', Value: String(200 * GIB) },
			{ TenantId: 'acct-1', Name: 'registry.quota_bytes', Value: 'default' }
		]);
	});

	it("refuses an account's value that is no whole number, or an account that is no id, before reaching the API", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		for (const body of [
			{ name: 'registry.quota_bytes', value: '1.5', account: 'acct-1' },
			{ name: 'registry.quota_bytes', value: 'gpt-next', account: 'acct-1' },
			{ name: 'registry.quota_bytes', value: '5', account: 'two words' },
			{ name: 'registry.quota_bytes', value: '5', account: 7 }
		])
			expect((await setSetting(post(asFetch(fetchFn), body))).status).toBe(400);
		expect(fetchFn).not.toHaveBeenCalled();
		env.MOCK_MODE = 'true';
		expect((await setSetting(post(asFetch(fetchFn), { name: 'registry.quota_bytes', value: '5', account: 'acct-1' }))).status).toBe(400);
	});

	it('sends a text value as it is, for the API to judge', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-1', correlationId: 'platform-001' }) });
		const res = await setSetting(post(asFetch(fetchFn), { name: 'console.model', value: ' gpt-next ' }));
		expect(res.status).toBe(201);
		const [, init] = fetchFn.mock.calls.find(([url]) => url === COMMANDS) as unknown as [string, RequestInit];
		expect((JSON.parse(init.body as string) as { data: unknown }).data).toEqual({ Name: 'console.model', Value: 'gpt-next' });
	});

	it("passes the API's own words on a refusal", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(400, { error: { code: 'INVALID_PAYLOAD', message: 'Value: between 1 GiB and 10 TiB.' } }) });
		const res = await setSetting(post(asFetch(fetchFn), { name: 'registry.quota_bytes', value: '5' }));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'Value: between 1 GiB and 10 TiB.' });
	});

	it('says a set it could not confirm is to be read again', async () => {
		env.WINDLET_API_URL = API;
		const timedOut = servingApi(API, { [COMMANDS]: () => new Response('', { status: 504 }) });
		expect(await (await setSetting(post(asFetch(timedOut), { name: 'registry.quota_bytes', value: '5' }))).json()).toEqual({ error: SET_UNCONFIRMED, unconfirmed: true });
		const unsettled = servingApi(API, { [COMMANDS]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Not showing yet.' } }) });
		const res = await setSetting(post(asFetch(unsettled), { name: 'registry.quota_bytes', value: '5' }));
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: 'Not showing yet.', unconfirmed: true });
	});

	it("says in MOCK_MODE that an account's own values are the API's alone, and reads the platform's for a blank account", async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn() as unknown as typeof fetch;
		const asked = (await (await readSettings(eventFor(fetchFn, undefined, true, '/settings?account=acct-1'))).json()) as { settings: unknown[]; account: unknown; refused: string };
		expect(asked).toMatchObject({ account: null, refused: "An account's own values are read and set against the Windlet API, not in mock mode." });
		expect(asked.settings.length).toBeGreaterThan(0);
		const blank = (await (await readSettings(eventFor(fetchFn, undefined, true, '/settings?account=%20%20'))).json()) as Record<string, unknown>;
		expect(blank).not.toHaveProperty('account');
		expect(blank).not.toHaveProperty('refused');
	});

	it('sets the fixture in MOCK_MODE without the API, within its bounds, as the caller', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		expect((await setSetting(post(fetchFn as unknown as typeof fetch, { name: 'registry.quota_bytes', value: '5' }))).status).toBe(400);
		expect((await setSetting(post(fetchFn as unknown as typeof fetch, { name: 'registry.quota_bytes', value: String(100 * GIB) }))).status).toBe(201);
		const read = (await (await readSettings(eventFor(fetchFn as unknown as typeof fetch))).json()) as { settings: { value: number; is_default: boolean; set_by_you: boolean }[] };
		expect(read.settings[0]).toMatchObject({ value: 100 * GIB, is_default: false, set_by_you: true });
		expect(fetchFn).not.toHaveBeenCalled();
	});
});
