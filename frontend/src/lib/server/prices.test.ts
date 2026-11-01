import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostingAccounts, readPrices, requestedPrice, setPrice } from './prices';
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
const COMMANDS = `${DOOR}/commands`;

const SETTING = (name: string, value: number) => ({ name, label: name, description: '', type: 'integer', unit: 'x', value, default: value, minimum: 0, maximum: 1000, is_default: true, set_by: null, set_by_self: false, set_at: null });
const HOSTED = (account: string) => ({ node_id: account, name: account, owner: { kind: 'hosted', account } });

function eventFor(fetchFn: typeof fetch, url: string, body?: unknown): RequestEvent {
	const at = new URL(`https://admin.windlet.example${url}`);
	return {
		locals: { isAuthenticated: true, subject: 'mock-admin', userEmail: '' },
		url: at,
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(at, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) })
	} as unknown as RequestEvent;
}

afterEach(() => {
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('reading the prices', () => {
	it('serves only the price settings, the currency and the accounts that host a node', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, {
			[`${DOOR}/queries/get-platform-settings`]: () => answer(200, { settings: [SETTING('registry.quota_bytes', 1), SETTING('price.small.datacenter.base', 2)] }),
			[`${DOOR}/queries/get-menu`]: () => answer(200, { currency: 'EUR' }),
			[`${DOOR}/queries/get-fleet`]: () => answer(200, { nodes: [HOSTED('acct-1'), { node_id: 'f', name: 'f', owner: { kind: 'fleet' } }] })
		});
		const res = await readPrices(eventFor(asFetch(fetchFn), '/prices'));
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.currency).toBe('EUR');
		expect(body.amounts.map((a: { name: string }) => a.name)).toEqual(['price.small.datacenter.base']);
		expect(body.accounts).toEqual(['acct-1']);
		expect(body.account).toBeNull();
	});

	it('refuses an account that cannot be an id before asking the API', async () => {
		const res = await readPrices(eventFor(asFetch(servingApi(API, {})), '/prices?account=two%20words'));
		expect(res.status).toBe(400);
	});

	it('keeps the page when the API refuses the account, and says why', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, {
			[`${DOOR}/queries/get-platform-settings`]: () => answer(200, { settings: [SETTING('price.small.datacenter.base', 2)] }),
			[`${DOOR}/queries/get-menu`]: () => answer(200, { currency: 'EUR' }),
			[`${DOOR}/queries/get-fleet`]: () => answer(200, { nodes: [] }),
			[`${DOOR}/queries/get-account-prices?account=fleet-001`]: () => answer(400, { error: { code: 'INVALID_PARAMETER', message: 'account: the fleet takes none.' } })
		});
		const res = await readPrices(eventFor(asFetch(fetchFn), '/prices?account=fleet-001'));
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.account).toBeNull();
		expect(body.refused).toContain('fleet');
		expect(body.amounts).toHaveLength(1);
	});

	it('lists each hosting account once', () => {
		expect(hostingAccounts({ nodes: [HOSTED('b'), HOSTED('a'), HOSTED('b')] } as never)).toEqual(['a', 'b']);
	});
});

describe('setting a price', () => {
	it('takes a whole number for a global amount and default only for an account', () => {
		expect(requestedPrice({ name: 'price.small.datacenter.base', value: '72000' })).toEqual({ name: 'price.small.datacenter.base', value: '72000', account: null });
		expect(requestedPrice({ name: 'price.small.datacenter.base', value: 'default' })).toBeNull();
		expect(requestedPrice({ name: 'price.small.datacenter.base', value: 'default', account: 'a' })).toEqual({ name: 'price.small.datacenter.base', value: 'default', account: 'a' });
		expect(requestedPrice({ name: 'registry.quota_bytes', value: '1' })).toBeNull();
		expect(requestedPrice({ name: 'price.small.datacenter.base', value: '1', account: 'two words' })).toBeNull();
	});

	it('sends set-account-price for an account and set-platform-setting without one', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'c', correlationId: 'x' }) });
		expect((await setPrice(eventFor(asFetch(fetchFn), '/prices', { name: 'price.small.consumer.base', value: '20000', account: 'acct-1' }))).status).toBe(201);
		expect((await setPrice(eventFor(asFetch(fetchFn), '/prices', { name: 'price.small.datacenter.base', value: '72000' }))).status).toBe(201);
		const sent = fetchFn.mock.calls.filter(([url]) => url === COMMANDS).map((call) => JSON.parse((call as unknown as [string, RequestInit])[1].body as string) as { dataschema: string; data: unknown });
		expect(sent.map((c) => c.dataschema)).toEqual(['set-account-price/1.0', 'set-platform-setting/1.0']);
		expect(sent[0]?.data).toMatchObject({ TenantId: 'acct-1', Name: 'price.small.consumer.base', Value: '20000' });
		expect(sent[1]?.data).toMatchObject({ Name: 'price.small.datacenter.base', Value: '72000' });
	});
});
