import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MenuOffers, SetOffer } from '#lib/apiTypes.js';
import { MOCK_NODE_IDS, MOCK_OFFERS } from '#lib/mockFixtures.js';
import { MENU_UNCONFIRMED, readMenu, requestedMenu, setMenu } from './menu';
import { forgetMockOffers, mockFleetNodeAt } from './mockWorld';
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
const OFFERS = `${DOOR}/queries/get-offers`;
const COMMANDS = `${DOOR}/commands`;
const GIB = 1024 ** 3;
const ADMIN = '00000000-0000-4000-8000-000000000002';

const ANSWER = {
	currency: 'EUR',
	offers: [
		{
			id: 'rtx-5090',
			model: 'RTX 5090',
			title: 'RTX 5090 · 32 GB · CUDA 12.8',
			description: 'Larger models.',
			device_names: ['NVIDIA GeForce RTX 5090'],
			memory_bytes: 32 * GIB,
			compute: { api: 'cuda', version: '12.8' },
			host_memory_bytes: 28 * GIB,
			disk_bytes: null,
			price_per_second: 0.00019,
			price_per_hour: 0.684,
			cards: 2
		}
	],
	filters: [{ id: 'cuda-32gb', description: null, memory_bytes: 32 * GIB, compute: { api: 'cuda', version: '12' }, host_memory_bytes: null, disk_bytes: null, offers: ['rtx-5090'], price_per_second: { low: 0.00019, high: 0.00019 }, price_per_hour: { low: 0.684, high: 0.684 } }],
	offers_set: { set_by: ADMIN, set_at: '2026-11-05T10:00:00Z' },
	filters_set: null,
	unsold: [{ device_name: 'NVIDIA RTX PRO 6000 Blackwell Workstation Edition', cards: 1 }]
};

const SENT: SetOffer = { Id: 'rtx-5090', Model: 'RTX 5090', DeviceNames: ['NVIDIA GeForce RTX 5090', 'NVIDIA GeForce RTX 5090 D'], MemoryBytes: 32 * GIB, ComputeApi: 'cuda', ComputeVersion: '12.8', HostMemoryBytes: 28 * GIB, PricePerSecond: 0.00019 };

function eventFor(fetchFn: typeof fetch, init?: { method: string; body?: unknown }, isAuthenticated = true): RequestEvent {
	const url = new URL('https://admin.windlet.example/menu');
	const request = init ? new Request(url, { method: init.method, body: init.body === undefined ? undefined : JSON.stringify(init.body) }) : new Request(url);
	return { locals: { isAuthenticated, subject: 'mock-admin', userEmail: '' }, url, fetch: fetchFn, cookies: { get: () => 'jwt-1' }, request } as unknown as RequestEvent;
}

const post = (fetchFn: typeof fetch, body: unknown, isAuthenticated = true) => eventFor(fetchFn, { method: 'POST', body }, isAuthenticated);

afterEach(() => {
	forgetSurfaces();
	forgetMockOffers();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('reading the menu', () => {
	it('runs get-offers under the session and says when a list was set, never by whom', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [OFFERS]: () => answer(200, ANSWER) });
		const res = await readMenu(eventFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		const text = await res.text();
		const menu = JSON.parse(text) as MenuOffers;
		expect(menu).toMatchObject({ currency: 'EUR', offers_set_at: '2026-11-05T10:00:00Z', filters_set_at: null, unsold: ANSWER.unsold });
		expect(menu.offers[0]).toEqual(ANSWER.offers[0]);
		expect(menu.filters[0]).toEqual(ANSWER.filters[0]);
		expect(text).not.toContain(ADMIN);
		const [, init] = fetchFn.mock.calls.find(([url]) => url === OFFERS) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
	});

	it('refuses an anonymous visitor before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		expect((await readMenu(eventFor(asFetch(fetchFn), undefined, false))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('saving the menu', () => {
	it('sends set-offers with the lists as typed, the administrator left to the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-1', correlationId: 'platform-001' }) });
		const res = await setMenu(post(asFetch(fetchFn), { Offers: [SENT], Filters: [] }));
		expect(res.status).toBe(201);
		const [, init] = fetchFn.mock.calls.find(([url]) => url === COMMANDS) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
		const sent = JSON.parse(init.body as string) as { type: string; dataschema: string; data: unknown };
		expect(sent.type).toBe('SetOffers');
		expect(sent.dataschema).toBe('set-offers/1.0');
		expect(sent.data).toEqual({ Offers: [SENT], Filters: [] });
	});

	it("passes on the offers set-offers' answer names as no longer in a filter they were in", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(201, { id: 'e-1', correlationId: 'platform-001', answer: { dropped: [{ offer: 'rtx-5090', filter: 'cuda-32gb' }], note: 'x' } }) });
		const res = await setMenu(post(asFetch(fetchFn), { Offers: [SENT] }));
		expect(res.status).toBe(201);
		expect((await res.json()).dropped).toEqual([{ offer: 'rtx-5090', filter: 'cuda-32gb' }]);
	});

	it('refuses a body set-offers cannot take before reaching the API', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API);
		for (const body of [
			null,
			{},
			{ Offers: [] },
			{ Offers: [SENT], Other: 1 },
			{ Offers: [{ ...SENT, DeviceNames: [] }] },
			{ Offers: [{ ...SENT, ComputeApi: 'metal' }] },
			{ Offers: [{ ...SENT, PricePerSecond: 2 }] },
			{ Offers: [{ ...SENT, MemoryBytes: 1.5 }] },
			{ Offers: [{ ...SENT, Speed: 1 }] },
			{ Filters: [{ Id: 'x', MemoryBytes: 1, ComputeApi: 'cuda', HostMemoryBytes: -1 }] },
			{ Offers: Array.from({ length: 65 }, () => SENT) }
		]) {
			expect((await setMenu(post(asFetch(fetchFn), body))).status).toBe(400);
		}
		expect((await setMenu(post(asFetch(fetchFn), { Offers: [SENT] }, false))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
		expect(requestedMenu({ Filters: [] })).toEqual({ Filters: [] });
	});

	it("passes the API's own words on a refusal", async () => {
		env.WINDLET_API_URL = API;
		const words = "Offers: the menu would not hold: device 'NVIDIA GeForce RTX 5090' is named by offers rtx-5090, rtx-5090-d. Read get-offers and send the lists again.";
		const fetchFn = servingApi(API, { [COMMANDS]: () => answer(400, { error: { code: 'INVALID_PAYLOAD', message: words } }) });
		const res = await setMenu(post(asFetch(fetchFn), { Offers: [SENT] }));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: words });
	});

	it('says a save it could not confirm is to be read again', async () => {
		env.WINDLET_API_URL = API;
		const timedOut = servingApi(API, { [COMMANDS]: () => new Response('', { status: 504 }) });
		expect(await (await setMenu(post(asFetch(timedOut), { Offers: [SENT] }))).json()).toEqual({ error: MENU_UNCONFIRMED, unconfirmed: true });
	});

	it("says a save the API answered 503 with its words is to be read again, in those words", async () => {
		env.WINDLET_API_URL = API;
		const words = 'The new menu is not confirmed yet; read get-offers, and send it again if it does not show.';
		const busy = servingApi(API, { [COMMANDS]: () => answer(503, { error: { code: 'UNAVAILABLE', message: words } }) });
		const res = await setMenu(post(asFetch(busy), { Offers: [SENT] }));
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: words, unconfirmed: true });
	});

	it('in MOCK_MODE sets the lists, refuses what the API would, and sells a card under the offer that now names it', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn() as unknown as typeof fetch;
		const read = async () => (await (await readMenu(eventFor(fetchFn))).json()) as MenuOffers;
		const before = await read();
		expect(before.offers.map((o) => o.id)).toEqual(MOCK_OFFERS.map((o) => o.Id));
		expect(before.offers_set_at).toBeNull();
		const unsold = before.unsold.map((u) => u.device_name);
		expect(unsold).toContain('NVIDIA A100-SXM4-80GB MIG 3g.40gb');
		const mig = () => mockFleetNodeAt(MOCK_NODE_IDS.mig)?.node.sizes?.find((s) => s.device_name === 'NVIDIA A100-SXM4-80GB MIG 3g.40gb');
		expect(mig()?.offer).toBeNull();
		const offers = MOCK_OFFERS.map((o) => (o.Id === 'a100-80gb' ? { ...o, DeviceNames: [...o.DeviceNames, 'NVIDIA A100-SXM4-80GB MIG 3g.40gb'] } : o));
		const refused = await setMenu(post(fetchFn, { Offers: offers.map((o) => ({ ...o, DeviceNames: ['NVIDIA GeForce RTX 5090'] })) }));
		expect(refused.status).toBe(400);
		expect(((await refused.json()) as { error: string }).error).toContain("device 'NVIDIA GeForce RTX 5090' is named by offers");
		expect((await setMenu(post(fetchFn, { Offers: offers }))).status).toBe(201);
		const after = await read();
		expect(after.offers_set_at).not.toBeNull();
		expect(after.unsold.map((u) => u.device_name)).not.toContain('NVIDIA A100-SXM4-80GB MIG 3g.40gb');
		expect(mig()?.offer).toBe('a100-80gb');
	});
});
