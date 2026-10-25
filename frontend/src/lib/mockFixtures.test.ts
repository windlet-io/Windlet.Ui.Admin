import { describe, expect, it } from 'vitest';
import { MIG_INSTANCES, MOCK_NODE_IDS, mockFleet, mockFleetNodeDetail, mockJobsOn, type MockNodeKey } from './mockFixtures';

const NOW = Date.parse('2026-10-26T12:00:00Z');

function keysOf(value: unknown, found: string[] = []): string[] {
	if (Array.isArray(value)) value.forEach((v) => keysOf(v, found));
	else if (value && typeof value === 'object') {
		for (const [k, v] of Object.entries(value)) {
			found.push(k);
			keysOf(v, found);
		}
	}
	return found;
}

describe('the fleet fixtures', () => {
	const fleet = mockFleet(NOW);

	it("carry no job's arguments and no email, in the fleet or on any node's page", () => {
		const pages = (Object.keys(MOCK_NODE_IDS) as MockNodeKey[]).map((k) => mockFleetNodeDetail(MOCK_NODE_IDS[k], NOW));
		for (const keys of [keysOf(fleet), keysOf(pages)]) {
			expect(keys.filter((k) => /^(args|email|user_?email)$/i.test(k))).toEqual([]);
		}
	});

	it('hold a fleet node, a hosted node with its host account, a node lost and a node up', () => {
		expect(fleet.filter((n) => n.owner.kind === 'fleet').length).toBeGreaterThan(0);
		expect(fleet.find((n) => n.owner.kind === 'hosted')?.owner).toMatchObject({ account: expect.stringMatching(/^acct-host-/) });
		expect(fleet.map((n) => n.state).sort()).toEqual(['lost', 'up', 'up', 'up']);
	});

	it('split one card into MIG instances beside a whole card, with the instances reading memory only', () => {
		const mig = fleet.find((n) => n.node_id === MOCK_NODE_IDS.mig);
		const instances = mig?.devices.filter((d) => d.slicing === 'mig') ?? [];
		expect(instances.map((d) => d.id)).toEqual(Object.values(MIG_INSTANCES));
		expect(new Set(instances.map((d) => d.name.replace(/ MIG .*$/, ''))).size).toBe(1);
		expect(instances.every((d) => d.utilisation_pct === null && d.power_w === null && d.temperature_c === null)).toBe(true);
		expect(fleet.find((n) => n.node_id === MOCK_NODE_IDS.rtx5090)?.devices.some((d) => d.slicing === 'none')).toBe(true);
	});

	it("name each running or pulling order on a device its node reports busy, a placed one on a device the node still reports free, and list each among the node's jobs", () => {
		for (const node of fleet) {
			const key = (Object.keys(MOCK_NODE_IDS) as MockNodeKey[]).find((k) => MOCK_NODE_IDS[k] === node.node_id) as MockNodeKey;
			for (const order of node.orders) {
				expect(node.devices.find((d) => d.id === order.device)?.availability?.state).toBe(order.phase === 'queued' ? 'free' : 'busy');
				expect(mockJobsOn(key, NOW).find((j) => j.order === order.order)).toMatchObject({ phase: order.phase, account: order.account });
			}
		}
	});

	it('give a node page running and ended jobs, with an outcome and a reason for the ones that did not finish', () => {
		const phases = mockJobsOn('mig', NOW).map((j) => j.phase);
		expect(phases).toEqual(expect.arrayContaining(['queued', 'pulling', 'running', 'ended']));
		const lost = mockJobsOn('rtx3090', NOW)[0];
		expect(lost).toMatchObject({ outcome: 'lost', reason: 'the node that ran it was lost' });
		expect(mockJobsOn('mig', NOW).filter((j) => j.outcome === 'failed').every((j) => j.reason)).toBe(true);
	});

	it('answer no page for a node it does not hold, or one only just enrolling', () => {
		expect(mockFleetNodeDetail('nope', NOW)).toBeNull();
		expect(mockFleetNodeDetail(MOCK_NODE_IDS.enrolling, NOW)).toBeNull();
	});
});
