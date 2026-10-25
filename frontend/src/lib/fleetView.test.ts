import { describe, expect, it } from 'vitest';
import type { FleetNode } from './apiTypes';
import { cardMemoryBytes, elapsedSeconds, fleetTotals, groupDevices, knownWhileUp, lastReported, nameOf, NOT_KNOWN_WHILE_LOST, occupancy, ownerAccount, ownerLabel, profileOf, seenAgo, sortNodes } from './fleetView';
import { MIG_INSTANCES, MOCK_NODE_IDS, mockDevices, mockFleet, mockNode } from './mockFixtures';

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

	it('totals the fleet, counting free devices only on nodes that are up', () => {
		expect(fleetTotals(fleet())).toEqual({ nodes: 4, up: 3, lost: 1, busy: 3, free: 3, orders: 3 });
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
		expect(up).toMatchObject({ busy: 1, free: 0, orders: 1 });
		expect(lostWithBusy().orders).toHaveLength(1);
		expect(lost).toMatchObject({ busy: 0, free: 0, orders: 0, lost: 1 });
	});

	it('marks the readings of a lost node as last reported, and those of a node that is up as current', () => {
		const ago = new Date(NOW - 20 * 60_000).toISOString();
		expect(lastReported({ state: 'lost', observed_at: ago }, NOW)).toBe('last reported 20 min ago');
		expect(lastReported({ state: 'lost', observed_at: null }, NOW)).toBe('last reported never');
		expect(lastReported({ state: 'up', observed_at: ago }, NOW)).toBeNull();
		expect(lastReported({ state: 'registered', observed_at: null }, NOW)).toBeNull();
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
