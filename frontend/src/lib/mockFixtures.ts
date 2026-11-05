import { orderJobs } from './adminEvents';
import type { Device, FleetJob, FleetNode, FleetNodeDetail, FleetOrder, NodeKey, SetFilter, SetOffer } from './apiTypes';

export const GIB = 1024 ** 3;

export const MOCK_DRIVER = '580.95';

export const MOCK_BUILD = '0123456789abcdef0123456789abcdef01234567';

export const MOCK_USER_CODE = 'XKCD7946';
export const MOCK_REGISTRATION_ID = '00000000-0000-4000-8000-0000000000b1';
export const MOCK_AGENT_LABEL = 'Claude on a fake laptop';

export const MOCK_ACCOUNTS = {
	hostOne: 'acct-host-01',
	hostTwo: 'acct-host-02',
	renterOne: 'acct-renter-01',
	renterTwo: 'acct-renter-02',
	renterThree: 'acct-renter-03'
} as const;

export const MOCK_NODE_IDS = {
	mig: '00000000-0000-4000-8000-0000000001a1',
	rtx5090: '00000000-0000-4000-8000-0000000001a2',
	rtx4090: '00000000-0000-4000-8000-0000000001a3',
	rtx3090: '00000000-0000-4000-8000-0000000001a4',
	enrolling: '00000000-0000-4000-8000-0000000001a5'
} as const;

export const MOCK_NODE_NAMES = {
	mig: 'fleet-a100-1',
	rtx5090: 'fleet-5090-1',
	rtx4090: 'host-4090-1',
	rtx3090: 'host-3090-2',
	enrolling: 'fleet-a6000-2'
} as const;

export type MockNodeKey = keyof typeof MOCK_NODE_IDS;

export const MIG_INSTANCES = {
	large: 'MIG-00000000-0000-4000-8000-000000000b01',
	medium: 'MIG-00000000-0000-4000-8000-000000000b02',
	smallOne: 'MIG-00000000-0000-4000-8000-000000000b03',
	smallTwo: 'MIG-00000000-0000-4000-8000-000000000b04'
} as const;

export const MOCK_ORDERS = {
	onLarge: 'o-9001',
	onSmall: 'o-9002',
	onHosted: 'o-9003',
	lostWithNode: 'o-9004',
	finished: 'o-9005',
	failed: 'o-9006',
	stopped: 'o-9007',
	placed: 'o-9008'
} as const;

const MINUTE = 60_000;

const iso = (ms: number) => new Date(ms).toISOString();

function gpu(id: string, name: string, totalGib: number, overrides: Partial<Device> = {}): Device {
	return {
		id,
		vendor: 'nvidia',
		name,
		memory: { total_bytes: Math.round(totalGib * GIB), free_bytes: Math.round(totalGib * GIB) },
		compute: [{ api: 'cuda', version: '13.0' }],
		temperature_c: 36,
		power_w: 24,
		utilisation_pct: 0,
		slicing: 'none',
		isolation: 'user-namespace',
		availability: { state: 'free' },
		...overrides
	};
}

function instance(id: string, profile: string, totalGib: number, overrides: Partial<Device> = {}): Device {
	return gpu(id, `NVIDIA A100-SXM4-80GB MIG ${profile}`, totalGib, { slicing: 'mig', temperature_c: null, power_w: null, utilisation_pct: null, ...overrides });
}

function hostCpu(): Device {
	return {
		id: 'cpu',
		vendor: 'cpu',
		name: 'Host CPU',
		memory: { total_bytes: 64 * GIB, free_bytes: 48 * GIB },
		compute: [{ api: 'cpu' }],
		temperature_c: null,
		power_w: null,
		utilisation_pct: 6,
		isolation: 'user-namespace',
		availability: { state: 'free' }
	};
}

const busy = (): Pick<Device, 'availability'> => ({ availability: { state: 'busy', reason: 'running a workload' } });

export interface DeviceLoad {
	busy: readonly string[];
	utilisation: number;
}

const IDLE: DeviceLoad = { busy: [], utilisation: 0 };

export const STARTING_LOAD: Record<MockNodeKey, DeviceLoad> = {
	mig: { busy: [MIG_INSTANCES.large, MIG_INSTANCES.smallOne], utilisation: 71 },
	rtx5090: IDLE,
	rtx4090: { busy: ['gpu-0'], utilisation: 88 },
	rtx3090: IDLE,
	enrolling: IDLE
};

export function mockDevices(node: MockNodeKey, load: DeviceLoad = STARTING_LOAD[node]): Device[] {
	const taken = (id: string): Partial<Device> => (load.busy.includes(id) ? busy() : {});
	const loaded = (id: string, memoryGib: number, totalGib: number): Partial<Device> =>
		load.busy.includes(id)
			? {
					...busy(),
					utilisation_pct: load.utilisation,
					temperature_c: 58,
					power_w: 310,
					memory: { total_bytes: Math.round(totalGib * GIB), free_bytes: Math.round((totalGib - memoryGib) * GIB) }
				}
			: {};
	switch (node) {
		case 'mig':
			return [
				instance(MIG_INSTANCES.large, '3g.40gb', 39.25, { ...taken(MIG_INSTANCES.large), memory: memoryOf(MIG_INSTANCES.large, load, 39.25, 22) }),
				instance(MIG_INSTANCES.medium, '2g.20gb', 19.5, taken(MIG_INSTANCES.medium)),
				instance(MIG_INSTANCES.smallOne, '1g.10gb', 9.5, { ...taken(MIG_INSTANCES.smallOne), memory: memoryOf(MIG_INSTANCES.smallOne, load, 9.5, 4) }),
				instance(MIG_INSTANCES.smallTwo, '1g.10gb', 9.5, taken(MIG_INSTANCES.smallTwo)),
				hostCpu()
			];
		case 'rtx5090':
			return [gpu('gpu-0', 'NVIDIA GeForce RTX 5090', 32, loaded('gpu-0', 20, 32)), hostCpu()];
		case 'rtx4090':
			return [gpu('gpu-0', 'NVIDIA GeForce RTX 4090', 24, loaded('gpu-0', 6, 24)), hostCpu()];
		case 'rtx3090':
			return [gpu('gpu-0', 'NVIDIA GeForce RTX 3090', 24, loaded('gpu-0', 6, 24))];
		case 'enrolling':
			return [gpu('gpu-0', 'NVIDIA RTX A6000', 48), hostCpu()];
	}
}

export function reportedAs(device: Device, state: 'busy' | 'free'): Device {
	const total = device.memory.total_bytes;
	const memory = { total_bytes: total, free_bytes: state === 'busy' ? Math.round(total * (device.slicing === 'mig' ? 0.55 : 0.65)) : total };
	const availability: Device['availability'] = state === 'busy' ? { state: 'busy', reason: 'running a workload' } : { state: 'free' };
	if (device.slicing === 'mig') return { ...device, availability, memory };
	return { ...device, availability, memory, utilisation_pct: state === 'busy' ? 80 : 0, temperature_c: state === 'busy' ? 58 : 36, power_w: state === 'busy' ? 310 : 24 };
}

function memoryOf(id: string, load: DeviceLoad, totalGib: number, usedGib: number): Device['memory'] {
	const used = load.busy.includes(id) ? usedGib : 0;
	return { total_bytes: Math.round(totalGib * GIB), free_bytes: Math.round((totalGib - used) * GIB) };
}

export function mockOrdersOn(node: MockNodeKey, now: number): FleetOrder[] {
	switch (node) {
		case 'mig':
			return [
				{ order: MOCK_ORDERS.onLarge, account: MOCK_ACCOUNTS.renterOne, size: 'medium', phase: 'running', device: MIG_INSTANCES.large, started_at: iso(now - 8 * MINUTE) },
				{ order: MOCK_ORDERS.onSmall, account: MOCK_ACCOUNTS.renterTwo, size: 'small', phase: 'pulling', device: MIG_INSTANCES.smallOne, started_at: null },
				{ order: MOCK_ORDERS.placed, account: MOCK_ACCOUNTS.renterThree, size: 'small', phase: 'queued', device: MIG_INSTANCES.medium, started_at: null }
			];
		case 'rtx4090':
			return [{ order: MOCK_ORDERS.onHosted, account: MOCK_ACCOUNTS.renterOne, size: 'small', phase: 'running', device: 'gpu-0', started_at: iso(now - 3 * MINUTE) }];
		default:
			return [];
	}
}

export function mockNode(node: MockNodeKey, now: number): FleetNode {
	const base = { node_id: MOCK_NODE_IDS[node], name: MOCK_NODE_NAMES[node], devices: node === 'enrolling' ? [] : mockDevices(node), orders: mockOrdersOn(node, now) };
	switch (node) {
		case 'mig':
			return { ...base, owner: { kind: 'fleet' }, status: 'open', on_market: true, holds_key: true, state: 'up', driver: MOCK_DRIVER, build: MOCK_BUILD, registered_at: iso(now - 9 * 24 * 60 * MINUTE), observed_at: iso(now - 4000) };
		case 'rtx5090':
			return { ...base, owner: { kind: 'fleet' }, status: 'closed', on_market: false, holds_key: true, state: 'up', driver: MOCK_DRIVER, build: MOCK_BUILD, registered_at: iso(now - 6 * 24 * 60 * MINUTE), observed_at: iso(now - 2000) };
		case 'rtx4090':
			return { ...base, owner: { kind: 'hosted', account: MOCK_ACCOUNTS.hostOne }, status: null, on_market: true, holds_key: true, state: 'up', driver: MOCK_DRIVER, build: MOCK_BUILD, registered_at: iso(now - 3 * 24 * 60 * MINUTE), observed_at: iso(now - 3000) };
		case 'rtx3090':
			return { ...base, owner: { kind: 'hosted', account: MOCK_ACCOUNTS.hostTwo }, status: null, on_market: true, holds_key: true, state: 'lost', driver: MOCK_DRIVER, build: null, registered_at: iso(now - 12 * 24 * 60 * MINUTE), observed_at: iso(now - 20 * MINUTE) };
		case 'enrolling':
			return { ...base, owner: { kind: 'fleet' }, status: 'onboarding', on_market: false, holds_key: false, state: 'registered', driver: null, build: null, registered_at: iso(now - MINUTE), observed_at: null };
	}
}

export const MOCK_FLEET_NODES: MockNodeKey[] = ['mig', 'rtx5090', 'rtx4090', 'rtx3090'];

export function mockFleet(now: number): FleetNode[] {
	return MOCK_FLEET_NODES.map((key) => mockNode(key, now));
}

function job(order: string, account: string, overrides: Partial<FleetJob>): FleetJob {
	return {
		order,
		account,
		size: 'small',
		phase: 'ended',
		device: 'gpu-0',
		image: 'ghcr.io/example/infer:latest',
		queued_at: iso(0),
		placed_at: iso(0),
		started_at: iso(0),
		ended_at: iso(0),
		outcome: 'finished',
		reason: null,
		...overrides
	};
}

export function mockJobsOn(node: MockNodeKey, now: number): FleetJob[] {
	const ago = (minutes: number) => iso(now - minutes * MINUTE);
	switch (node) {
		case 'mig':
			return [
				job(MOCK_ORDERS.placed, MOCK_ACCOUNTS.renterThree, { phase: 'queued', device: MIG_INSTANCES.medium, queued_at: ago(0.6), placed_at: ago(0.2), started_at: null, ended_at: null, outcome: null }),
				job(MOCK_ORDERS.onSmall, MOCK_ACCOUNTS.renterTwo, { phase: 'pulling', device: MIG_INSTANCES.smallOne, queued_at: ago(1), placed_at: ago(0.5), started_at: null, ended_at: null, outcome: null }),
				job(MOCK_ORDERS.onLarge, MOCK_ACCOUNTS.renterOne, { size: 'medium', phase: 'running', device: MIG_INSTANCES.large, queued_at: ago(9), placed_at: ago(8.5), started_at: ago(8), ended_at: null, outcome: null }),
				job(MOCK_ORDERS.finished, MOCK_ACCOUNTS.renterThree, { size: 'medium', device: MIG_INSTANCES.medium, queued_at: ago(95), placed_at: ago(94), started_at: ago(93), ended_at: ago(61) }),
				job(MOCK_ORDERS.failed, MOCK_ACCOUNTS.renterTwo, { device: MIG_INSTANCES.smallTwo, image: 'ghcr.io/example/notebook:latest', queued_at: ago(140), placed_at: ago(139), started_at: ago(138), ended_at: ago(137), outcome: 'failed', reason: 'the job exited with code 137' })
			];
		case 'rtx4090':
			return [
				job(MOCK_ORDERS.onHosted, MOCK_ACCOUNTS.renterOne, { phase: 'running', queued_at: ago(4), placed_at: ago(3.5), started_at: ago(3), ended_at: null, outcome: null }),
				job(MOCK_ORDERS.stopped, MOCK_ACCOUNTS.renterThree, { size: 'medium', queued_at: ago(300), placed_at: ago(299), started_at: ago(298), ended_at: ago(280), outcome: 'stopped', reason: 'stopped by its client' })
			];
		case 'rtx3090':
			return [
				job(MOCK_ORDERS.lostWithNode, MOCK_ACCOUNTS.renterTwo, {
					queued_at: ago(40),
					placed_at: ago(39),
					started_at: ago(38),
					ended_at: ago(20),
					outcome: 'lost',
					reason: 'the node that ran it was lost'
				})
			];
		default:
			return [];
	}
}

export function mockNodeKey(node: MockNodeKey, now: number): NodeKey | null {
	if (node === 'enrolling') return null;
	const fleet = mockNode(node, now);
	return { label: fleet.name, created_at: fleet.registered_at, last_used_at: fleet.observed_at, revoked_at: null };
}

export function mockFleetNodeDetail(id: string, now: number): FleetNodeDetail | null {
	const key = (Object.keys(MOCK_NODE_IDS) as MockNodeKey[]).find((k) => MOCK_NODE_IDS[k] === id);
	if (!key || !(MOCK_FLEET_NODES as string[]).includes(key)) return null;
	return { node: mockNode(key, now), jobs: orderJobs(mockJobsOn(key, now)), jobs_truncated: false, key: mockNodeKey(key, now) };
}

export const MOCK_PLATFORM_SETTINGS = [
	{
		name: 'registry.quota_bytes',
		category: 'Storage',
		label: 'Registry quota per account',
		description: "What each account may keep in the platform's image registry, its images' layers counted once each. Not enforced yet: no push is refused for it.",
		type: 'integer' as const,
		unit: 'bytes' as const,
		default: 50 * GIB,
		minimum: GIB,
		maximum: 10 * 1024 * GIB
	},
	{
		name: 'console.model',
		category: 'Console',
		label: 'Console model',
		description: 'The model the Console runs on, for every person, on the platform\'s key and on a person\'s own.',
		type: 'text' as const,
		unit: 'name',
		default: 'gpt-5.6-luna',
		minimum: null,
		maximum: null
	},
	{
		name: 'console.turns_per_day',
		category: 'Console',
		label: 'Console turns per person per day',
		description: 'How many turns of the Console one person starts in a day, whichever key pays for them.',
		type: 'integer' as const,
		unit: 'turns',
		default: 100,
		minimum: 1,
		maximum: 100000
	}
];

export const MOCK_CURRENCY = 'EUR';

export const MOCK_OFFERS: SetOffer[] = [
	{ Id: 'rtx-3090', Model: 'RTX 3090', Description: 'Inference of most open models at 4-bit, at the lowest price.', DeviceNames: ['NVIDIA GeForce RTX 3090'], MemoryBytes: 24 * GIB, ComputeApi: 'cuda', ComputeVersion: '12', HostMemoryBytes: 24 * GIB, DiskBytes: 50 * GIB, PricePerSecond: 0.00008 },
	{ Id: 'rtx-4090', Model: 'RTX 4090', Description: 'The same 24 GB as a 3090, on the generation after it.', DeviceNames: ['NVIDIA GeForce RTX 4090'], MemoryBytes: 24 * GIB, ComputeApi: 'cuda', ComputeVersion: '12', HostMemoryBytes: 24 * GIB, DiskBytes: 50 * GIB, PricePerSecond: 0.00022 },
	{ Id: 'rtx-5090', Model: 'RTX 5090', Description: 'Larger models and longer renders, with 32 GB of device memory.', DeviceNames: ['NVIDIA GeForce RTX 5090'], MemoryBytes: 32 * GIB, ComputeApi: 'cuda', ComputeVersion: '12.8', HostMemoryBytes: 28 * GIB, DiskBytes: 80 * GIB, PricePerSecond: 0.00019 },
	{ Id: 'a100-80gb', Model: 'A100', Description: 'A data-centre card with 80 GB.', DeviceNames: ['NVIDIA A100 80GB PCIe', 'NVIDIA A100-SXM4-80GB'], MemoryBytes: 80 * GIB, ComputeApi: 'cuda', ComputeVersion: '12', HostMemoryBytes: 48 * GIB, DiskBytes: 150 * GIB, PricePerSecond: 0.0006 }
];

export const MOCK_FILTERS: SetFilter[] = [
	{ Id: 'cuda-24gb', Description: 'Any CUDA card with 24 GB or more: whichever is free first, at its own price.', MemoryBytes: 24 * GIB, ComputeApi: 'cuda', ComputeVersion: '12', HostMemoryBytes: 24 * GIB, DiskBytes: 50 * GIB },
	{ Id: 'cuda-32gb', Description: 'Any CUDA card with 32 GB or more: whichever is free first, at its own price.', MemoryBytes: 32 * GIB, ComputeApi: 'cuda', ComputeVersion: '12', HostMemoryBytes: 28 * GIB, DiskBytes: 80 * GIB }
];
