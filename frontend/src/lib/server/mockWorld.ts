import { applyAdminEvent, freshFleetLive, foldFleet, foldJobs, NODE_LOST_REASON, type FleetLive } from '#lib/adminEvents.js';
import type { Device, DeviceSizes, FleetNode, FleetNodeDetail, FleetNodes, MenuOffer, OffersAnswer, SetFilter, SetOffer, SetOffersData } from '#lib/apiTypes.js';
import { isCompute } from '#lib/fleetView.js';
import { accepts, GIB, hourRange, problems } from '#lib/menuView.js';
import { MOCK_BUILD, MOCK_CURRENCY, MOCK_FILTERS, MOCK_NODE_IDS, MOCK_OFFERS, mockDevices, mockFleet, mockFleetNodeDetail, reportedAs, type MockNodeKey } from '#lib/mockFixtures.js';
import { buildTimeline } from '#lib/mockTimeline.js';

export const MOCK_T0 = Date.now();

function happened(t0: number, now: number): FleetLive {
	const elapsed = now - t0;
	return buildTimeline(t0)
		.filter((step) => step.at <= elapsed)
		.reduce((live, step) => applyAdminEvent(live, step.event), freshFleetLive());
}

function keyOf(node: FleetNode): MockNodeKey | undefined {
	return (Object.keys(MOCK_NODE_IDS) as MockNodeKey[]).find((k) => MOCK_NODE_IDS[k] === node.node_id);
}

const ENDS = new Set(['JobFinished', 'JobFailed', 'JobStopped']);

function reported(node: FleetNode, base: FleetNode | undefined, devices: Device[], live: FleetLive): Device[] {
	const deviceOf = new Map<string, string>();
	for (const o of base?.orders ?? []) if (o.device) deviceOf.set(o.order, o.device);
	const state = new Map<string, 'busy' | 'free'>();
	for (const fact of live.facts) {
		if (!('node_id' in fact) || fact.node_id !== node.node_id || !('order' in fact)) continue;
		if ((fact.type === 'JobPlaced' || fact.type === 'JobStarted') && fact.device) deviceOf.set(fact.order, fact.device);
		const device = deviceOf.get(fact.order);
		if (!device) continue;
		if (fact.type === 'JobStarted') state.set(device, 'busy');
		else if (ENDS.has(fact.type) && !('reason' in fact && fact.reason === NODE_LOST_REASON)) state.set(device, 'free');
	}
	return devices.map((d) => {
		const held = state.get(d.id);
		if (!held) return d;
		return reportedAs(d, held);
	});
}

function settled(node: FleetNode, base: FleetNode | undefined, live: FleetLive, now: number): FleetNode {
	const key = keyOf(node);
	const arrived = node.devices.length === 0 && node.state !== 'registered' && key !== undefined;
	const devices = arrived ? mockDevices(key) : node.devices;
	return {
		...node,
		devices: reported(node, base, devices, live),
		sizes: sizesOf(devices),
		driver: node.driver ?? (arrived ? '580.95' : null),
		build: node.build ?? (arrived ? MOCK_BUILD : null),
		observed_at: node.observed_at ?? (arrived ? new Date(now).toISOString() : null)
	};
}

export function mockFleetAt(t0 = MOCK_T0, now = Date.now()): FleetNodes {
	const live = happened(t0, now);
	const base = mockFleet(now);
	return { nodes: foldFleet(base, live, 0).map((n) => settled(n, base.find((b) => b.node_id === n.node_id), live, now)) };
}

export function mockFleetNodeAt(id: string, t0 = MOCK_T0, now = Date.now()): FleetNodeDetail | null {
	const node = mockFleetAt(t0, now).nodes.find((n) => n.node_id === id);
	if (!node) return null;
	const live = happened(t0, now);
	const base = mockFleetNodeDetail(id, now);
	const jobs = foldJobs(base?.jobs ?? [], live, id, 0);
	const key = base?.key ?? { label: node.name, created_at: node.registered_at, last_used_at: node.observed_at, revoked_at: null };
	return { node, jobs, jobs_truncated: base?.jobs_truncated ?? false, key: { ...key, last_used_at: node.observed_at ?? key.last_used_at } };
}

interface ListSet<T> {
	list: T[];
	by: string;
	at: string;
}

let offersSet: ListSet<SetOffer> | null = null;
let filtersSet: ListSet<SetFilter> | null = null;

export function forgetMockOffers(): void {
	offersSet = null;
	filtersSet = null;
}

const heldOffers = () => offersSet?.list ?? MOCK_OFFERS;
const heldFilters = () => filtersSet?.list ?? MOCK_FILTERS;
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function offerNaming(name: string, offers: SetOffer[]): SetOffer | undefined {
	return offers.find((o) => o.DeviceNames.some((n) => sameName(n, name)));
}

function sizesOf(devices: Device[]): DeviceSizes[] {
	return devices.filter(isCompute).map((d) => ({ device: d.id, device_name: d.name.trim() || null, offer: offerNaming(d.name, heldOffers())?.Id ?? null }));
}

function titleOf(o: SetOffer): string {
	const api = o.ComputeApi === 'cuda' ? 'CUDA' : 'ROCm';
	return `${o.Model} · ${Math.floor((o.MemoryBytes + GIB / 2) / GIB)} GB · ${api}${o.ComputeVersion ? ` ${o.ComputeVersion}` : ''}`;
}

const perHour = (perSecond: number) => Math.round(perSecond * 3600 * 1_000_000) / 1_000_000;

export function mockOffers(t0 = MOCK_T0, now = Date.now()): OffersAnswer {
	const names = mockFleetAt(t0, now)
		.nodes.filter((n) => n.on_market && n.state === 'up')
		.flatMap((n) => n.devices.filter(isCompute).map((d) => d.name.trim()));
	const offers = heldOffers();
	const unsold = new Map<string, number>();
	for (const name of names) if (!offerNaming(name, offers)) unsold.set(name, (unsold.get(name) ?? 0) + 1);
	return {
		currency: MOCK_CURRENCY,
		offers: offers.map(
			(o): MenuOffer => ({
				id: o.Id,
				model: o.Model,
				title: titleOf(o),
				description: o.Description ?? null,
				device_names: o.DeviceNames,
				memory_bytes: o.MemoryBytes,
				compute: { api: o.ComputeApi, version: o.ComputeVersion ?? null },
				host_memory_bytes: o.HostMemoryBytes ?? null,
				disk_bytes: o.DiskBytes ?? null,
				price_per_second: o.PricePerSecond,
				price_per_hour: perHour(o.PricePerSecond),
				cards: names.filter((n) => o.DeviceNames.some((d) => sameName(d, n))).length
			})
		),
		filters: heldFilters().map((f) => {
			const taken = accepts(f, offers);
			const range = hourRange(taken) ?? { low: 0, high: 0 };
			const low = taken.length ? Math.min(...taken.map((o) => o.PricePerSecond)) : 0;
			const high = taken.length ? Math.max(...taken.map((o) => o.PricePerSecond)) : 0;
			return {
				id: f.Id,
				description: f.Description ?? null,
				memory_bytes: f.MemoryBytes,
				compute: { api: f.ComputeApi, version: f.ComputeVersion ?? null },
				host_memory_bytes: f.HostMemoryBytes ?? null,
				disk_bytes: f.DiskBytes ?? null,
				offers: taken.map((o) => o.Id),
				price_per_second: { low, high },
				price_per_hour: range
			};
		}),
		offers_set: offersSet ? { set_by: offersSet.by, set_at: offersSet.at } : null,
		filters_set: filtersSet ? { set_by: filtersSet.by, set_at: filtersSet.at } : null,
		unsold: [...unsold].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([device_name, cards]) => ({ device_name, cards }))
	};
}

export function mockSetOffers(data: SetOffersData, by: string, now = Date.now()): string | null {
	const offers = data.Offers ?? heldOffers();
	const filters = data.Filters ?? heldFilters();
	const found = problems(offers, filters);
	const field = data.Offers ? 'Offers' : 'Filters';
	if (found.length > 0) return `${field}: the menu would not hold: ${found.join('; ')}. Read get-offers and send the lists again.`;
	const at = new Date(now).toISOString();
	if (data.Offers) offersSet = { list: data.Offers, by, at };
	if (data.Filters) filtersSet = { list: data.Filters, by, at };
	return null;
}
