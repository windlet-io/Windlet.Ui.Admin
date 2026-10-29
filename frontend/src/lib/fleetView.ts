import { NODE_PROGRESS_TYPES, type AdminFact } from './adminEvents';
import type { Device, FleetNode, FleetOrder, FleetOwner, JobPhase, NodeState, NodeStatus } from './apiTypes';
import { formatLinkSpeed, formatLocale, formatNumber, formatRate, formatTime, shortId } from './format';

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

export function readingText(value: number | null | undefined, unit: string, locale?: string): string {
	return typeof value === 'number' ? `${formatNumber(value, 1, locale)}${unit}` : '—';
}

export function holdOf(deviceId: string, orders: FleetOrder[]): FleetOrder | null {
	return orders.find((o) => o.device === deviceId) ?? null;
}

export function occupancy(devices: Device[], orders: FleetOrder[] = []): Occupancy {
	const gpus = devices.filter(isCompute);
	const busy = gpus.filter((d) => d.availability?.state === 'busy' || holdOf(d.id, orders) !== null).length;
	return { busy, free: gpus.length - busy };
}

export const JOBS_LIMIT = 200;

export function jobsNote(detail: { jobs_truncated: boolean }): string | null {
	return detail.jobs_truncated ? `Showing every live job and the newest ${JOBS_LIMIT}; older ended jobs are left out` : null;
}

export const NOT_KNOWN_WHILE_LOST = 'not known while the node is lost';

export const BUILD_NOT_REPORTED = 'no build reported';

export const SPEED_NOT_REPORTED = 'no speed test reported';

/** The node's link as its Download tile shows it: the rate its speed test measured, then when and its interface's speed. */
export function linkTile(node: Pick<FleetNode, 'download_bytes_per_second' | 'download_measured_at' | 'link_mbps'>, locale = formatLocale()): { value: string; sub: string } {
	const rate = node.download_bytes_per_second;
	const link = typeof node.link_mbps === 'number' ? `link ${formatLinkSpeed(node.link_mbps, locale)}` : null;
	const measured = node.download_measured_at ? `measured ${formatTime(node.download_measured_at, locale)}` : null;
	if (typeof rate !== 'number') return { value: '—', sub: link ? `${SPEED_NOT_REPORTED}, ${link}` : SPEED_NOT_REPORTED };
	return { value: formatRate(rate, locale), sub: [measured, link].filter(Boolean).join(', ') || 'from its speed test' };
}

export interface KnownWhileUp {
	occupancy: Occupancy;
	orders: FleetOrder[];
}

export function knownWhileUp(node: FleetNode): KnownWhileUp | null {
	return node.state === 'lost' ? null : { occupancy: occupancy(node.devices, node.orders), orders: node.orders };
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

export const OWNER_FILTERS = ['all', 'fleet', 'hosted'] as const;

export type OwnerFilter = (typeof OWNER_FILTERS)[number];

export const STATE_FILTERS = ['all', 'up', 'lost', 'registered'] as const;

export type StateFilter = (typeof STATE_FILTERS)[number];

export const MARKET_FILTERS = ['all', 'taking', 'not-taking', 'onboarding', 'onboarded', 'open', 'closed', 'retired'] as const;

export type MarketFilter = (typeof MARKET_FILTERS)[number];

export const OWNER_FILTER_LABEL: Record<OwnerFilter, string> = { all: 'Any owner', fleet: 'Fleet', hosted: 'Hosted' };

export const STATE_FILTER_LABEL: Record<StateFilter, string> = { all: 'Any state', ...NODE_STATE_LABEL };

export const MARKET_FILTER_LABEL: Record<MarketFilter, string> = {
	all: 'Any market status',
	taking: 'Takes new orders',
	'not-taking': 'Takes no new orders',
	...NODE_STATUS_LABEL
};

export const FILTER_TEXT_MAX = 64;

export interface FleetFilter {
	text: string;
	owner: OwnerFilter;
	state: StateFilter;
	market: MarketFilter;
}

export const NO_FILTER: FleetFilter = { text: '', owner: 'all', state: 'all', market: 'all' };

function oneOf<T extends string>(values: readonly T[], input: string | null): T {
	return values.includes(input as T) ? (input as T) : values[0]!;
}

export function parseFleetFilter(params: Pick<URLSearchParams, 'get'>): FleetFilter {
	return {
		text: (params.get('q') ?? '').trim().slice(0, FILTER_TEXT_MAX),
		owner: oneOf(OWNER_FILTERS, params.get('owner')),
		state: oneOf(STATE_FILTERS, params.get('state')),
		market: oneOf(MARKET_FILTERS, params.get('market'))
	};
}

export function fleetFilterSearch(filter: FleetFilter, sort: FleetSort = DEFAULT_SORT): string {
	const params = new URLSearchParams();
	const text = filter.text.trim().slice(0, FILTER_TEXT_MAX);
	if (text) params.set('q', text);
	if (filter.owner !== 'all') params.set('owner', filter.owner);
	if (filter.state !== 'all') params.set('state', filter.state);
	if (filter.market !== 'all') params.set('market', filter.market);
	if (sort.key) params.set('sort', sort.key);
	if (sort.key && sort.dir === 'desc') params.set('dir', 'desc');
	const search = params.toString();
	return search ? `?${search}` : '';
}

export function isFiltered(filter: FleetFilter): boolean {
	return fleetFilterSearch(filter) !== '';
}

function matchesMarket(node: FleetNode, market: MarketFilter): boolean {
	if (market === 'all') return true;
	if (market === 'taking') return node.on_market;
	if (market === 'not-taking') return !node.on_market;
	return node.status === market;
}

function matchesText(node: FleetNode, text: string): boolean {
	if (!text) return true;
	const needle = text.toLowerCase();
	return [node.name, node.node_id, ownerAccount(node.owner) ?? ''].some((v) => v.toLowerCase().includes(needle));
}

export function filterNodes(nodes: FleetNode[], filter: FleetFilter): FleetNode[] {
	const text = filter.text.trim().slice(0, FILTER_TEXT_MAX);
	return nodes.filter(
		(n) =>
			(filter.owner === 'all' || n.owner.kind === filter.owner) &&
			(filter.state === 'all' || n.state === filter.state) &&
			matchesMarket(n, filter.market) &&
			matchesText(n, text)
	);
}

export const SORT_KEYS = ['name', 'owner', 'state', 'market', 'seen', 'devices', 'busy', 'orders'] as const;

export type SortKey = (typeof SORT_KEYS)[number];

export type SortDir = 'asc' | 'desc';

export interface FleetSort {
	key: SortKey | null;
	dir: SortDir;
}

export const DEFAULT_SORT: FleetSort = { key: null, dir: 'asc' };

export const SORT_LABEL: Record<SortKey, string> = {
	name: 'Node',
	owner: 'Owner',
	state: 'State',
	market: 'Market',
	seen: 'Last seen',
	devices: 'Devices',
	busy: 'Busy / free',
	orders: 'Running orders'
};

export function parseFleetSort(params: Pick<URLSearchParams, 'get'>): FleetSort {
	const key = params.get('sort');
	if (!SORT_KEYS.includes(key as SortKey)) return DEFAULT_SORT;
	return { key: key as SortKey, dir: params.get('dir') === 'desc' ? 'desc' : 'asc' };
}

export function nextSort(sort: FleetSort, key: SortKey): FleetSort {
	if (sort.key !== key) return { key, dir: 'asc' };
	return sort.dir === 'asc' ? { key, dir: 'desc' } : DEFAULT_SORT;
}

const MARKET_RANK: Record<NodeStatus, number> = { onboarding: 0, onboarded: 1, open: 2, closed: 3, retired: 4 };

function sortValues(node: FleetNode, key: SortKey): (number | string)[] {
	const known = knownWhileUp(node);
	const gpus = node.devices.filter(isCompute);
	switch (key) {
		case 'name':
			return [node.name];
		case 'owner':
			return [node.owner.kind === 'fleet' ? 0 : 1, ownerAccount(node.owner) ?? ''];
		case 'state':
			return [STATE_RANK[node.state]];
		case 'market':
			return [node.status === null ? MARKET_RANK.open : MARKET_RANK[node.status]];
		case 'seen':
			return [node.observed_at ? Date.parse(node.observed_at) : -Infinity];
		case 'devices':
			return [gpus.length, gpus.reduce((sum, d) => sum + d.memory.total_bytes, 0)];
		case 'busy':
			return [known ? known.occupancy.busy : -1, known ? known.occupancy.free : -1];
		case 'orders':
			return [known ? known.orders.length : -1];
	}
}

function compareValues(a: (number | string)[], b: (number | string)[]): number {
	for (let i = 0; i < a.length; i++) {
		const x = a[i]!;
		const y = b[i]!;
		if (x < y) return -1;
		if (x > y) return 1;
	}
	return 0;
}

export function orderNodes(nodes: FleetNode[], sort: FleetSort): FleetNode[] {
	const base = sortNodes(nodes);
	const key = sort.key;
	if (!key) return base;
	const sign = sort.dir === 'desc' ? -1 : 1;
	return base
		.map((node, i) => ({ node, i, values: sortValues(node, key) }))
		.sort((a, b) => sign * compareValues(a.values, b.values) || a.i - b.i)
		.map((r) => r.node);
}

export function deviceLabel(id: string, devices: Device[]): string {
	const device = devices.find((d) => d.id === id);
	if (!device) return shortId(id);
	return device.slicing === 'mig' ? `MIG ${profileOf(device)}` : device.name;
}
