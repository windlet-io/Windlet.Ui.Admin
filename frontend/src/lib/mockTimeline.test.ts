import { describe, expect, it } from 'vitest';
import { applyAdminEvent, EMPTY_FLEET_LIVE, foldFleet, parseAdminEvent } from './adminEvents';
import { MOCK_NODE_IDS, MOCK_ORDERS, mockFleet } from './mockFixtures';
import { buildTimeline } from './mockTimeline';

const T0 = Date.parse('2026-10-26T12:00:00Z');

describe('the scripted admin stream', () => {
	const timeline = buildTimeline(T0);

	it('numbers its events from 1 in the order they are told, each at or after the last', () => {
		expect(timeline.map((s) => s.event.id)).toEqual(timeline.map((_, i) => String(i + 1)));
		expect(timeline.map((s) => s.at)).toEqual([...timeline.map((s) => s.at)].sort((a, b) => a - b));
	});

	it('is read in full by the same parser the page uses, and tells no job arguments', () => {
		expect(timeline.map((s) => parseAdminEvent(s.event)).filter((e) => e === null)).toEqual([]);
		expect(JSON.stringify(timeline)).not.toMatch(/"args"|"email"/);
	});

	it('carries the readings of nodes and the facts of orders across accounts', () => {
		const types = new Set(timeline.map((s) => s.event.type));
		expect(types).toEqual(new Set(['NodeStateChanged', 'NodeReadingsReported', 'NodeRegistered', 'JobQueued', 'JobPlaced', 'ImagePulling', 'ImagePulled', 'JobStarted', 'JobFinished', 'JobFailed']));
		const accounts = new Set(timeline.map((s) => s.event.data.account).filter(Boolean));
		expect(accounts.size).toBeGreaterThan(1);
	});

	it('tells nothing of a lost node, and no reading of a node after it was lost', () => {
		const about = (id: string) => timeline.filter((s) => s.event.data.node_id === id);
		expect(about(MOCK_NODE_IDS.rtx3090)).toEqual([]);
		const lostAt = about(MOCK_NODE_IDS.rtx4090).find((s) => s.event.type === 'NodeStateChanged' && s.event.data.state === 'lost')?.at ?? Infinity;
		expect(about(MOCK_NODE_IDS.rtx4090).filter((s) => s.event.type === 'NodeReadingsReported' && s.at >= lostAt)).toEqual([]);
	});

	it('leaves the fleet, folded over its reading, with a node enrolled, one lost from the start, one lost during the stream with its order ended and the finished orders off the cards', () => {
		const live = timeline.reduce((state, s) => applyAdminEvent(state, s.event), EMPTY_FLEET_LIVE);
		const folded = foldFleet(mockFleet(T0), live, 0);
		const by = (id: string) => folded.find((n) => n.node_id === id);
		expect(by(MOCK_NODE_IDS.enrolling)).toMatchObject({ state: 'up', owner: { kind: 'fleet' } });
		expect(by(MOCK_NODE_IDS.enrolling)?.devices.map((d) => d.name)).toContain('NVIDIA RTX A6000');
		expect(by(MOCK_NODE_IDS.rtx3090)).toMatchObject({ state: 'lost', observed_at: mockFleet(T0).find((n) => n.node_id === MOCK_NODE_IDS.rtx3090)?.observed_at });
		expect(by(MOCK_NODE_IDS.rtx4090)).toMatchObject({ state: 'lost', orders: [] });
		expect(by(MOCK_NODE_IDS.mig)?.orders.map((o) => o.order)).toEqual([MOCK_ORDERS.onSmall]);
		expect(by(MOCK_NODE_IDS.rtx5090)?.orders).toEqual([]);
	});
});
