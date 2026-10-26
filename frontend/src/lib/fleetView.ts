import { NODE_PROGRESS_TYPES, type AdminFact } from './adminEvents';
import type { Device, FleetNode, FleetOrder, FleetOwner, JobPhase, NodeState, NodeStatus } from './apiTypes';
import { formatLocale } from './format';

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

export const NODE_STATUS_LABEL: Record<NodeStatus, string> = {
	onboarding: 'Onboarding',
	onboarded: 'Onboarded, not open',
	open: 'Open',
	closed: 'Closed',
	retired: 'Retired'
};

export function marketLabel(node: Pick<FleetNode, 'status'>): string {
	return node.status === null ? 'On the market' : NODE_STATUS_LABEL[node.status];
}

export function marketNote(node: Pick<FleetNode, 'on_market'>): string {
	return node.on_market ? 'takes new orders' : 'takes no new orders';
}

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

export const JOBS_LIMIT = 200;

export function jobsNote(detail: { jobs_truncated: boolean }): string | null {
	return detail.jobs_truncated ? `Showing every live job and the newest ${JOBS_LIMIT}; older ended jobs are left out` : null;
}

export const NOT_KNOWN_WHILE_LOST = 'not known while the node is lost';

export interface KnownWhileUp {
	occupancy: Occupancy;
	orders: FleetOrder[];
}

export function knownWhileUp(node: FleetNode): KnownWhileUp | null {
	return node.state === 'lost' ? null : { occupancy: occupancy(node.devices), orders: node.orders };
}

export function reportedAt(observedAt: string | null, locale = formatLocale()): string | null {
	if (!observedAt) return null;
	return `reported ${new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(observedAt))}`;
}

export function lastSeen(node: Pick<FleetNode, 'state' | 'observed_at'>, now: number, locale?: string): string {
	if (node.state === 'up') {
		const reported = reportedAt(node.observed_at, locale);
		return reported ? `live · ${reported}` : 'live';
	}
	if (node.state === 'registered' && node.observed_at === null) return 'not heard yet';
	return `seen ${seenAgo(node.observed_at, now)}`;
}

export function readingsCaption(node: Pick<FleetNode, 'state' | 'observed_at' | 'devices'>, now: number, locale?: string): string | null {
	if (node.state === 'lost') return `last reported ${seenAgo(node.observed_at, now)}`;
	return node.devices.length === 0 ? null : reportedAt(node.observed_at, locale);
}

const PHASE_LABEL: Record<JobPhase, string> = { queued: 'Placed', pulling: 'Pulling', running: 'Running', ended: 'Ended' };

export function phaseLabel(phase: JobPhase): string {
	return PHASE_LABEL[phase];
}

export interface OrderCounts {
	running: number;
	waiting: number;
}

export function orderCounts(orders: FleetOrder[]): OrderCounts {
	const running = orders.filter((o) => o.phase === 'running').length;
	return { running, waiting: orders.length - running };
}

export function waitingNote(counts: OrderCounts, otherwise: string): string {
	return counts.waiting > 0 ? `${counts.waiting} placed or pulling` : otherwise;
}

const FLEET_FACTS: ReadonlySet<string> = new Set(['JobQueued', 'JobPlaced', 'NodeRegistered', 'NodeStateChanged', 'NodeStatusChanged', ...NODE_PROGRESS_TYPES]);

export function touchesFleet(fact: AdminFact): boolean {
	return FLEET_FACTS.has(fact.type);
}

export function touchesNode(fact: AdminFact, nodeId: string): boolean {
	return 'node_id' in fact && fact.node_id === nodeId;
}

export function fleetTotals(nodes: FleetNode[]): { nodes: number; up: number; lost: number; busy: number; free: number; running: number; waiting: number } {
	return nodes.reduce(
		(t, n) => {
			const known = knownWhileUp(n);
			const counts = orderCounts(known?.orders ?? []);
			return {
				nodes: t.nodes + 1,
				up: t.up + (n.state === 'up' ? 1 : 0),
				lost: t.lost + (n.state === 'lost' ? 1 : 0),
				busy: t.busy + (known?.occupancy.busy ?? 0),
				free: t.free + (known?.occupancy.free ?? 0),
				running: t.running + counts.running,
				waiting: t.waiting + counts.waiting
			};
		},
		{ nodes: 0, up: 0, lost: 0, busy: 0, free: 0, running: 0, waiting: 0 }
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
