import type { Device, FleetNode, FleetOwner, NodeState } from './apiTypes';

export const NODE_STATE_LABEL: Record<NodeState, string> = {
	registered: 'Registered',
	up: 'Up',
	lost: 'Lost'
};

export const NODE_STATE_TONE: Record<NodeState, 'success' | 'warning' | 'danger'> = {
	registered: 'warning',
	up: 'success',
	lost: 'danger'
};

const STATE_RANK: Record<NodeState, number> = { lost: 0, registered: 1, up: 2 };

export function ownerLabel(owner: FleetOwner): string {
	return owner.kind === 'fleet' ? 'Fleet' : 'Hosted';
}

export function ownerAccount(owner: FleetOwner): string | null {
	return owner.kind === 'hosted' ? owner.account : null;
}

export function sortNodes(nodes: FleetNode[]): FleetNode[] {
	return [...nodes].sort(
		(a, b) =>
			STATE_RANK[a.state] - STATE_RANK[b.state] ||
			Number(b.owner.kind === 'fleet') - Number(a.owner.kind === 'fleet') ||
			(a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
			(a.node_id < b.node_id ? -1 : 1)
	);
}

export function isCompute(device: Device): boolean {
	return device.compute.some((c) => c.api !== 'cpu');
}

export interface DeviceCard {
	key: string;
	name: string;
	kind: 'card' | 'mig' | 'host';
	devices: Device[];
}

const MIG_SUFFIX = / MIG \S+$/;

export function profileOf(device: Device): string {
	return device.name.match(MIG_SUFFIX)?.[0].trim().replace(/^MIG /, '') ?? device.name;
}

export function groupDevices(devices: Device[]): DeviceCard[] {
	const cards: DeviceCard[] = [];
	const split = new Map<string, DeviceCard>();
	for (const device of devices) {
		if (!isCompute(device)) {
			cards.push({ key: device.id, name: device.name, kind: 'host', devices: [device] });
		} else if (device.slicing === 'mig') {
			const name = device.name.replace(MIG_SUFFIX, '');
			const held = split.get(name);
			if (held) held.devices.push(device);
			else {
				const card: DeviceCard = { key: `mig:${name}`, name, kind: 'mig', devices: [device] };
				split.set(name, card);
				cards.push(card);
			}
		} else {
			cards.push({ key: device.id, name: device.name, kind: 'card', devices: [device] });
		}
	}
	return [...cards.filter((c) => c.kind !== 'host'), ...cards.filter((c) => c.kind === 'host')];
}

export function cardMemoryBytes(card: DeviceCard): number {
	return card.devices.reduce((sum, d) => sum + d.memory.total_bytes, 0);
}

export interface Occupancy {
	busy: number;
	free: number;
}

export function occupancy(devices: Device[]): Occupancy {
	const gpus = devices.filter(isCompute);
	const busy = gpus.filter((d) => d.availability?.state === 'busy').length;
	return { busy, free: gpus.length - busy };
}

export function nodeOccupancy(node: FleetNode): Occupancy | null {
	return node.state === 'lost' ? null : occupancy(node.devices);
}

export function runningOrders(node: FleetNode): FleetNode['orders'] {
	return node.state === 'lost' ? [] : node.orders;
}

export function fleetTotals(nodes: FleetNode[]): { nodes: number; up: number; lost: number; busy: number; free: number; orders: number } {
	return nodes.reduce(
		(t, n) => {
			const o = nodeOccupancy(n) ?? { busy: 0, free: 0 };
			return {
				nodes: t.nodes + 1,
				up: t.up + (n.state === 'up' ? 1 : 0),
				lost: t.lost + (n.state === 'lost' ? 1 : 0),
				busy: t.busy + o.busy,
				free: t.free + o.free,
				orders: t.orders + runningOrders(n).length
			};
		},
		{ nodes: 0, up: 0, lost: 0, busy: 0, free: 0, orders: 0 }
	);
}

export function seenAgo(observedAt: string | null, now: number): string {
	if (!observedAt) return 'never';
	const seconds = Math.max(0, Math.floor((now - Date.parse(observedAt)) / 1000));
	if (seconds < 5) return 'just now';
	if (seconds < 60) return `${seconds} s ago`;
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes} min ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 48) return `${hours} h ago`;
	return `${Math.floor(hours / 24)} d ago`;
}

export function elapsedSeconds(startedAt: string | null, endedAt: string | null, now: number): number | null {
	if (!startedAt) return null;
	return Math.max(0, ((endedAt ? Date.parse(endedAt) : now) - Date.parse(startedAt)) / 1000);
}

export function nameOf(nodes: Record<string, string>, id: string): string {
	return nodes[id] ?? id;
}
