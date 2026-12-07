import { describe, expect, it } from 'vitest';
import { applyAdminEvent, freshFleetLive, foldFleet, foldFleetNode, foldJobs, MAX_FACTS, MAX_IDS, orderJobs, trimmedPast, NODE_LOST_REASON, parseAdminEvent, readingsOf, withNodeReadings, withReadings, type FleetLive, type NodeReadings, touchesThread } from './adminEvents';
import type { CloudEventEnvelope, FleetNode } from './apiTypes';
import { MIG_INSTANCES, MOCK_ACCOUNTS, MOCK_NODE_IDS, mockDevices, mockFleet, mockFleetNodeDetail, mockNode, reportedAs } from './mockFixtures';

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

	it("reads a platform setting's change by its name, and lays nothing of it over the fleet", () => {
		expect(parseAdminEvent(event('PlatformSettingSet', { name: 'registry.quota_bytes', value: '107374182400', set_by: 'a' }))).toMatchObject({ type: 'PlatformSettingSet', name: 'registry.quota_bytes' });
		expect(parseAdminEvent(event('PlatformSettingSet', { value: '1' }))).toBeNull();
		expect(parseAdminEvent(event('AdminKeyRevoked', { admin: 'subject-1' }))).toMatchObject({ type: 'AdminKeyRevoked', admin: 'subject-1' });
		expect(parseAdminEvent(event('AdminKeyRevoked', {}))).toBeNull();
		expect(parseAdminEvent(event('AdminKeyIssued', { admin: 'subject-1' }))).toMatchObject({ type: 'AdminKeyIssued', admin: 'subject-1' });
		expect(parseAdminEvent(event('AdminRegistrationChanged', { status: 'claimed', agent: 'Claude Code', event: 'AdminRegistrationClaimed' }))).toMatchObject({ type: 'AdminRegistrationChanged', status: 'claimed', agent: 'Claude Code' });
		expect(parseAdminEvent(event('AdminRegistrationChanged', { agent: 'Claude Code' }))).toBeNull();
		const rows = [mockNode('mig', NOW)];
		expect(foldFleet(rows, feed(event('PlatformSettingSet', { name: 'registry.quota_bytes' })), 0)).toEqual(rows);
	});

	it('reads what happened on a support thread by its account, whatever else it says, and lays nothing of it over the fleet', () => {
		for (const type of ['FeedbackSubmitted', 'SupportReplyPosted', 'SupportReplyEmailed', 'SupportReplyEmailRejected', 'SupportThreadClosed']) {
			expect(parseAdminEvent(event(type, { account: 'acct-1', message_id: 'm-1' }))).toMatchObject({ type, account: 'acct-1' });
			expect(parseAdminEvent(event(type, { message_id: 'm-1' }))).toBeNull();
		}
		const rows = [mockNode('mig', NOW)];
		expect(foldFleet(rows, feed(event('FeedbackSubmitted', { account: 'acct-1' })), 0)).toEqual(rows);
	});

	it("takes a support fact as touching one account's thread only", () => {
		expect(touchesThread({ type: 'SupportReplyEmailed', account: 'acct-1' }, 'acct-1')).toBe(true);
		expect(touchesThread({ type: 'SupportReplyEmailed', account: 'acct-2' }, 'acct-1')).toBe(false);
		expect(touchesThread({ type: 'AccountPriceSet', account: 'acct-1' }, 'acct-1')).toBe(false);
	});

	it("reads an account's price by its account and name, and lays nothing of it over the fleet", () => {
		expect(parseAdminEvent(event('AccountPriceSet', { account: 'acct-1', name: 'price.small.consumer.base', value: '20000', set_by: 'a' }))).toMatchObject({ type: 'AccountPriceSet', account: 'acct-1', name: 'price.small.consumer.base' });
		expect(parseAdminEvent(event('AccountPriceSet', { name: 'price.small.consumer.base' }))).toBeNull();
		expect(parseAdminEvent(event('AccountPriceSet', { account: 'acct-1' }))).toBeNull();
		const rows = [mockNode('mig', NOW)];
		expect(foldFleet(rows, feed(event('AccountPriceSet', { account: 'acct-1', name: 'price.small.consumer.base' })), 0)).toEqual(rows);
	});

	it("reads an account's own setting by its account and name, and lays nothing of it over the fleet (Windlet.Ui#47)", () => {
		expect(parseAdminEvent(event('AccountSettingSet', { account: 'acct-1', name: 'registry.quota_bytes', value: 'default', set_by: 'a' }))).toMatchObject({ type: 'AccountSettingSet', account: 'acct-1', name: 'registry.quota_bytes' });
		expect(parseAdminEvent(event('AccountSettingSet', { name: 'registry.quota_bytes' }))).toBeNull();
		const rows = [mockNode('mig', NOW)];
		expect(foldFleet(rows, feed(event('AccountSettingSet', { account: 'acct-1', name: 'registry.quota_bytes' })), 0)).toEqual(rows);
	});

	it('takes the order from the correlation id when the data does not name it', () => {
		const e = { ...event('JobStarted', { account: 'a', node_id: MIG }), correlationid: 'o-7' };
		expect(parseAdminEvent(e)).toMatchObject({ order: 'o-7' });
	});

	it('refuses what lacks the account or the node a fleet page needs, or is of another type, node readings included, since telemetry is never an event', () => {
		expect(parseAdminEvent(event('JobPlaced', { order: 'o-1', node_id: MIG }))).toBeNull();
		expect(parseAdminEvent(event('JobPlaced', { order: 'o-1', account: 'a' }))).toBeNull();
		expect(parseAdminEvent(event('NodeStateChanged', { node_id: MIG, node: 'n', state: 'sleeping' }))).toBeNull();
		expect(parseAdminEvent(event('NodeStatusChanged', { node_id: MIG, node: 'n', status: 'paused' }))).toBeNull();
		expect(parseAdminEvent(event('NodeRegistered', { node_id: MIG, node: 'n', owner: { kind: 'hosted' } }))).toBeNull();
		expect(parseAdminEvent(event('NodeReadingsReported', { node_id: MIG, node: 'n', observed_at: at(0), devices: [] }))).toBeNull();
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

	it('keeps the newest facts when a long-open page has been told more than it holds', () => {
		let live = freshFleetLive();
		for (let i = 0; i < MAX_FACTS + 3; i++) live = applyAdminEvent(live, event('NodeStateChanged', { node_id: MIG, node: 'n', state: i % 2 ? 'up' : 'lost' }, i, `e${i}`));
		expect(live.facts).toHaveLength(MAX_FACTS);
		expect(live.facts[0]?.seq).toBe(4);
		expect(live.facts.at(-1)?.seq).toBe(MAX_FACTS + 3);
		expect(live.trimmedSeq).toBe(3);
	});

	it('holds a bounded window of the ids it has seen, so a long-open page does not grow', () => {
		let live = freshFleetLive();
		for (let i = 0; i < MAX_IDS + 10; i++) {
			live = applyAdminEvent(live, event('NodeStateChanged', { node_id: MIG, node: 'n', state: i % 2 ? 'up' : 'lost' }, i, `r${i}`));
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

	it('lays a node status told after the reading over the node, with whether it takes orders and holds a key', () => {
		const rtx5090 = MOCK_NODE_IDS.rtx5090;
		const opened = foldFleet(rows(), feed(event('NodeStatusChanged', { node_id: rtx5090, node: 'n', status: 'open' })), 0);
		expect(find(opened, rtx5090)).toMatchObject({ status: 'open', on_market: true, holds_key: true });
		const retired = foldFleet(rows(), feed(event('NodeStatusChanged', { node_id: MIG, node: 'n', status: 'closed' }), event('NodeStatusChanged', { node_id: MIG, node: 'n', status: 'retired' })), 0);
		expect(find(retired, MIG)).toMatchObject({ status: 'retired', on_market: false, holds_key: false });
		const enrolling = MOCK_NODE_IDS.enrolling;
		const onboarded = foldFleet([...rows(), mockNode('enrolling', NOW)], feed(event('NodeStatusChanged', { node_id: enrolling, node: 'n', status: 'onboarded' })), 0);
		expect(find(onboarded, enrolling)).toMatchObject({ status: 'onboarded', on_market: false, holds_key: true });
		const started = foldFleet(rows(), feed(event('NodeStatusChanged', { node_id: enrolling, node: 'n', status: 'onboarding' })), 0);
		expect(started.some((x) => x.node_id === enrolling)).toBe(false);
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

	it('keeps what an order by an offer asked for on its node from its placing to its start, with no size', () => {
		const placed = event('JobPlaced', told('o-offer', MOCK_NODE_IDS.rtx5090, { device: 'gpu-0', asked: 'rtx-5090' }));
		const started = event('JobStarted', told('o-offer', MOCK_NODE_IDS.rtx5090, { device: 'gpu-0' }), 5);
		expect(parseAdminEvent(placed)).toMatchObject({ type: 'JobPlaced', size: null, asked: 'rtx-5090' });
		const ordersOn = (live: FleetLive) => find(foldFleet(rows(), live, 0), MOCK_NODE_IDS.rtx5090).orders;
		expect(ordersOn(feed(placed))[0]).toMatchObject({ order: 'o-offer', size: null, asked: 'rtx-5090', phase: 'queued' });
		expect(ordersOn(feed(placed, started))[0]).toMatchObject({ size: null, asked: 'rtx-5090', phase: 'running' });
	});

	it('puts an order on its node when it is placed, running when it starts, and takes it off when it ends', () => {
		const placed = event('JobPlaced', told('o-new', MOCK_NODE_IDS.rtx5090, { device: 'gpu-0', size: 'small' }));
		const started = event('JobStarted', told('o-new', MOCK_NODE_IDS.rtx5090, { device: 'gpu-0' }), 5);
		const ended = event('JobFinished', told('o-new', MOCK_NODE_IDS.rtx5090), 20);
		const ordersOn = (live: FleetLive) => find(foldFleet(rows(), live, 0), MOCK_NODE_IDS.rtx5090).orders;
		expect(ordersOn(feed(placed))).toEqual([{ order: 'o-new', account: MOCK_ACCOUNTS.renterThree, size: 'small', phase: 'queued', device: 'gpu-0', started_at: null }]);
		expect(ordersOn(feed(placed, event('ImagePulling', told('o-new', MOCK_NODE_IDS.rtx5090, { device: 'gpu-0' }), 2)))[0]).toMatchObject({ phase: 'pulling', size: 'small' });
		expect(ordersOn(feed(placed, started))[0]).toMatchObject({ phase: 'running', size: 'small', started_at: at(5) });
		expect(ordersOn(feed(placed, started, ended))).toEqual([]);
	});

	it('moves an order the reading already held from pulling to running, and ends it, without a placement', () => {
		const live = feed(event('JobStarted', told('o-9002', MIG, { device: MIG_INSTANCES.smallOne }), 3));
		expect(find(foldFleet(rows(), live, 0), MIG).orders.find((o) => o.order === 'o-9002')).toMatchObject({ phase: 'running', size: 'small', started_at: at(3) });
		const ended = feed(event('JobFailed', told('o-9002', MIG, { reason: NODE_LOST_REASON })));
		expect(find(foldFleet(rows(), ended, 0), MIG).orders.map((o) => o.order)).toEqual(['o-9001', 'o-9008']);
	});

	it('never lets a late pull put a running order back to pulling', () => {
		const live = feed(event('ImagePulling', told('o-9001', MIG)));
		expect(find(foldFleet(rows(), live, 0), MIG).orders.find((o) => o.order === 'o-9001')?.phase).toBe('running');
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
		expect(job).toMatchObject({ order: 'o-new', size: 'small', image: 'img', phase: 'queued', queued_at: at(-4), placed_at: at(1), started_at: null, ended_at: null, outcome: null });
	});

	it('takes what an order by an offer asked for from its placement, with no size, and keeps it as it runs', () => {
		const placed = event('JobPlaced', told('o-offer', MIG, { device: MIG_INSTANCES.smallTwo, asked: 'rtx-5090', image: 'img' }), 1);
		const started = event('JobStarted', told('o-offer', MIG, { device: MIG_INSTANCES.smallTwo }), 3);
		const [job] = foldJobs(detail().jobs, feed(placed, started), MIG, 0);
		expect(job).toMatchObject({ order: 'o-offer', size: null, asked: 'rtx-5090', phase: 'running' });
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

	it('keeps the truncation flag of the reading through the fold', () => {
		const truncated = { ...detail(), jobs_truncated: true };
		const live = feed(event('JobPlaced', told('o-new', MIG, { device: MIG_INSTANCES.smallTwo }), 2));
		expect(foldFleetNode(truncated, live, 0).jobs_truncated).toBe(true);
		expect(foldFleetNode(detail(), live, 0).jobs_truncated).toBe(false);
	});

	it('is the reading itself when nothing was told after it', () => {
		const base = detail();
		expect(foldFleetNode(base, freshFleetLive(), 0)).toMatchObject({ node: base.node, jobs: base.jobs, key: base.key });
	});
});

describe('readings', () => {
	const devices = mockDevices('rtx5090');
	const data = { node_id: MOCK_NODE_IDS.rtx5090, node: 'fleet-5090-1', account: 'x', driver: '581.10', build: 'abc', host_memory_bytes: 1, devices, observed_at: at(5) };

	it("reads a node's readings told on the stream", () => {
		expect(readingsOf(data)).toEqual({ node_id: MOCK_NODE_IDS.rtx5090, driver: '581.10', build: 'abc', devices, download_bytes_per_second: null, download_measured_at: null, link_mbps: null, observed_at: at(5) });
		expect(readingsOf({ ...data, driver: null, build: null })).toMatchObject({ driver: null, build: null });
		expect(readingsOf({ ...data, download_bytes_per_second: 12_500_000, download_measured_at: at(1), link_mbps: 1000 })).toMatchObject({
			download_bytes_per_second: 12_500_000,
			download_measured_at: at(1),
			link_mbps: 1000
		});
		expect(readingsOf({ ...data, download_bytes_per_second: -1, download_measured_at: 'soon', link_mbps: '1G' })).toMatchObject({
			download_bytes_per_second: null,
			download_measured_at: null,
			link_mbps: null
		});
	});

	it('refuses readings with no node, no time, or a device it cannot show', () => {
		expect(readingsOf({ ...data, node_id: '' })).toBeNull();
		expect(readingsOf({ ...data, observed_at: 'soon' })).toBeNull();
		expect(readingsOf({ ...data, devices: 'gpu' })).toBeNull();
		expect(readingsOf({ ...data, devices: [{ id: 'gpu-0', name: 'x', compute: [] }] })).toBeNull();
		for (const compute of [[null], [{}], [{ api: 5 }], ['cuda']]) expect(readingsOf({ ...data, devices: [{ ...devices[0]!, compute }] })).toBeNull();
		expect(readingsOf({ ...data, devices: [{ ...devices[0]!, compute: [{ api: 'cuda', version: '13.0' }] }] })?.devices[0]?.compute).toEqual([{ api: 'cuda', version: '13.0' }]);
	});

	it("lays readings newer than the node's own over it, a build it no longer reports included, and leaves older ones and other nodes alone", () => {
		const node = { ...mockNode('rtx5090', NOW), observed_at: at(0) };
		const other = mockNode('rtx4090', NOW);
		const busy = [reportedAs(devices[0]!, 'busy'), ...devices.slice(1)];
		const fresh: NodeReadings = { node_id: node.node_id, driver: '581.10', build: null, devices: busy, download_bytes_per_second: 12_500_000, download_measured_at: at(1), link_mbps: 1000, observed_at: at(5) };
		const [laid, left] = withReadings([node, other], { [node.node_id]: fresh });
		expect(laid).toEqual({ ...node, driver: '581.10', build: null, devices: busy, download_bytes_per_second: 12_500_000, download_measured_at: at(1), link_mbps: 1000, observed_at: at(5) });
		expect(left).toBe(other);
		const [kept] = withReadings([node], { [node.node_id]: { ...fresh, observed_at: '2026-10-26T11:59:59.9999999Z' } });
		expect(kept).toBe(node);
	});

	it("lays them over a node's detail, and keeps the detail when there are none", () => {
		const detail = mockFleetNodeDetail(MOCK_NODE_IDS.rtx5090, NOW)!;
		const fresh: NodeReadings = { node_id: detail.node.node_id, driver: null, build: null, devices, download_bytes_per_second: null, download_measured_at: null, link_mbps: null, observed_at: at(60) };
		expect(withNodeReadings(detail, { [detail.node.node_id]: fresh }).node.observed_at).toBe(at(60));
		expect(withNodeReadings(detail, {})).toBe(detail);
	});

	it("moves the node key's last use to readings observed after it and after the key was issued (Windlet.Ui#164)", () => {
		const detail = mockFleetNodeDetail(MOCK_NODE_IDS.rtx5090, NOW)!;
		const keyed = { ...detail, key: { label: 'rtx5090', created_at: at(0), last_used_at: at(1), revoked_at: null } };
		const fresh: NodeReadings = { node_id: detail.node.node_id, driver: null, build: null, devices, download_bytes_per_second: null, download_measured_at: null, link_mbps: null, observed_at: at(60) };
		expect(withNodeReadings(keyed, { [detail.node.node_id]: fresh }).key?.last_used_at).toBe(at(60));
		const later = { ...keyed, key: { ...keyed.key, created_at: at(120) } };
		expect(withNodeReadings(later, { [detail.node.node_id]: fresh }).key?.last_used_at).toBe(at(1));
		expect(withNodeReadings({ ...keyed, key: null }, { [detail.node.node_id]: fresh }).key).toBeNull();
		expect(withNodeReadings({ ...keyed, key: { ...keyed.key, revoked_at: at(2) } }, { [detail.node.node_id]: fresh }).key?.last_used_at).toBe(at(1));
	});
});
