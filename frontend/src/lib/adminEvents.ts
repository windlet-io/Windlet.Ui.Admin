import type { CloudEventEnvelope, Device, FleetJob, FleetNode, FleetNodeDetail, FleetOrder, FleetOwner, JobOutcome, JobPhase, NodeState, NodeStatus } from './apiTypes';

export const NODE_LOST_REASON = 'the node that ran it was lost';

import { RecentIds } from './recentIds';

export const MAX_FACTS = 5000;

export const MAX_IDS = 2000;

interface Stamp {
	id: string;
	time: string;
}

const NODE_STATES: NodeState[] = ['registered', 'up', 'lost'];

const NODE_STATUSES: NodeStatus[] = ['onboarding', 'onboarded', 'open', 'closed', 'retired'];

export const NODE_PROGRESS_TYPES = ['ImagePulling', 'ImagePulled', 'JobStarted', 'JobFinished', 'JobFailed', 'JobStopped', 'JobStopping'] as const;

export type NodeProgressType = (typeof NODE_PROGRESS_TYPES)[number];

export type JobQueuedEvent = Stamp & { type: 'JobQueued'; order: string; account: string; size: string | null; asked?: string; image: string | null };

export type JobPlacedEvent = Stamp & { type: 'JobPlaced'; order: string; account: string; node_id: string; device: string | null; size: string | null; asked?: string; image: string | null };

export type JobProgressEvent = Stamp & { type: NodeProgressType; order: string; account: string; node_id: string; device: string | null; reason: string | null };

export type NodeRegisteredEvent = Stamp & { type: 'NodeRegistered'; node_id: string; node: string; owner: FleetOwner };

export type NodeStateChangedEvent = Stamp & { type: 'NodeStateChanged'; node_id: string; node: string; state: NodeState };

export type NodeStatusChangedEvent = Stamp & { type: 'NodeStatusChanged'; node_id: string; node: string; status: NodeStatus };

export type PlatformSettingSetEvent = Stamp & { type: 'PlatformSettingSet'; name: string };

export type AccountPriceSetEvent = Stamp & { type: 'AccountPriceSet'; account: string; name: string };
export type AccountSettingSetEvent = Stamp & { type: 'AccountSettingSet'; account: string; name: string };

export type AdminKeyRevokedEvent = Stamp & { type: 'AdminKeyRevoked'; admin: string };
export type AdminKeyIssuedEvent = Stamp & { type: 'AdminKeyIssued'; admin: string };
export type AdminRegistrationChangedEvent = Stamp & { type: 'AdminRegistrationChanged'; status: string; agent: string };

export const SUPPORT_TYPES = ['FeedbackSubmitted', 'SupportReplyPosted', 'SupportReplyEmailed', 'SupportReplyEmailRejected', 'SupportThreadClosed'] as const;

export type SupportFactEvent = Stamp & { type: (typeof SUPPORT_TYPES)[number]; account: string };

export function isSupportFact(fact: { type: string }): fact is SupportFactEvent {
	return (SUPPORT_TYPES as readonly string[]).includes(fact.type);
}

export function touchesThread(fact: { type: string; account?: string }, account: string): boolean {
	return isSupportFact(fact) && fact.account === account;
}

export type AdminFactEvent = AdminKeyRevokedEvent | AdminKeyIssuedEvent | AdminRegistrationChangedEvent | SupportFactEvent | JobQueuedEvent | JobPlacedEvent | JobProgressEvent | NodeRegisteredEvent | NodeStateChangedEvent | NodeStatusChangedEvent | PlatformSettingSetEvent | AccountPriceSetEvent | AccountSettingSetEvent;

export type AdminEvent = AdminFactEvent;

export type AdminFact = AdminFactEvent & { seq: number };

export interface FleetLive {
	ids: RecentIds;
	facts: AdminFact[];
	seq: number;
	trimmedSeq: number;
}

export function freshFleetLive(seq = 0): FleetLive {
	return { ids: new RecentIds(MAX_IDS), facts: [], seq, trimmedSeq: seq };
}

export function trimmedPast(live: FleetLive, since: number): boolean {
	return live.trimmedSeq > since;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

function ownerOf(v: unknown): FleetOwner | null {
	if (!v || typeof v !== 'object') return null;
	const o = v as Record<string, unknown>;
	if (o.kind === 'fleet') return { kind: 'fleet' };
	const account = text(o.account);
	return o.kind === 'hosted' && account ? { kind: 'hosted', account } : null;
}

export function parseAdminEvent(envelope: CloudEventEnvelope): AdminEvent | null {
	const { id, time, type, data: d } = envelope;
	const stamp = { id, time };
	if (type === 'NodeRegistered') {
		const node_id = text(d.node_id);
		const node = text(d.node);
		const owner = ownerOf(d.owner);
		return node_id && node && owner ? { ...stamp, type, node_id, node, owner } : null;
	}
	if (type === 'NodeStateChanged') {
		const node_id = text(d.node_id);
		const node = text(d.node);
		const state = d.state;
		return node_id && node && NODE_STATES.includes(state as NodeState) ? { ...stamp, type, node_id, node, state: state as NodeState } : null;
	}
	if (type === 'NodeStatusChanged') {
		const node_id = text(d.node_id);
		const node = text(d.node);
		const status = d.status;
		return node_id && node && NODE_STATUSES.includes(status as NodeStatus) ? { ...stamp, type, node_id, node, status: status as NodeStatus } : null;
	}
	if (type === 'AdminKeyRevoked' || type === 'AdminKeyIssued') {
		const admin = text(d.admin);
		return admin ? { ...stamp, type, admin } : null;
	}
	if (type === 'AdminRegistrationChanged') {
		const status = text(d.status);
		return status ? { ...stamp, type, status, agent: text(d.agent) ?? '' } : null;
	}
	if (type === 'PlatformSettingSet') {
		const name = text(d.name);
		return name ? { ...stamp, type, name } : null;
	}
	if (type === 'AccountPriceSet' || type === 'AccountSettingSet') {
		const account = text(d.account);
		const name = text(d.name);
		return account && name ? { ...stamp, type, account, name } : null;
	}
	if ((SUPPORT_TYPES as readonly string[]).includes(type)) {
		const account = text(d.account);
		return account ? { ...stamp, type: type as SupportFactEvent['type'], account } : null;
	}
	const order = text(d.order) ?? text(envelope.correlationid);
	const account = text(d.account);
	if (!order || !account) return null;
	const asked = text(d.asked);
	if (type === 'JobQueued') return { ...stamp, type, order, account, size: text(d.size), ...(asked ? { asked } : {}), image: text(d.image) };
	const node_id = text(d.node_id);
	if (!node_id) return null;
	if (type === 'JobPlaced') return { ...stamp, type, order, account, node_id, device: text(d.device), size: text(d.size), ...(asked ? { asked } : {}), image: text(d.image) };
	if ((NODE_PROGRESS_TYPES as readonly string[]).includes(type)) {
		return { ...stamp, type: type as NodeProgressType, order, account, node_id, device: text(d.device), reason: text(d.reason) };
	}
	return null;
}

export function applyAdminEvent(state: FleetLive, envelope: CloudEventEnvelope): FleetLive {
	if (state.ids.has(envelope.id)) return state;
	const event = parseAdminEvent(envelope);
	if (!event) return state;
	state.ids.add(envelope.id);
	const seq = state.seq + 1;
	const all = [...state.facts, { ...event, seq }];
	const dropped = Math.max(0, all.length - MAX_FACTS);
	return { ...state, seq, facts: dropped > 0 ? all.slice(dropped) : all, trimmedSeq: dropped > 0 ? (all[dropped - 1]?.seq ?? state.trimmedSeq) : state.trimmedSeq };
}

export function factsSince(live: FleetLive, seq: number): AdminFact[] {
	return live.facts.filter((f) => f.seq > seq);
}

function isEnd(type: string): boolean {
	return type === 'JobFinished' || type === 'JobFailed' || type === 'JobStopped';
}

function withOrder(orders: FleetOrder[], next: FleetOrder): FleetOrder[] {
	const i = orders.findIndex((o) => o.order === next.order);
	if (i === -1) return [...orders, next];
	const copy = orders.slice();
	copy[i] = next;
	return copy;
}

function foldOrders(node: FleetNode, fact: JobPlacedEvent | JobProgressEvent, time: string): FleetNode {
	if (isEnd(fact.type)) return { ...node, orders: node.orders.filter((o) => o.order !== fact.order) };
	const held = node.orders.find((o) => o.order === fact.order);
	if (fact.type === 'JobStopping') return node;
	if (fact.type === 'JobPlaced') {
		return { ...node, orders: withOrder(node.orders, { order: fact.order, account: fact.account, size: fact.size, ...(fact.asked ? { asked: fact.asked } : {}), phase: held?.phase ?? 'queued', device: fact.device, started_at: held?.started_at ?? null }) };
	}
	const running = fact.type === 'JobStarted' || held?.phase === 'running';
	return {
		...node,
		orders: withOrder(node.orders, {
			order: fact.order,
			account: fact.account,
			size: held?.size ?? null,
			...(held?.asked ? { asked: held.asked } : {}),
			phase: running ? 'running' : 'pulling',
			device: fact.device ?? held?.device ?? null,
			started_at: fact.type === 'JobStarted' ? (held?.started_at ?? time) : (held?.started_at ?? null)
		})
	};
}

export function foldFleet(rows: FleetNode[], live: FleetLive, since: number): FleetNode[] {
	const facts = factsSince(live, since);
	if (facts.length === 0) return rows;
	const nodes = new Map(rows.map((n) => [n.node_id, n]));
	for (const fact of facts) {
		if (fact.type === 'JobQueued' || fact.type === 'PlatformSettingSet' || fact.type === 'AccountPriceSet' || fact.type === 'AccountSettingSet' || fact.type === 'AdminKeyRevoked' || fact.type === 'AdminKeyIssued' || fact.type === 'AdminRegistrationChanged') continue;
		if (isSupportFact(fact)) continue;
		if (fact.type === 'NodeRegistered') {
			if (!nodes.has(fact.node_id)) {
				nodes.set(fact.node_id, { node_id: fact.node_id, name: fact.node, owner: fact.owner, status: null, on_market: true, holds_key: true, state: 'registered', driver: null, build: null, registered_at: fact.time, observed_at: null, devices: [], orders: [] });
			}
			continue;
		}
		const node = nodes.get(fact.node_id);
		if (!node) continue;
		if (fact.type === 'NodeStateChanged') nodes.set(fact.node_id, { ...node, state: fact.state });
		else if (fact.type === 'NodeStatusChanged') nodes.set(fact.node_id, { ...node, status: fact.status, on_market: fact.status === 'open', holds_key: fact.status === 'retired' ? false : node.holds_key || fact.status !== 'onboarding' });
		else nodes.set(fact.node_id, foldOrders(node, fact, fact.time));
	}
	return [...nodes.values()];
}

const PHASE_RANK: Record<JobPhase, number> = { queued: 0, pulling: 1, running: 2, ended: 3 };

const OUTCOME_OF: Record<string, JobOutcome> = { JobFinished: 'finished', JobFailed: 'failed', JobStopped: 'stopped' };

function queuedAt(live: FleetLive, order: string, fallback: string): string {
	const queued = live.facts.find((f) => f.type === 'JobQueued' && f.order === order);
	return queued?.time ?? fallback;
}

function advance(job: FleetJob, phase: JobPhase): FleetJob {
	return PHASE_RANK[phase] > PHASE_RANK[job.phase] && job.phase !== 'ended' ? { ...job, phase } : job;
}

export function orderJobs(jobs: FleetJob[]): FleetJob[] {
	return [...jobs].sort((a, b) => Number(b.phase !== 'ended') - Number(a.phase !== 'ended') || b.queued_at.localeCompare(a.queued_at));
}

export function foldJobs(rows: FleetJob[], live: FleetLive, nodeId: string, since: number): FleetJob[] {
	const facts = factsSince(live, since).filter((f): f is JobPlacedEvent & { seq: number } | JobProgressEvent & { seq: number } => 'node_id' in f && f.node_id === nodeId && 'order' in f);
	if (facts.length === 0) return rows;
	const jobs = new Map(rows.map((j) => [j.order, j]));
	for (const fact of facts) {
		const held = jobs.get(fact.order);
		if (held?.phase === 'ended') continue;
		const base: FleetJob = held ?? {
			order: fact.order,
			account: fact.account,
			size: null,
			phase: 'queued',
			device: null,
			image: null,
			queued_at: queuedAt(live, fact.order, fact.time),
			placed_at: null,
			started_at: null,
			ended_at: null,
			outcome: null,
			reason: null
		};
		let job: FleetJob = { ...base, device: fact.device ?? base.device };
		if (fact.type === 'JobPlaced') job = { ...job, size: fact.size ?? job.size, ...(fact.asked ? { asked: fact.asked } : {}), image: fact.image ?? job.image, placed_at: job.placed_at ?? fact.time };
		else if (fact.type === 'ImagePulling' || fact.type === 'ImagePulled') job = advance(job, 'pulling');
		else if (fact.type === 'JobStarted') job = { ...advance(job, 'running'), started_at: job.started_at ?? fact.time };
		else if (isEnd(fact.type)) {
			const outcome = fact.type === 'JobFailed' && fact.reason === NODE_LOST_REASON ? 'lost' : (OUTCOME_OF[fact.type] ?? null);
			job = { ...job, phase: 'ended', ended_at: fact.time, outcome, reason: fact.reason };
		}
		jobs.set(fact.order, job);
	}
	return orderJobs([...jobs.values()]);
}

export function foldFleetNode(detail: FleetNodeDetail, live: FleetLive, since: number): FleetNodeDetail {
	const [node] = foldFleet([detail.node], live, since);
	const jobs = foldJobs(detail.jobs, live, detail.node.node_id, since);
	return { node: node ?? detail.node, jobs, jobs_truncated: detail.jobs_truncated, key: detail.key };
}

export const READINGS_TYPE = 'NodeReadings';

export interface NodeReadings {
	node_id: string;
	driver: string | null;
	build: string | null;
	devices: Device[];
	download_bytes_per_second: number | null;
	download_measured_at: string | null;
	link_mbps: number | null;
	observed_at: string;
}

const whole = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

function isDevice(v: unknown): v is Device {
	if (!v || typeof v !== 'object') return false;
	const d = v as Record<string, unknown>;
	const memory = d.memory as Record<string, unknown> | null | undefined;
	return text(d.id) !== null && typeof d.name === 'string' && Array.isArray(d.compute) && d.compute.every((c) => !!c && typeof c === 'object' && typeof (c as Record<string, unknown>).api === 'string') && !!memory && typeof memory.total_bytes === 'number' && typeof memory.free_bytes === 'number';
}

export function readingsOf(data: Record<string, unknown>): NodeReadings | null {
	const node_id = text(data.node_id);
	const observed_at = text(data.observed_at);
	const devices = data.devices;
	if (!node_id || !observed_at || Number.isNaN(Date.parse(observed_at)) || !Array.isArray(devices) || !devices.every(isDevice)) return null;
	const measured = text(data.download_measured_at);
	return {
		node_id,
		driver: text(data.driver),
		build: text(data.build),
		devices,
		download_bytes_per_second: whole(data.download_bytes_per_second),
		download_measured_at: measured && !Number.isNaN(Date.parse(measured)) ? measured : null,
		link_mbps: whole(data.link_mbps),
		observed_at
	};
}

function newer(readings: NodeReadings, node: FleetNode): boolean {
	return node.observed_at === null || Date.parse(readings.observed_at) > Date.parse(node.observed_at);
}

export function withReadings(nodes: FleetNode[], readings: Record<string, NodeReadings>): FleetNode[] {
	return nodes.map((node) => {
		const r = readings[node.node_id];
		return r && newer(r, node)
			? { ...node, driver: r.driver, build: r.build, devices: r.devices, download_bytes_per_second: r.download_bytes_per_second, download_measured_at: r.download_measured_at, link_mbps: r.link_mbps, observed_at: r.observed_at }
			: node;
	});
}

export function withNodeReadings(detail: FleetNodeDetail, readings: Record<string, NodeReadings>): FleetNodeDetail {
	const [node] = withReadings([detail.node], readings);
	if (node === detail.node || !node) return detail;
	const key = detail.key;
	const seen = node.observed_at;
	const used = key && !key.revoked_at && seen && (!key.created_at || Date.parse(seen) >= Date.parse(key.created_at)) && (!key.last_used_at || Date.parse(seen) > Date.parse(key.last_used_at));
	return { ...detail, node, key: used ? { ...key, last_used_at: seen } : key };
}
