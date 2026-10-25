import { describe, expect, it } from 'vitest';
import { applyAdminEvent, freshFleetLive, foldFleet, foldFleetNode, foldJobs, MAX_FACTS, MAX_IDS, orderJobs, trimmedPast, NODE_LOST_REASON, parseAdminEvent, type FleetLive } from './adminEvents';
import type { CloudEventEnvelope, FleetNode } from './apiTypes';
import { MIG_INSTANCES, MOCK_ACCOUNTS, MOCK_NODE_IDS, mockDevices, mockFleet, mockFleetNodeDetail } from './mockFixtures';

const NOW = Date.parse('2026-10-26T12:00:00Z');
const at = (s: number) => new Date(NOW + s * 1000).toISOString();

let n = 0;
const event = (type: string, data: Record<string, unknown>, s = 0, id = String(++n)): CloudEventEnvelope => ({ id, type, time: at(s), source: 'io.windlet.platform', data });

const MIG = MOCK_NODE_IDS.mig;
const HOSTED = MOCK_NODE_IDS.rtx4090;

const told = (order: string, node: string, extra: Record<string, unknown> = {}) => ({ order, job: order, account: MOCK_ACCOUNTS.renterThree, node_id: node, peer: 'x', ...extra });

const feed = (...events: CloudEventEnvelope[]): FleetLive => events.reduce(applyAdminEvent, freshFleetLive());

const find = (nodes: FleetNode[], id: string) => nodes.find((x) => x.node_id === id) as FleetNode;

describe('parseAdminEvent', () => {
	it('reads each fact of the admin stream with the ids that tie it to an account and a node', () => {
		expect(parseAdminEvent(event('JobPlaced', told('o-1', MIG, { device: 'gpu-0', size: 'small', image: 'img' })))).toMatchObject({ type: 'JobPlaced', order: 'o-1', account: MOCK_ACCOUNTS.renterThree, node_id: MIG, device: 'gpu-0', size: 'small', image: 'img' });
		expect(parseAdminEvent(event('JobFailed', told('o-1', MIG, { reason: 'boom' })))).toMatchObject({ type: 'JobFailed', reason: 'boom' });
		expect(parseAdminEvent(event('NodeStateChanged', { node_id: MIG, node: 'n', state: 'lost' }))).toMatchObject({ state: 'lost' });
		expect(parseAdminEvent(event('NodeRegistered', { node_id: MIG, node: 'n', owner: { kind: 'hosted', account: 'a' } }))).toMatchObject({ owner: { kind: 'hosted', account: 'a' } });
	});

	it('takes the order from the correlation id when the data does not name it', () => {
		const e = { ...event('JobStarted', { account: 'a', node_id: MIG }), correlationid: 'o-7' };
		expect(parseAdminEvent(e)).toMatchObject({ order: 'o-7' });
	});

	it('refuses a reading whose devices lack what the page reads of them', () => {
		const good = mockDevices('rtx5090')[0]!;
		const reading = (device: unknown) => parseAdminEvent(event('NodeReadingsReported', { node_id: MIG, node: 'n', observed_at: at(0), devices: [device] }));
		expect(reading(good)).not.toBeNull();
		expect(reading({ ...good, compute: undefined })).toBeNull();
		expect(reading({ ...good, compute: [{ version: '1' }] })).toBeNull();
		expect(reading({ ...good, memory: { total_bytes: 1 } })).toBeNull();
		expect(reading({ ...good, memory: { total_bytes: '1', free_bytes: 1 } })).toBeNull();
		expect(reading({ ...good, memory: undefined })).toBeNull();
	});

	it('refuses what lacks the account or the node a fleet page needs, or is of another type', () => {
		expect(parseAdminEvent(event('JobPlaced', { order: 'o-1', node_id: MIG }))).toBeNull();
		expect(parseAdminEvent(event('JobPlaced', { order: 'o-1', account: 'a' }))).toBeNull();
		expect(parseAdminEvent(event('NodeStateChanged', { node_id: MIG, node: 'n', state: 'sleeping' }))).toBeNull();
		expect(parseAdminEvent(event('NodeRegistered', { node_id: MIG, node: 'n', owner: { kind: 'hosted' } }))).toBeNull();
		expect(parseAdminEvent(event('NodeReadingsReported', { node_id: MIG, node: 'n', observed_at: at(0), devices: [{ id: 1 }] }))).toBeNull();
		expect(parseAdminEvent(event('OrderChanged', told('o-1', MIG)))).toBeNull();
	});
});

describe('applyAdminEvent', () => {
	it('numbers the facts in arrival order and counts a redelivery once', () => {
		const first = event('NodeStateChanged', { node_id: MIG, node: 'n', state: 'lost' }, 0, 'a');
		const live = feed(first, first, event('NodeStateChanged', { node_id: MIG, node: 'n', state: 'up' }, 1, 'b'));
		expect(live.facts.map((f) => f.seq)).toEqual([1, 2]);
		expect(live.seq).toBe(2);
	});

	it('drops an event it cannot read without moving the sequence', () => {
		const live = feed(event('Whatever', {}), event('JobPlaced', { order: 'o-1' }));
		expect(live.seq).toBe(0);
		expect(live.ids.size).toBe(0);
	});

	it("keeps only a node's latest readings, and not one older than the one it holds", () => {
		const devices = mockDevices('rtx5090');
		const newer = event('NodeReadingsReported', { node_id: MIG, node: 'n', driver: '1', devices, observed_at: at(10) }, 10);
		const older = event('NodeReadingsReported', { node_id: MIG, node: 'n', driver: '2', devices, observed_at: at(5) }, 5);
		const live = feed(newer, older);
		expect(live.readings[MIG]?.driver).toBe('1');
		expect(live.facts).toEqual([]);
	});

	it('keeps the newest facts when a long-open page has been told more than it holds', () => {
		let live = freshFleetLive();
		for (let i = 0; i < MAX_FACTS + 3; i++) live = applyAdminEvent(live, event('NodeStateChanged', { node_id: MIG, node: 'n', state: i % 2 ? 'up' : 'lost' }, i, `e${i}`));
		expect(live.facts).toHaveLength(MAX_FACTS);
		expect(live.facts[0]?.seq).toBe(4);
		expect(live.facts.at(-1)?.seq).toBe(MAX_FACTS + 3);
		expect(live.trimmedSeq).toBe(3);
	});

	it('holds a bounded window of the ids it has seen, readings included, so a long-open page does not grow', () => {
		let live = freshFleetLive();
		const devices = mockDevices('rtx5090');
		for (let i = 0; i < MAX_IDS + 10; i++) {
			live = applyAdminEvent(live, event('NodeReadingsReported', { node_id: MIG, node: 'n', driver: '1', devices, observed_at: at(i) }, i, `r${i}`));
		}
		expect(live.ids.size).toBe(MAX_IDS);
		expect(live.ids.has('r0')).toBe(false);
		expect(live.ids.has(`r${MAX_IDS + 9}`)).toBe(true);
	});

	it('counts a redelivery of a recent id once, in the window', () => {
		const e = event('NodeStateChanged', { node_id: MIG, node: 'n', state: 'up' }, 0, 'same');
		const once = applyAdminEvent(freshFleetLive(), e);
		expect(applyAdminEvent(once, e)).toBe(once);
	});

	it('says a page must read again once facts it has not folded were let go', () => {
		let live = freshFleetLive();
		for (let i = 0; i < MAX_FACTS + 3; i++) live = applyAdminEvent(live, event('NodeStateChanged', { node_id: MIG, node: 'n', state: 'up' }, i, `t${i}`));
		expect(trimmedPast(live, 2)).toBe(true);
		expect(trimmedPast(live, 3)).toBe(false);
		expect(trimmedPast(live, live.seq)).toBe(false);
		expect(trimmedPast(freshFleetLive(), 0)).toBe(false);
	});
});

describe('foldFleet', () => {
	const rows = () => mockFleet(NOW);

	it('returns the rows it was given when nothing arrived after the reading', () => {
		const base = rows();
		expect(foldFleet(base, freshFleetLive(), 0)).toBe(base);
		const live = feed(event('NodeStateChanged', { node_id: MIG, node: 'n', state: 'lost' }));
		expect(foldFleet(base, live, live.seq)).toBe(base);
	});

	it('lays a node state told after the reading over the node, the last one winning', () => {
		const live = feed(event('NodeStateChanged', { node_id: HOSTED, node: 'n', state: 'lost' }), event('NodeStateChanged', { node_id: HOSTED, node: 'n', state: 'up' }), event('NodeStateChanged', { node_id: HOSTED, node: 'n', state: 'lost' }));
		expect(find(foldFleet(rows(), live, 0), HOSTED).state).toBe('lost');
		const [, , third] = live.facts;
		expect(find(foldFleet(rows(), live, (third?.seq ?? 0) - 1), HOSTED).state).toBe('lost');
	});

	it('does not replay what the reading already holds', () => {
		const lost = event('NodeStateChanged', { node_id: MOCK_NODE_IDS.rtx3090, node: 'n', state: 'up' });
		const live = feed(lost);
		const read = rows().map((r) => (r.node_id === MOCK_NODE_IDS.rtx3090 ? { ...r, state: 'lost' as const } : r));
		expect(find(foldFleet(read, live, live.seq), MOCK_NODE_IDS.rtx3090).state).toBe('lost');
		expect(find(foldFleet(read, live, 0), MOCK_NODE_IDS.rtx3090).state).toBe('up');
	});

	it('adds a node registered after the reading once, as registered with no devices, and ignores a node it was not told of', () => {
		const added = event('NodeRegistered', { node_id: 'new-1', node: 'fleet-new-1', owner: { kind: 'fleet' } });
		const live = feed(added, event('NodeRegistered', { node_id: 'new-1', node: 'fleet-new-1', owner: { kind: 'fleet' } }, 1, 'again'), event('NodeStateChanged', { node_id: 'ghost', node: 'g', state: 'up' }));
		const folded = foldFleet(rows(), live, 0);
		expect(folded.filter((x) => x.node_id === 'new-1')).toHaveLength(1);
		expect(find(folded, 'new-1')).toMatchObject({ name: 'fleet-new-1', owner: { kind: 'fleet' }, state: 'registered', devices: [], orders: [], observed_at: null });
		expect(folded.some((x) => x.node_id === 'ghost')).toBe(false);
	});

	it('puts an order on its node when it is placed, running when it starts, and takes it off when it ends', () => {
		const placed = event('JobPlaced', told('o-new', MOCK_NODE_IDS.rtx5090, { device: 'gpu-0', size: 'small' }));
		const started = event('JobStarted', told('o-new', MOCK_NODE_IDS.rtx5090, { device: 'gpu-0' }), 5);
		const ended = event('JobFinished', told('o-new', MOCK_NODE_IDS.rtx5090), 20);
		const ordersOn = (live: FleetLive) => find(foldFleet(rows(), live, 0), MOCK_NODE_IDS.rtx5090).orders;
		expect(ordersOn(feed(placed))).toEqual([{ order: 'o-new', account: MOCK_ACCOUNTS.renterThree, size: 'small', phase: 'pulling', device: 'gpu-0', started_at: null }]);
		expect(ordersOn(feed(placed, started))[0]).toMatchObject({ phase: 'running', size: 'small', started_at: at(5) });
		expect(ordersOn(feed(placed, started, ended))).toEqual([]);
	});

	it('moves an order the reading already held from pulling to running, and ends it, without a placement', () => {
		const live = feed(event('JobStarted', told('o-9002', MIG, { device: MIG_INSTANCES.smallOne }), 3));
		expect(find(foldFleet(rows(), live, 0), MIG).orders.find((o) => o.order === 'o-9002')).toMatchObject({ phase: 'running', size: 'small', started_at: at(3) });
		const ended = feed(event('JobFailed', told('o-9002', MIG, { reason: NODE_LOST_REASON })));
		expect(find(foldFleet(rows(), ended, 0), MIG).orders.map((o) => o.order)).toEqual(['o-9001']);
	});

	it('never lets a late pull put a running order back to pulling', () => {
		const live = feed(event('ImagePulling', told('o-9001', MIG)));
		expect(find(foldFleet(rows(), live, 0), MIG).orders.find((o) => o.order === 'o-9001')?.phase).toBe('running');
	});

	it("replaces a node's devices, driver and last seen with the readings told after the reading, and leaves its state alone", () => {
		const devices = mockDevices('rtx5090', { busy: ['gpu-0'], utilisation: 93 });
		const live = feed(event('NodeReadingsReported', { node_id: HOSTED, node: 'n', driver: '999', devices, observed_at: at(30) }, 30));
		const node = find(foldFleet(rows(), live, 0), HOSTED);
		expect(node).toMatchObject({ driver: '999', observed_at: at(30), state: 'up' });
		expect(node.devices).toBe(devices);
		const read = find(foldFleet(rows(), live, live.seq), HOSTED);
		expect(read.driver).not.toBe('999');
	});

	it('does not lay a reading older than the one the query holds over it', () => {
		const devices = mockDevices('rtx5090', { busy: ['gpu-0'], utilisation: 93 });
		const base = rows();
		const held = find(base, HOSTED).observed_at as string;
		const older = feed(event('NodeReadingsReported', { node_id: HOSTED, node: 'n', driver: '1', devices, observed_at: new Date(Date.parse(held) - 5000).toISOString() }));
		expect(find(foldFleet(base, older, 0), HOSTED)).toBe(find(base, HOSTED));
		const newer = feed(event('NodeReadingsReported', { node_id: HOSTED, node: 'n', driver: '1', devices, observed_at: new Date(Date.parse(held) + 5000).toISOString() }));
		expect(find(foldFleet(base, newer, 0), HOSTED).devices).toBe(devices);
	});

	it('leaves the nodes it was not told about as they were read', () => {
		const base = rows();
		const live = feed(event('NodeStateChanged', { node_id: HOSTED, node: 'n', state: 'lost' }));
		const folded = foldFleet(base, live, 0);
		expect(find(folded, MIG)).toBe(find(base, MIG));
	});
});

describe('foldJobs and foldFleetNode', () => {
	const detail = () => mockFleetNodeDetail(MIG, NOW)!;

	it("takes a placed order's queueing from its JobQueued, and its size and image from the placement", () => {
		const live = feed(event('JobQueued', { order: 'o-new', account: MOCK_ACCOUNTS.renterThree, size: 'small', image: 'img' }, -4), event('JobPlaced', told('o-new', MIG, { device: MIG_INSTANCES.smallTwo, size: 'small', image: 'img' }), 1));
		const [job] = foldJobs(detail().jobs, live, MIG, 0);
		expect(job).toMatchObject({ order: 'o-new', size: 'small', image: 'img', phase: 'pulling', queued_at: at(-4), placed_at: at(1), started_at: null, ended_at: null, outcome: null });
	});

	it('runs a job from started to its end, naming a lost node as lost and any other failure as failed', () => {
		const live = feed(event('JobStarted', told('o-9002', MIG), 5), event('JobFailed', told('o-9002', MIG, { reason: 'the job exited with code 1' }), 9), event('JobFailed', told('o-9001', MIG, { reason: NODE_LOST_REASON }), 10));
		const jobs = foldJobs(detail().jobs, live, MIG, 0);
		expect(jobs.find((j) => j.order === 'o-9002')).toMatchObject({ phase: 'ended', started_at: at(5), ended_at: at(9), outcome: 'failed', reason: 'the job exited with code 1' });
		expect(jobs.find((j) => j.order === 'o-9001')).toMatchObject({ phase: 'ended', outcome: 'lost', reason: NODE_LOST_REASON });
	});

	it('ends a job once, and ignores what is told of it afterwards', () => {
		const live = feed(event('JobStopped', told('o-9001', MIG, { reason: 'stopped by its client' }), 4), event('JobStarted', told('o-9001', MIG), 6), event('JobFinished', told('o-9001', MIG), 8));
		const job = foldJobs(detail().jobs, live, MIG, 0).find((j) => j.order === 'o-9001');
		expect(job).toMatchObject({ outcome: 'stopped', ended_at: at(4), reason: 'stopped by its client' });
	});

	it('lists the jobs that run or pull before the ended ones, each newest first', () => {
		const live = feed(event('JobPlaced', told('o-new', MIG, { device: MIG_INSTANCES.smallTwo }), 2));
		const jobs = foldJobs(detail().jobs, live, MIG, 0);
		expect(jobs.map((j) => j.phase === 'ended')).toEqual([...jobs.map((j) => j.phase === 'ended')].sort((a, b) => Number(a) - Number(b)));
		expect(jobs[0]?.order).toBe('o-new');
		const live2 = jobs.filter((j) => j.phase !== 'ended').map((j) => j.queued_at);
		expect(live2).toEqual([...live2].sort().reverse());
	});

	it('orders served rows the same way, an ended one never before a running one', () => {
		const rows = detail().jobs;
		const shuffled = [...rows].reverse();
		expect(orderJobs(shuffled).map((j) => j.order)).toEqual(rows.map((j) => j.order));
		expect(rows.findIndex((j) => j.phase === 'ended')).toBeGreaterThan(rows.map((j) => j.phase).lastIndexOf('running'));
	});

	it("keeps the jobs of another node out of this node's list, and lists the newest queued first", () => {
		const live = feed(event('JobPlaced', told('o-other', HOSTED, { device: 'gpu-0' })), event('JobPlaced', told('o-here', MIG, { device: MIG_INSTANCES.smallTwo }), 2));
		const jobs = foldJobs(detail().jobs, live, MIG, 0);
		expect(jobs.some((j) => j.order === 'o-other')).toBe(false);
		expect(jobs[0]?.order).toBe('o-here');
	});

	it("carries a node's readings into its page, and its last seen into its key's last used unless the key is revoked", () => {
		const devices = mockDevices('mig');
		const live = feed(event('NodeReadingsReported', { node_id: MIG, node: 'n', driver: '1', devices, observed_at: at(15) }, 15));
		const folded = foldFleetNode(detail(), live, 0);
		expect(folded.node.observed_at).toBe(at(15));
		expect(folded.key?.last_used_at).toBe(at(15));
		const revoked = { ...detail(), key: { ...detail().key!, revoked_at: at(-1) } };
		expect(foldFleetNode(revoked, live, 0).key?.last_used_at).toBe(detail().key?.last_used_at);
	});

	it('is the reading itself when nothing was told after it', () => {
		const base = detail();
		expect(foldFleetNode(base, freshFleetLive(), 0)).toMatchObject({ node: base.node, jobs: base.jobs, key: base.key });
	});
});
