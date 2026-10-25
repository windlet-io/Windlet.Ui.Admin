import type { CloudEventEnvelope, Device, FleetJob, FleetNode, FleetNodeDetail, FleetOrder, FleetOwner, JobOutcome, JobPhase, NodeState } from './apiTypes';

export const NODE_LOST_REASON = 'the node that ran it was lost';

export const MAX_FACTS = 5000;

const NODE_STATES: NodeState[] = ['registered', 'up', 'lost'];

export const NODE_PROGRESS_TYPES = ['ImagePulling', 'ImagePulled', 'JobStarted', 'JobFinished', 'JobFailed', 'JobStopped', 'JobStopping'] as const;

export type NodeProgressType = (typeof NODE_PROGRESS_TYPES)[number];

interface Stamp {
	id: string;
	time: string;
}

export type JobQueuedEvent = Stamp & { type: 'JobQueued'; order: string; account: string; size: string | null; image: string | null };

export type JobPlacedEvent = Stamp & { type: 'JobPlaced'; order: string; account: string; node_id: string; device: string | null; size: string | null; image: string | null };

export type JobProgressEvent = Stamp & { type: NodeProgressType; order: string; account: string; node_id: string; device: string | null; reason: string | null };

export type NodeRegisteredEvent = Stamp & { type: 'NodeRegistered'; node_id: string; node: string; owner: FleetOwner };

export type NodeStateChangedEvent = Stamp & { type: 'NodeStateChanged'; node_id: string; node: string; state: NodeState };

export type NodeReadingsEvent = Stamp & { type: 'NodeReadingsReported'; node_id: string; node: string; driver: string | null; devices: Device[]; observed_at: string };

export type AdminFactEvent = JobQueuedEvent | JobPlacedEvent | JobProgressEvent | NodeRegisteredEvent | NodeStateChangedEvent;

export type AdminEvent = AdminFactEvent | NodeReadingsEvent;

export type AdminFact = AdminFactEvent & { seq: number };

export type AdminReadings = NodeReadingsEvent & { seq: number };

export interface FleetLive {
	ids: ReadonlySet<string>;
	facts: AdminFact[];
	readings: Record<string, AdminReadings>;
	seq: number;
}

export const EMPTY_FLEET_LIVE: FleetLive = { ids: new Set(), facts: [], readings: {}, seq: 0 };

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

function isDevice(v: unknown): v is Device {
	if (!v || typeof v !== 'object') return false;
	const d = v as Record<string, unknown>;
	return typeof d.id === 'string' && typeof d.name === 'string' && !!d.memory && typeof d.memory === 'object';
}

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
	if (type === 'NodeReadingsReported') {
		const node_id = text(d.node_id);
		const node = text(d.node);
		const observed_at = text(d.observed_at);
		if (!node_id || !node || !observed_at || !Array.isArray(d.devices) || !d.devices.every(isDevice)) return null;
		return { ...stamp, type, node_id, node, driver: text(d.driver), devices: d.devices, observed_at };
	}
	const order = text(d.order) ?? text(envelope.correlationid);
	const account = text(d.account);
	if (!order || !account) return null;
	if (type === 'JobQueued') return { ...stamp, type, order, account, size: text(d.size), image: text(d.image) };
	const node_id = text(d.node_id);
	if (!node_id) return null;
	if (type === 'JobPlaced') return { ...stamp, type, order, account, node_id, device: text(d.device), size: text(d.size), image: text(d.image) };
	if ((NODE_PROGRESS_TYPES as readonly string[]).includes(type)) {
		return { ...stamp, type: type as NodeProgressType, order, account, node_id, device: text(d.device), reason: text(d.reason) };
	}
	return null;
}

export function applyAdminEvent(state: FleetLive, envelope: CloudEventEnvelope): FleetLive {
	if (state.ids.has(envelope.id)) return state;
	const event = parseAdminEvent(envelope);
	if (!event) return state;
	const ids = new Set(state.ids).add(envelope.id);
	const seq = state.seq + 1;
	if (event.type === 'NodeReadingsReported') {
		const held = state.readings[event.node_id];
		if (held && Date.parse(held.observed_at) > Date.parse(event.observed_at)) return { ...state, ids };
		return { ...state, ids, seq, readings: { ...state.readings, [event.node_id]: { ...event, seq } } };
	}
	const facts = [...state.facts, { ...event, seq }];
	return { ...state, ids, seq, facts: facts.length > MAX_FACTS ? facts.slice(facts.length - MAX_FACTS) : facts };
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
		return { ...node, orders: withOrder(node.orders, { order: fact.order, account: fact.account, size: fact.size, phase: 'pulling', device: fact.device, started_at: held?.started_at ?? null }) };
	}
	const running = fact.type === 'JobStarted' || held?.phase === 'running';
	return {
		...node,
		orders: withOrder(node.orders, {
			order: fact.order,
			account: fact.account,
			size: held?.size ?? null,
			phase: running ? 'running' : 'pulling',
			device: fact.device ?? held?.device ?? null,
			started_at: fact.type === 'JobStarted' ? (held?.started_at ?? time) : (held?.started_at ?? null)
		})
	};
}

export function foldFleet(rows: FleetNode[], live: FleetLive, since: number): FleetNode[] {
	const facts = factsSince(live, since);
	const readings = Object.values(live.readings).filter((r) => r.seq > since);
	if (facts.length === 0 && readings.length === 0) return rows;
	const nodes = new Map(rows.map((n) => [n.node_id, n]));
	for (const fact of facts) {
		if (fact.type === 'JobQueued') continue;
		if (fact.type === 'NodeRegistered') {
			if (!nodes.has(fact.node_id)) {
				nodes.set(fact.node_id, { node_id: fact.node_id, name: fact.node, owner: fact.owner, state: 'registered', driver: null, registered_at: fact.time, observed_at: null, devices: [], orders: [] });
			}
			continue;
		}
		const node = nodes.get(fact.node_id);
		if (!node) continue;
		if (fact.type === 'NodeStateChanged') nodes.set(fact.node_id, { ...node, state: fact.state });
		else nodes.set(fact.node_id, foldOrders(node, fact, fact.time));
	}
	for (const reading of readings) {
		const node = nodes.get(reading.node_id);
		if (node) nodes.set(reading.node_id, { ...node, driver: reading.driver, devices: reading.devices, observed_at: reading.observed_at });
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
		if (fact.type === 'JobPlaced') job = { ...advance(job, 'pulling'), size: fact.size ?? job.size, image: fact.image ?? job.image, placed_at: job.placed_at ?? fact.time };
		else if (fact.type === 'ImagePulling' || fact.type === 'ImagePulled') job = advance(job, 'pulling');
		else if (fact.type === 'JobStarted') job = { ...advance(job, 'running'), started_at: job.started_at ?? fact.time };
		else if (isEnd(fact.type)) {
			const outcome = fact.type === 'JobFailed' && fact.reason === NODE_LOST_REASON ? 'lost' : (OUTCOME_OF[fact.type] ?? null);
			job = { ...job, phase: 'ended', ended_at: fact.time, outcome, reason: fact.reason };
		}
		jobs.set(fact.order, job);
	}
	return [...jobs.values()].sort((a, b) => b.queued_at.localeCompare(a.queued_at));
}

export function foldFleetNode(detail: FleetNodeDetail, live: FleetLive, since: number): FleetNodeDetail {
	const [node] = foldFleet([detail.node], live, since);
	const jobs = foldJobs(detail.jobs, live, detail.node.node_id, since);
	const seen = node?.observed_at ?? null;
	const key =
		detail.key && !detail.key.revoked_at && seen && (detail.key.last_used_at === null || Date.parse(seen) > Date.parse(detail.key.last_used_at))
			? { ...detail.key, last_used_at: seen }
			: detail.key;
	return { node: node ?? detail.node, jobs, key };
}
