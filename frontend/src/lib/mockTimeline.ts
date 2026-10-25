import type { CloudEventEnvelope } from './apiTypes';
import { NODE_LOST_REASON } from './adminEvents';
import { MIG_INSTANCES, MOCK_ACCOUNTS, MOCK_NODE_IDS, MOCK_NODE_NAMES, MOCK_ORDERS, mockDevices, type DeviceLoad, type MockNodeKey } from './mockFixtures';

export interface TimedEvent {
	at: number;
	event: CloudEventEnvelope;
}

export const MOCK_SOURCE = 'io.windlet.platform';

const S = 1000;

const READING_EVERY = 5;
const READINGS_UNTIL = 90;

const FIRST = { order: 'o-9101', account: MOCK_ACCOUNTS.renterThree, size: 'small', image: 'ghcr.io/example/render:latest', node: 'rtx5090' as MockNodeKey, device: 'gpu-0' };
const FIRST_RUN = { queued: 6, placed: 8, pulling: 9, pulled: 13, started: 14, finished: 40 };
const SECOND = { order: 'o-9102', account: MOCK_ACCOUNTS.renterTwo, size: 'small', image: 'ghcr.io/example/notebook:latest', node: 'mig' as MockNodeKey, device: MIG_INSTANCES.smallTwo };
const SECOND_RUN = { queued: 20, placed: 22, pulling: 23, pulled: 27, started: 28, failed: 55 };
const ENROLLING = { up: 12 };
const REVIVED = { at: 3 };
const HOSTED_LOST = 70;

type Step = { at: number; type: string; data: Record<string, unknown>; correlationid?: string };

type Run = { order: string; account: string; size: string; image: string; node: MockNodeKey; device: string };

function facts(run: Run, at: { queued: number; placed: number; pulling: number; pulled: number; started: number }): Step[] {
	const node = { node_id: MOCK_NODE_IDS[run.node], peer: MOCK_NODE_NAMES[run.node] };
	const fact = (s: number, type: string, data: Record<string, unknown>): Step => ({ at: s * S, type, data, correlationid: run.order });
	const told = { job: run.order, order: run.order, account: run.account, ...node };
	return [
		fact(at.queued, 'JobQueued', { order: run.order, account: run.account, cloud: 'windlet', size: run.size, image: run.image, attempt: 1 }),
		fact(at.placed, 'JobPlaced', { ...told, device: run.device, image: run.image, size: run.size }),
		fact(at.pulling, 'ImagePulling', { ...told, image: run.image }),
		fact(at.pulled, 'ImagePulled', { ...told, image: run.image }),
		fact(at.started, 'JobStarted', { ...told, device: run.device, image: run.image })
	];
}

function readings(node: MockNodeKey, load: (second: number) => DeviceLoad, from: number): Step[] {
	const steps: Step[] = [];
	for (let second = from; second <= READINGS_UNTIL; second += READING_EVERY) {
		steps.push({
			at: second * S,
			type: 'NodeReadingsReported',
			data: { node_id: MOCK_NODE_IDS[node], node: MOCK_NODE_NAMES[node], driver: '580.95', devices: mockDevices(node, load(second)), observed_at: '' },
			correlationid: MOCK_NODE_IDS[node]
		});
	}
	return steps;
}

const migBusy = (second: number): string[] => [
	...(second < 30 ? [MIG_INSTANCES.large] : []),
	MIG_INSTANCES.smallOne,
	...(second >= SECOND_RUN.started && second < SECOND_RUN.failed ? [MIG_INSTANCES.smallTwo] : [])
];

const wave = (second: number) => 60 + ((second * 7) % 35);

export function buildTimeline(t0: number): TimedEvent[] {
	const steps: Step[] = [
		{ at: REVIVED.at * S, type: 'NodeStateChanged', data: { node_id: MOCK_NODE_IDS.rtx3090, node: MOCK_NODE_NAMES.rtx3090, state: 'up' }, correlationid: MOCK_NODE_IDS.rtx3090 },
		...readings('rtx3090', () => ({ busy: [], utilisation: 0 }), REVIVED.at + 2),
		{
			at: 5 * S,
			type: 'NodeRegistered',
			data: { node_id: MOCK_NODE_IDS.enrolling, node: MOCK_NODE_NAMES.enrolling, owner: { kind: 'fleet' } },
			correlationid: MOCK_NODE_IDS.enrolling
		},
		{ at: ENROLLING.up * S, type: 'NodeStateChanged', data: { node_id: MOCK_NODE_IDS.enrolling, node: MOCK_NODE_NAMES.enrolling, state: 'up' }, correlationid: MOCK_NODE_IDS.enrolling },
		...readings('enrolling', () => ({ busy: [], utilisation: 0 }), ENROLLING.up + 2),
		...facts(FIRST, FIRST_RUN),
		{ at: FIRST_RUN.finished * S, type: 'JobFinished', data: { job: FIRST.order, order: FIRST.order, account: FIRST.account, node_id: MOCK_NODE_IDS[FIRST.node], peer: MOCK_NODE_NAMES[FIRST.node], exit_code: 0 }, correlationid: FIRST.order },
		...facts(SECOND, SECOND_RUN),
		{
			at: SECOND_RUN.failed * S,
			type: 'JobFailed',
			data: { job: SECOND.order, order: SECOND.order, account: SECOND.account, node_id: MOCK_NODE_IDS[SECOND.node], peer: MOCK_NODE_NAMES[SECOND.node], reason: 'the job exited with code 137' },
			correlationid: SECOND.order
		},
		{
			at: 6 * S,
			type: 'JobStarted',
			data: { job: MOCK_ORDERS.onSmall, order: MOCK_ORDERS.onSmall, account: MOCK_ACCOUNTS.renterTwo, node_id: MOCK_NODE_IDS.mig, peer: MOCK_NODE_NAMES.mig, device: MIG_INSTANCES.smallOne },
			correlationid: MOCK_ORDERS.onSmall
		},
		{
			at: 30 * S,
			type: 'JobFinished',
			data: { job: MOCK_ORDERS.onLarge, order: MOCK_ORDERS.onLarge, account: MOCK_ACCOUNTS.renterOne, node_id: MOCK_NODE_IDS.mig, peer: MOCK_NODE_NAMES.mig, exit_code: 0 },
			correlationid: MOCK_ORDERS.onLarge
		},
		...readings('mig', (second) => ({ busy: migBusy(second), utilisation: wave(second) }), 1),
		...readings('rtx5090', (second) => ({ busy: second >= FIRST_RUN.started && second < FIRST_RUN.finished ? ['gpu-0'] : [], utilisation: wave(second) }), 2),
		...readings('rtx4090', (second) => ({ busy: second < HOSTED_LOST ? ['gpu-0'] : [], utilisation: wave(second + 3) }), 3).filter((s) => s.at < HOSTED_LOST * S),
		{ at: HOSTED_LOST * S, type: 'NodeStateChanged', data: { node_id: MOCK_NODE_IDS.rtx4090, node: MOCK_NODE_NAMES.rtx4090, state: 'lost' }, correlationid: MOCK_NODE_IDS.rtx4090 },
		{
			at: HOSTED_LOST * S,
			type: 'JobFailed',
			data: { job: MOCK_ORDERS.onHosted, order: MOCK_ORDERS.onHosted, account: MOCK_ACCOUNTS.renterOne, node_id: MOCK_NODE_IDS.rtx4090, peer: MOCK_NODE_NAMES.rtx4090, reason: NODE_LOST_REASON },
			correlationid: MOCK_ORDERS.onHosted
		}
	];
	return steps
		.map((step, i) => ({ step, i }))
		.sort((a, b) => a.step.at - b.step.at || a.i - b.i)
		.map(({ step }, n) => {
			const time = new Date(t0 + step.at).toISOString();
			const data = step.type === 'NodeReadingsReported' ? { ...step.data, observed_at: time } : step.data;
			const event: CloudEventEnvelope = { id: String(n + 1), type: step.type, time, source: MOCK_SOURCE, data };
			if (step.correlationid) event.correlationid = step.correlationid;
			return { at: step.at, event };
		});
}
