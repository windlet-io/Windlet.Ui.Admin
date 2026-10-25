import { applyAdminEvent, freshFleetLive, foldFleet, foldJobs, type FleetLive } from '#lib/adminEvents.js';
import type { Device, FleetNode, FleetNodeDetail, FleetNodes } from '#lib/apiTypes.js';
import { MOCK_NODE_IDS, mockDevices, mockFleet, mockFleetNodeDetail, type MockNodeKey } from '#lib/mockFixtures.js';
import { isCompute } from '#lib/fleetView.js';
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

function holding(node: FleetNode): Device[] {
	return node.devices.map((d) => {
		if (!isCompute(d)) return d;
		const held = node.orders.some((o) => o.device === d.id);
		return { ...d, availability: held ? { state: 'busy', reason: 'running a workload' } : { state: 'free' }, utilisation_pct: d.slicing === 'mig' ? null : held ? 80 : 0 };
	});
}

function settled(node: FleetNode, now: number): FleetNode {
	const key = keyOf(node);
	const arrived = node.devices.length === 0 && node.state !== 'registered' && key !== undefined;
	const devices = arrived ? mockDevices(key) : node.devices;
	return {
		...node,
		devices: holding({ ...node, devices }),
		driver: node.driver ?? (arrived ? '580.95' : null),
		observed_at: node.observed_at ?? (arrived ? new Date(now).toISOString() : null)
	};
}

export function mockFleetAt(t0 = MOCK_T0, now = Date.now()): FleetNodes {
	const live = happened(t0, now);
	return { nodes: foldFleet(mockFleet(now), live, 0).map((n) => settled(n, now)) };
}

export function mockFleetNodeAt(id: string, t0 = MOCK_T0, now = Date.now()): FleetNodeDetail | null {
	const node = mockFleetAt(t0, now).nodes.find((n) => n.node_id === id);
	if (!node) return null;
	const live = happened(t0, now);
	const base = mockFleetNodeDetail(id, now);
	const jobs = foldJobs(base?.jobs ?? [], live, id, 0);
	const key = base?.key ?? { label: node.name, created_at: node.registered_at, last_used_at: node.observed_at, revoked_at: null };
	return { node, jobs, key: { ...key, last_used_at: node.observed_at ?? key.last_used_at } };
}
