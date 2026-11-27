import { describe, expect, it } from 'vitest';
import { applyAdminEvent, freshFleetLive, NODE_PROGRESS_TYPES } from './adminEvents';
import type { FleetNode } from './apiTypes';
import { cardMemoryBytes, deviceLabel, linkTile, SPEED_NOT_REPORTED, elapsedSeconds, fleetTotals, groupDevices, holdOf, readingText, knownWhileUp, lastSeen, nameOf, jobsNote, orderCounts, phaseLabel, waitingNote, readingsCaption, reportedAt, touchesFleet, touchesNode, NOT_KNOWN_WHILE_LOST, occupancy, marketLabel, marketNote, ownerAccount, ownerLabel, profileOf, seenAgo, sortNodes, filterNodes, fleetFilterSearch, isFiltered, NO_FILTER, parseFleetFilter, FILTER_TEXT_MAX, DEFAULT_SORT, nextSort, orderedAs, orderNodes, parseFleetSort } from './fleetView';
import { formatTime } from './format';
import { MIG_INSTANCES, MOCK_ACCOUNTS, MOCK_NODE_IDS, mockDevices, mockFleet, mockNode } from './mockFixtures';

const NOW = Date.parse('2026-10-26T12:00:00Z');
const fleet = () => mockFleet(NOW);

describe('groupDevices', () => {
	it('shows a split card as one card with its instances, in the order the node reported them', () => {
		const cards = groupDevices(mockDevices('mig'));
		expect(cards.map((c) => [c.kind, c.name, c.devices.length])).toEqual([
			['mig', 'NVIDIA A100-SXM4-80GB', 4],
			['host', 'Host CPU', 1]
		]);
		expect(cards[0]?.devices.map((d) => d.id)).toEqual(Object.values(MIG_INSTANCES));
	});

	it('keeps a whole card as a card of its own and puts the host last', () => {
		const cards = groupDevices([...mockDevices('rtx5090')].reverse());
		expect(cards.map((c) => c.kind)).toEqual(['card', 'host']);
	});

	it('groups instances of two differently named cards apart', () => {
		const a = mockDevices('mig')[0]!;
		const b = { ...a, id: 'MIG-other', name: 'NVIDIA H100 80GB HBM3 MIG 3g.40gb' };
		expect(groupDevices([a, b]).map((c) => c.name)).toEqual(['NVIDIA A100-SXM4-80GB', 'NVIDIA H100 80GB HBM3']);
	});

	it('adds the instances of a card up to the memory it gives', () => {
		const [card] = groupDevices(mockDevices('mig'));
		expect(cardMemoryBytes(card!)).toBe(mockDevices('mig').slice(0, 4).reduce((s, d) => s + d.memory.total_bytes, 0));
	});

	it('reads a profile off an instance and the whole name off a card', () => {
		expect(profileOf(mockDevices('mig')[0]!)).toBe('3g.40gb');
		expect(profileOf(mockDevices('rtx5090')[0]!)).toBe('NVIDIA GeForce RTX 5090');
	});

	it('has no cards for a node that reported no devices', () => {
		expect(groupDevices([])).toEqual([]);
	});
});

describe('occupancy and totals', () => {
	it('counts instances and whole cards, never the host CPU', () => {
		expect(occupancy(mockDevices('mig'))).toEqual({ busy: 2, free: 2 });
		expect(occupancy(mockDevices('rtx5090'))).toEqual({ busy: 0, free: 1 });
		expect(occupancy([])).toEqual({ busy: 0, free: 0 });
	});

	it('counts a device an order holds as busy, though its owner leaves it free', () => {
		const devices = mockDevices('rtx5090');
		const order = { order: 'o1', account: MOCK_ACCOUNTS.renterOne, size: 'small', phase: 'pulling' as const, device: 'gpu-0', started_at: null };
		expect(occupancy(devices, [order])).toEqual({ busy: 1, free: 0 });
		expect(holdOf('gpu-0', [order])).toBe(order);
		expect(holdOf('gpu-1', [order])).toBeNull();
	});

	it('totals the fleet, counting free devices only on nodes that are up, and a placed order as holding its device', () => {
		expect(fleetTotals(fleet())).toEqual({ nodes: 4, up: 3, lost: 1, busy: 4, free: 2, running: 2, waiting: 2 });
	});
});

describe('what is known of a lost node', () => {
	const lostWithBusy = (): FleetNode => ({ ...mockNode('rtx4090', NOW), state: 'lost' });

	it('is nothing of its busy and free or its orders, and an up node has both', () => {
		expect(knownWhileUp(lostWithBusy())).toBeNull();
		const up = mockNode('rtx4090', NOW);
		expect(knownWhileUp(up)).toEqual({ occupancy: { busy: 1, free: 0 }, orders: up.orders });
		expect(knownWhileUp({ ...mockNode('enrolling', NOW) })).toEqual({ occupancy: { busy: 0, free: 0 }, orders: [] });
	});

	it('says why in words a page can show', () => {
		expect(NOT_KNOWN_WHILE_LOST).toBe('not known while the node is lost');
	});

	it('adds nothing to the busy, free or running orders of the fleet, though it last reported busy devices and orders', () => {
		const up = fleetTotals([mockNode('rtx4090', NOW)]);
		const lost = fleetTotals([lostWithBusy()]);
		expect(up).toMatchObject({ busy: 1, free: 0, running: 1, waiting: 0 });
		expect(lostWithBusy().orders).toHaveLength(1);
		expect(lost).toMatchObject({ busy: 0, free: 0, running: 0, waiting: 0, lost: 1 });
	});
});

describe('sortNodes', () => {
	it('puts what needs a look first: lost, then registered, then up, the fleet before hosted and then by name', () => {
		const nodes = [...fleet(), mockNode('enrolling', NOW)];
		expect(sortNodes(nodes).map((n) => n.name)).toEqual(['host-3090-2', 'fleet-a6000-2', 'fleet-5090-1', 'fleet-a100-1', 'host-4090-1']);
	});

	it('is stable between two nodes of one name by their ids, and does not change its input', () => {
		const a: FleetNode = { ...mockNode('rtx4090', NOW), node_id: 'b', owner: { kind: 'hosted', account: 'x' } };
		const b: FleetNode = { ...a, node_id: 'a', owner: { kind: 'hosted', account: 'y' } };
		const input = [a, b];
		expect(sortNodes(input).map((n) => n.node_id)).toEqual(['a', 'b']);
		expect(input[0]).toBe(a);
	});
});

describe('owner', () => {
	it('labels the fleet and a host, naming the host as its account id', () => {
		expect(ownerLabel({ kind: 'fleet' })).toBe('Fleet');
		expect(ownerLabel({ kind: 'hosted', account: 'acct-host-01' })).toBe('Hosted');
		expect(ownerAccount({ kind: 'fleet' })).toBeNull();
		expect(ownerAccount({ kind: 'hosted', account: 'acct-host-01' })).toBe('acct-host-01');
	});
});

describe('market', () => {
	it('names where a node stands on the market, a node registered on an account being on it until closed', () => {
		expect(marketLabel({ status: null })).toBe('On the market');
		expect(marketLabel({ status: 'onboarding' })).toBe('Onboarding');
		expect(marketLabel({ status: 'onboarded' })).toBe('Onboarded, not open');
		expect(marketLabel({ status: 'open' })).toBe('Open');
		expect(marketLabel({ status: 'closed' })).toBe('Closed');
		expect(marketLabel({ status: 'retired' })).toBe('Retired');
		expect(marketNote({ on_market: true })).toBe('takes new orders');
		expect(marketNote({ on_market: false })).toBe('takes no new orders');
	});
});

describe('linkTile', () => {
	it("shows the rate an older build measured with when and the link's speed, and says when the node measured none, as a current one does", () => {
		expect(linkTile({ download_bytes_per_second: 12_500_000, download_measured_at: '2026-10-29T14:00:05Z', link_mbps: 1000 }, 'en-GB')).toEqual({
			value: '12.5 MB/s',
			sub: `measured ${formatTime('2026-10-29T14:00:05Z', 'en-GB')}, link 1 Gbit/s`
		});
		expect(linkTile({ download_bytes_per_second: 12_500_000, download_measured_at: null, link_mbps: null }, 'en-GB')).toEqual({ value: '12.5 MB/s', sub: 'by an older build' });
		expect(linkTile({ download_bytes_per_second: null, download_measured_at: null, link_mbps: 100 }, 'en-GB')).toEqual({ value: '—', sub: `${SPEED_NOT_REPORTED}, link 100 Mbit/s` });
		expect(linkTile({}, 'en-GB')).toEqual({ value: '—', sub: SPEED_NOT_REPORTED });
	});
});

describe('seenAgo', () => {
	const ago = (s: number) => new Date(NOW - s * 1000).toISOString();

	it('says never for a node not heard, and counts up from seconds to days', () => {
		expect(seenAgo(null, NOW)).toBe('never');
		expect(seenAgo(ago(2), NOW)).toBe('just now');
		expect(seenAgo(ago(42), NOW)).toBe('42 s ago');
		expect(seenAgo(ago(20 * 60), NOW)).toBe('20 min ago');
		expect(seenAgo(ago(5 * 3600), NOW)).toBe('5 h ago');
		expect(seenAgo(ago(3 * 86400), NOW)).toBe('3 d ago');
	});

	it('does not run backwards when the clock is behind the node', () => {
		expect(seenAgo(new Date(NOW + 9000).toISOString(), NOW)).toBe('just now');
	});
});

describe('elapsedSeconds', () => {
	it('runs from the start to the end, or to now while it runs, and is null before it starts', () => {
		expect(elapsedSeconds(null, null, NOW)).toBeNull();
		expect(elapsedSeconds(new Date(NOW - 90_000).toISOString(), null, NOW)).toBe(90);
		expect(elapsedSeconds(new Date(NOW - 90_000).toISOString(), new Date(NOW - 30_000).toISOString(), NOW)).toBe(60);
	});
});

describe('nameOf', () => {
	it('names a node by what the fleet read says, and by its id until it is read', () => {
		expect(nameOf({ [MOCK_NODE_IDS.mig]: 'fleet-a100-1' }, MOCK_NODE_IDS.mig)).toBe('fleet-a100-1');
		expect(nameOf({}, MOCK_NODE_IDS.mig)).toBe(MOCK_NODE_IDS.mig);
	});
});

describe('what a page says of when it knows', () => {
	const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString();
	const reported = new Date(2026, 9, 26, 9, 5, 7).toISOString();

	it("names the node's own report as a clock time, never an age", () => {
		expect(reportedAt(reported, 'en-GB')).toBe('reported 09:05:07');
		expect(reportedAt(null)).toBeNull();
	});

	it("says live with the node's report time for an up node, and the age only for a lost one", () => {
		expect(lastSeen({ state: 'up', observed_at: reported }, NOW, 'en-GB')).toBe('live · reported 09:05:07');
		expect(lastSeen({ state: 'up', observed_at: null }, NOW)).toBe('live');
		expect(lastSeen({ state: 'lost', observed_at: ago(20 * 60) }, NOW)).toBe('seen 20 min ago');
		expect(lastSeen({ state: 'lost', observed_at: null }, NOW)).toBe('seen never');
		expect(lastSeen({ state: 'registered', observed_at: null }, NOW)).toBe('not heard yet');
	});

	it('does not change with the clock for an up node', () => {
		const node = { state: 'up' as const, observed_at: reported };
		expect(lastSeen(node, NOW, 'en-GB')).toBe(lastSeen(node, NOW + 3_600_000, 'en-GB'));
	});

	it("captions the devices of an up node with its own report time, those of a lost node as last reported, and an empty node not at all", () => {
		const devices = mockDevices('rtx5090');
		expect(readingsCaption({ state: 'up', observed_at: reported, devices }, NOW, 'en-GB')).toBe('reported 09:05:07');
		expect(readingsCaption({ state: 'up', observed_at: reported, devices }, NOW + 3_600_000, 'en-GB')).toBe('reported 09:05:07');
		expect(readingsCaption({ state: 'lost', observed_at: ago(20 * 60), devices }, NOW, 'en-GB')).toBe('last reported 20 min ago');
		expect(readingsCaption({ state: 'lost', observed_at: null, devices }, NOW)).toBe('last reported never');
		expect(readingsCaption({ state: 'registered', observed_at: null, devices: [] }, NOW)).toBeNull();
		expect(readingsCaption({ state: 'up', observed_at: null, devices }, NOW)).toBeNull();
	});
});

describe('readingText', () => {
	it('shows a reading to one decimal, and a dash for one the node left out or sent as null', () => {
		expect(readingText(57.25, ' °C', 'en-GB')).toBe('57.3 °C');
		expect(readingText(null, ' W')).toBe('—');
		expect(readingText(undefined, '%')).toBe('—');
	});
});

describe('phaseLabel', () => {
	it('is the one name of each phase, a placed order that has not started pulling being placed', () => {
		expect((['queued', 'pulling', 'running', 'ended'] as const).map(phaseLabel)).toEqual(['Placed', 'Pulling', 'Running', 'Ended']);
	});
});

describe('orderCounts', () => {
	const order = (phase: 'queued' | 'pulling' | 'running') => ({ order: phase, account: 'a', size: 'small', phase, device: null, started_at: null });

	it('counts only the orders that run as running, the others as placed or pulling', () => {
		expect(orderCounts([])).toEqual({ running: 0, waiting: 0 });
		expect(orderCounts([order('running'), order('running'), order('queued'), order('pulling')])).toEqual({ running: 2, waiting: 2 });
		expect(orderCounts([order('queued')])).toEqual({ running: 0, waiting: 1 });
	});

	it('words the others only when there are any', () => {
		expect(waitingNote({ running: 1, waiting: 0 }, 'on this node now')).toBe('on this node now');
		expect(waitingNote({ running: 0, waiting: 3 }, 'on this node now')).toBe('3 placed or pulling');
	});
});

describe('which facts a page reads again for', () => {
	const MINE = MOCK_NODE_IDS.mig;
	const OTHER = MOCK_NODE_IDS.rtx4090;
	const told = (type: string, data: Record<string, unknown>) =>
		applyAdminEvent(freshFleetLive(), { id: `${type}`, type, time: '2026-10-26T12:00:00Z', data }).facts[0]!;
	const order = (node_id: string) => ({ order: 'o-1', account: 'a', node_id, device: 'gpu-0' });
	const facts = (node_id: string) => [
		told('JobPlaced', order(node_id)),
		...NODE_PROGRESS_TYPES.map((type) => told(type, order(node_id))),
		told('NodeRegistered', { node_id, node: 'n', owner: { kind: 'fleet' } }),
		told('NodeStateChanged', { node_id, node: 'n', state: 'lost' }),
		told('NodeStatusChanged', { node_id, node: 'n', status: 'onboarding' })
	];
	const queued = () => told('JobQueued', { order: 'o-1', account: 'a' });

	it('reads the fleet again for every kind of fact', () => {
		for (const fact of [...facts(MINE), ...facts(OTHER), queued()]) expect(touchesFleet(fact)).toBe(true);
	});

	it("reads a node again for each kind of fact of its own id, and not for another node's or for an order not yet placed", () => {
		expect(facts(MINE)).toHaveLength(4 + NODE_PROGRESS_TYPES.length);
		for (const fact of facts(MINE)) expect(touchesNode(fact, MINE)).toBe(true);
		for (const fact of facts(OTHER)) expect(touchesNode(fact, MINE)).toBe(false);
		expect(touchesNode(queued(), MINE)).toBe(false);
		expect(touchesNode(facts(MINE)[0]!, '')).toBe(false);
	});
});

describe('jobsNote', () => {
	it('says an ended job is left out only when the API says one is', () => {
		expect(jobsNote({ jobs_truncated: true })).toBe('Showing every live job and the newest 200; older ended jobs are left out');
		expect(jobsNote({ jobs_truncated: false })).toBeNull();
	});
});

describe('filterNodes', () => {
	const names = (nodes: FleetNode[]) => nodes.map((n) => n.name).sort();
	const retired = (): FleetNode => ({ ...mockNode('enrolling', NOW), status: 'retired', on_market: false, holds_key: false });

	it('keeps every node with no filter', () => {
		expect(filterNodes(fleet(), NO_FILTER)).toHaveLength(fleet().length);
	});

	it("keeps the fleet's nodes or the hosted ones by owner", () => {
		expect(names(filterNodes(fleet(), { ...NO_FILTER, owner: 'fleet' }))).toEqual(['fleet-5090-1', 'fleet-a100-1']);
		expect(names(filterNodes(fleet(), { ...NO_FILTER, owner: 'hosted' }))).toEqual(['host-3090-2', 'host-4090-1']);
	});

	it('keeps the nodes in a state', () => {
		expect(names(filterNodes(fleet(), { ...NO_FILTER, state: 'lost' }))).toEqual(['host-3090-2']);
	});

	it('keeps the nodes taking new orders, those taking none, or one market status', () => {
		const nodes = [...fleet(), retired()];
		expect(names(filterNodes(nodes, { ...NO_FILTER, market: 'taking' }))).toEqual(['fleet-a100-1', 'host-3090-2', 'host-4090-1']);
		expect(names(filterNodes(nodes, { ...NO_FILTER, market: 'not-taking' }))).toEqual(['fleet-5090-1', 'fleet-a6000-2']);
		expect(names(filterNodes(nodes, { ...NO_FILTER, market: 'retired' }))).toEqual(['fleet-a6000-2']);
	});

	it("finds a node by part of its name, its id or its host's account, in any case", () => {
		expect(names(filterNodes(fleet(), { ...NO_FILTER, text: 'A100' }))).toEqual(['fleet-a100-1']);
		expect(names(filterNodes(fleet(), { ...NO_FILTER, text: MOCK_NODE_IDS.rtx5090 }))).toEqual(['fleet-5090-1']);
		expect(names(filterNodes(fleet(), { ...NO_FILTER, text: MOCK_ACCOUNTS.hostTwo }))).toEqual(['host-3090-2']);
	});

	it('keeps only the nodes every filter keeps', () => {
		expect(names(filterNodes(fleet(), { text: 'host', owner: 'hosted', state: 'up', market: 'taking' }))).toEqual(['host-4090-1']);
		expect(filterNodes(fleet(), { ...NO_FILTER, owner: 'fleet', state: 'lost' })).toEqual([]);
	});
});

describe('the fleet filter in the address', () => {
	it('reads back what it wrote', () => {
		const filter = { text: 'a100', owner: 'fleet', state: 'up', market: 'retired' } as const;
		expect(parseFleetFilter(new URLSearchParams(fleetFilterSearch(filter)))).toEqual(filter);
	});

	it('writes nothing for no filter', () => {
		expect(fleetFilterSearch(NO_FILTER)).toBe('');
		expect(isFiltered(NO_FILTER)).toBe(false);
		expect(isFiltered({ ...NO_FILTER, text: '  ' })).toBe(false);
		expect(isFiltered({ ...NO_FILTER, owner: 'hosted' })).toBe(true);
	});

	it('takes an unknown value as no filter and cuts long text', () => {
		const filter = parseFleetFilter(new URLSearchParams({ owner: 'nobody', state: 'gone', market: 'sold', q: ` ${'x'.repeat(100)} ` }));
		expect(filter).toEqual({ ...NO_FILTER, text: 'x'.repeat(FILTER_TEXT_MAX) });
	});
});

describe('orderNodes', () => {
	const names = (nodes: FleetNode[]) => nodes.map((n) => n.name);

	it("keeps the fleet's own order with no column chosen", () => {
		expect(orderNodes(fleet(), DEFAULT_SORT)).toEqual(sortNodes(fleet()));
	});

	it('orders by name either way', () => {
		expect(names(orderNodes(fleet(), { key: 'name', dir: 'asc' }))).toEqual(['fleet-5090-1', 'fleet-a100-1', 'host-3090-2', 'host-4090-1']);
		expect(names(orderNodes(fleet(), { key: 'name', dir: 'desc' }))).toEqual(['host-4090-1', 'host-3090-2', 'fleet-a100-1', 'fleet-5090-1']);
	});

	it("orders by owner, the fleet first, then the host's account", () => {
		expect(names(orderNodes(fleet(), { key: 'owner', dir: 'asc' })).slice(2)).toEqual(['host-4090-1', 'host-3090-2']);
	});

	it("orders by market status along the lifecycle, an account's node beside an open one", () => {
		const retired: FleetNode = { ...mockNode('enrolling', NOW), name: 'gone-1', status: 'retired', on_market: false, holds_key: false };
		const ordered = names(orderNodes([...fleet(), retired, mockNode('enrolling', NOW)], { key: 'market', dir: 'asc' }));
		expect(ordered[0]).toBe('fleet-a6000-2');
		expect(ordered.at(-2)).toBe('fleet-5090-1');
		expect(ordered.at(-1)).toBe('gone-1');
	});

	it('orders by when a node was last heard, one never heard first', () => {
		const ordered = names(orderNodes([...fleet(), mockNode('enrolling', NOW)], { key: 'seen', dir: 'asc' }));
		expect(ordered[0]).toBe('fleet-a6000-2');
		expect(ordered[1]).toBe('host-3090-2');
	});

	it("puts a lost node's unknown busy devices and orders below every known count", () => {
		expect(names(orderNodes(fleet(), { key: 'orders', dir: 'asc' }))[0]).toBe('host-3090-2');
		expect(names(orderNodes(fleet(), { key: 'busy', dir: 'desc' })).at(-1)).toBe('host-3090-2');
		expect(names(orderNodes(fleet(), { key: 'orders', dir: 'desc' }))[0]).toBe('fleet-a100-1');
	});

	it("breaks a tie in the fleet's own order whichever the direction", () => {
		const tied = orderNodes(fleet(), { key: 'state', dir: 'desc' }).filter((n) => n.state === 'up');
		expect(tied).toEqual(sortNodes(fleet()).filter((n) => n.state === 'up'));
	});
});

describe('nextSort', () => {
	it("goes up, then down, then back to the fleet's own order", () => {
		const up = nextSort(DEFAULT_SORT, 'name');
		expect(up).toEqual({ key: 'name', dir: 'asc' });
		const down = nextSort(up, 'name');
		expect(down).toEqual({ key: 'name', dir: 'desc' });
		expect(nextSort(down, 'name')).toEqual(DEFAULT_SORT);
		expect(nextSort(down, 'state')).toEqual({ key: 'state', dir: 'asc' });
	});
});

describe('the fleet order in the address', () => {
	it('reads back what it wrote, beside the filter', () => {
		const search = fleetFilterSearch({ ...NO_FILTER, owner: 'fleet' }, { key: 'seen', dir: 'desc' });
		expect(search).toBe('?owner=fleet&sort=seen&dir=desc');
		const params = new URLSearchParams(search);
		expect(parseFleetSort(params)).toEqual({ key: 'seen', dir: 'desc' });
		expect(parseFleetFilter(params)).toEqual({ ...NO_FILTER, owner: 'fleet' });
	});

	it("writes no direction for an ascending order and nothing for the fleet's own", () => {
		expect(fleetFilterSearch(NO_FILTER, { key: 'name', dir: 'asc' })).toBe('?sort=name');
		expect(fleetFilterSearch(NO_FILTER, DEFAULT_SORT)).toBe('');
	});

	it("takes an unknown column as the fleet's own order", () => {
		expect(parseFleetSort(new URLSearchParams({ sort: 'price', dir: 'desc' }))).toEqual(DEFAULT_SORT);
	});
});

describe('deviceLabel', () => {
	it("names a job's device as the node reports it: a whole card by its name, a MIG instance by its profile, one the node no longer reports by its short id", () => {
		const devices = mockDevices('mig');
		const instance = devices.find((d) => d.slicing === 'mig')!;
		expect(deviceLabel(instance.id, devices)).toBe(`MIG ${profileOf(instance)}`);
		const whole = mockDevices('rtx5090')[0]!;
		expect(deviceLabel(whole.id, [whole])).toBe(whole.name);
		expect(deviceLabel('GPU-461205f8-3c5c-6e9d-93c9-06512b890b38', [])).toBe('GPU-461205f8…');
	});
});

describe('what an order was ordered as', () => {
	it('is its size, or the offer or filter an order by one asked for, or nothing', () => {
		expect(orderedAs({ size: 'small' })).toBe('small');
		expect(orderedAs({ size: null, asked: 'cuda-24gb' })).toBe('cuda-24gb');
		expect(orderedAs({ size: '', asked: 'rtx-3090' })).toBe('rtx-3090');
		expect(orderedAs({ size: null })).toBe('');
	});
});
