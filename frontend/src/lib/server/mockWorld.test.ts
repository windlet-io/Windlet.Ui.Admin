import { describe, expect, it } from 'vitest';
import { applyAdminEvent, foldFleet, freshFleetLive } from '#lib/adminEvents.js';
import { MIG_INSTANCES, MOCK_BUILD, MOCK_NODE_IDS, MOCK_ORDERS } from '#lib/mockFixtures.js';
import { buildTimeline } from '#lib/mockTimeline.js';
import { isCompute } from '#lib/fleetView.js';
import { mockFleetAt, mockFleetNodeAt, mockOffers } from './mockWorld';

const T0 = Date.parse('2026-10-26T12:00:00Z');
const at = (seconds: number) => T0 + seconds * 1000;

const node = (seconds: number, id: string) => mockFleetAt(T0, at(seconds)).nodes.find((n) => n.node_id === id);

describe('the mock fleet as the API would read it at a moment of the script', () => {
	it('is the fixtures before anything has happened', () => {
		const nodes = mockFleetAt(T0, at(0)).nodes;
		expect(nodes.map((n) => n.node_id)).toEqual([MOCK_NODE_IDS.mig, MOCK_NODE_IDS.rtx5090, MOCK_NODE_IDS.rtx4090, MOCK_NODE_IDS.rtx3090]);
		expect(node(0, MOCK_NODE_IDS.mig)?.orders.map((o) => o.order)).toEqual([MOCK_ORDERS.onLarge, MOCK_ORDERS.onSmall, MOCK_ORDERS.placed]);
	});

	it('has an order off its node once it ended, and the job ended on the node page', () => {
		const mig = node(31, MOCK_NODE_IDS.mig);
		expect(mig?.orders.map((o) => o.order)).toEqual([MOCK_ORDERS.onSmall, MOCK_ORDERS.placed, 'o-9102']);
		const job = mockFleetNodeAt(MOCK_NODE_IDS.mig, T0, at(31))?.jobs.find((j) => j.order === MOCK_ORDERS.onLarge);
		expect(job).toMatchObject({ phase: 'ended', outcome: 'finished' });
	});

	it('has a placed order queued, pulling, then running, and its device as the node reports it: busy once it started, not before', () => {
		const phase = (seconds: number) => node(seconds, MOCK_NODE_IDS.mig)?.orders.find((o) => o.order === MOCK_ORDERS.placed)?.phase;
		expect([phase(10), phase(16), phase(19)]).toEqual(['queued', 'pulling', 'running']);
		const medium = (seconds: number) => node(seconds, MOCK_NODE_IDS.mig)?.devices.find((d) => d.id === MIG_INSTANCES.medium)?.availability?.state;
		expect([0, 10, 16, 17, 19, 31].map(medium)).toEqual(['free', 'free', 'free', 'free', 'busy', 'busy']);
		expect(mockFleetNodeAt(MOCK_NODE_IDS.mig, T0, at(10))?.jobs.find((j) => j.order === MOCK_ORDERS.placed)).toMatchObject({ phase: 'queued', started_at: null });
		expect(mockFleetNodeAt(MOCK_NODE_IDS.mig, T0, at(19))?.jobs.find((j) => j.order === MOCK_ORDERS.placed)).toMatchObject({ phase: 'running' });
	});

	it('reports a device free after its order ended and busy after another started on it', () => {
		const state = (seconds: number, id: string, device: string) => node(seconds, id)?.devices.find((d) => d.id === device)?.availability?.state;
		expect([0, 29, 31].map((s) => state(s, MOCK_NODE_IDS.mig, MIG_INSTANCES.large))).toEqual(['busy', 'busy', 'free']);
		expect([0, 20, 39, 41].map((s) => state(s, MOCK_NODE_IDS.rtx5090, 'gpu-0'))).toEqual(['free', 'busy', 'busy', 'free']);
		expect([0, 27, 29, 54, 56].map((s) => state(s, MOCK_NODE_IDS.mig, MIG_INSTANCES.smallTwo))).toEqual(['free', 'free', 'busy', 'busy', 'free']);
		expect(state(31, MOCK_NODE_IDS.mig, MIG_INSTANCES.smallOne)).toBe('busy');
	});

	it('reports a busy device with the readings of one that works, and a free one with those of one that idles', () => {
		const device = (seconds: number, id: string, device: string) => node(seconds, id)?.devices.find((d) => d.id === device);
		const busy = device(20, MOCK_NODE_IDS.rtx5090, 'gpu-0')!;
		expect(busy.availability?.state).toBe('busy');
		expect(busy).toMatchObject({ utilisation_pct: 80, temperature_c: 58, power_w: 310 });
		expect(busy.memory.free_bytes).toBeLessThan(busy.memory.total_bytes);
		const free = device(41, MOCK_NODE_IDS.rtx5090, 'gpu-0')!;
		expect(free.availability?.state).toBe('free');
		expect(free).toMatchObject({ utilisation_pct: 0, temperature_c: 36, power_w: 24 });
		expect(free.memory.free_bytes).toBe(free.memory.total_bytes);
	});

	it('reports a MIG instance by its memory alone, busy or free', () => {
		const busy = node(19, MOCK_NODE_IDS.mig)?.devices.find((d) => d.id === MIG_INSTANCES.medium)!;
		expect(busy.availability?.state).toBe('busy');
		expect(busy.memory.free_bytes).toBeLessThan(busy.memory.total_bytes);
		const free = node(31, MOCK_NODE_IDS.mig)?.devices.find((d) => d.id === MIG_INSTANCES.large)!;
		expect(free.availability?.state).toBe('free');
		expect(free.memory.free_bytes).toBe(free.memory.total_bytes);
		for (const d of [busy, free]) expect([d.utilisation_pct, d.temperature_c, d.power_w]).toEqual([null, null, null]);
	});

	it('leaves the devices of a node lost as it last reported them, though its order ended', () => {
		expect(node(100, MOCK_NODE_IDS.rtx4090)).toMatchObject({ state: 'lost', orders: [] });
		expect(node(100, MOCK_NODE_IDS.rtx4090)?.devices[0]?.availability?.state).toBe('busy');
	});

	it('shows a node that enrolled with its devices once it is up, and a page for it', () => {
		expect(node(8, MOCK_NODE_IDS.enrolling)).toMatchObject({ state: 'registered', devices: [], build: null });
		const up = node(13, MOCK_NODE_IDS.enrolling);
		expect(up?.state).toBe('up');
		expect(up?.devices.map((d) => d.name)).toContain('NVIDIA RTX A6000');
		expect(up?.observed_at).not.toBeNull();
		expect(up?.build).toBe(MOCK_BUILD);
		expect(mockFleetNodeAt(MOCK_NODE_IDS.enrolling, T0, at(13))?.key?.label).toBe('fleet-a6000-2');
		expect(mockFleetNodeAt(MOCK_NODE_IDS.enrolling, T0, at(0))).toBeNull();
	});

	it('has the hosted node lost with its order lost, and the other lost node still lost', () => {
		expect(node(100, MOCK_NODE_IDS.rtx4090)).toMatchObject({ state: 'lost', orders: [] });
		expect(mockFleetNodeAt(MOCK_NODE_IDS.rtx4090, T0, at(100))?.jobs.find((j) => j.order === MOCK_ORDERS.onHosted)).toMatchObject({ outcome: 'lost' });
		expect(node(100, MOCK_NODE_IDS.rtx3090)).toMatchObject({ state: 'lost', build: null });
		expect(node(0, MOCK_NODE_IDS.mig)?.build).toBe(MOCK_BUILD);
	});

	it('serves each node page with a truncation flag that is false, the fixtures having a few jobs', () => {
		for (const id of [MOCK_NODE_IDS.mig, MOCK_NODE_IDS.rtx5090, MOCK_NODE_IDS.rtx4090, MOCK_NODE_IDS.rtx3090]) expect(mockFleetNodeAt(id, T0, at(0))?.jobs_truncated).toBe(false);
	});

	it('is what the stream tells after an earlier reading lays onto it: a page reading at one moment and folding the facts after equals a read at the later moment', () => {
		const state = (nodes: ReturnType<typeof mockFleetAt>['nodes']) => nodes.map((n) => ({ id: n.node_id, state: n.state, orders: n.orders.map((o) => [o.order, o.phase]) }));
		const windows: [number, number][] = [
			[0, 100],
			[10, 60],
			[25, 75]
		];
		for (const [from, to] of windows) {
			const later = buildTimeline(T0).filter((s) => s.at > from * 1000 && s.at <= to * 1000);
			const live = later.reduce((l, s) => applyAdminEvent(l, s.event), freshFleetLive());
			const folded = foldFleet(mockFleetAt(T0, at(from)).nodes, live, 0);
			expect(state(folded)).toEqual(state(mockFleetAt(T0, at(to)).nodes));
		}
	});
	it('counts the cards of get-offers on the nodes open and up alone, so the closed node never counts and the hosted one drops out once it is lost', () => {
		const counted = (seconds: number) => {
			const offers = mockOffers(T0, at(seconds));
			return offers.offers.reduce((sum, o) => sum + o.cards, 0) + offers.unsold.reduce((sum, u) => sum + u.cards, 0);
		};
		const placeable = (seconds: number) =>
			mockFleetAt(T0, at(seconds))
				.nodes.filter((n) => n.on_market && n.state === 'up')
				.reduce((sum, n) => sum + n.devices.filter(isCompute).length, 0);
		const hosted = node(0, MOCK_NODE_IDS.rtx4090)?.devices.filter(isCompute).length ?? 0;
		expect(hosted).toBeGreaterThan(0);
		expect(counted(0)).toBe(placeable(0));
		expect(counted(60)).toBe(placeable(60));
		expect(counted(80)).toBe(placeable(80));
		expect(counted(60) - counted(80)).toBe(hosted);
	});
});
