import type { AdministratorEntry, Administrators, AdminRegistration, CommandAccepted, FleetNodeDetail, FleetNodes, LogBucket, LogCount, LogLine, LogsAnswer, PlatformSettingsAnswer } from '#lib/apiTypes.js';
import { formatUserCode } from '#lib/activation.js';
import { MOCK_AGENT_LABEL, MOCK_PLATFORM_SETTINGS, MOCK_REGISTRATION_ID, MOCK_USER_CODE } from '#lib/mockFixtures.js';
import { mockFleetAt, mockFleetNodeAt } from './mockWorld';
import type { QueryParams } from './surface';

export { isMockMode } from './utils';

export const MOCK_USER = { subject: 'mock-admin', userEmail: '' };

export const NO_PENDING_REGISTRATION = 'No pending request for that code. It may have expired - ask the agent to start again - or the code is not the one it showed you.';

const REGISTRATION_TTL_MS = 15 * 60_000;

let decided: 'approve' | 'deny' | null = null;
let revoked = false;
let settingsSet: Record<string, { value: number | string; by: string; at: string }> = {};

const MOCK_SELF: AdministratorEntry = {
	adminId: '00000000-0000-4000-8000-000000000001',
	email: 'someone@example.com',
	keyLabel: 'An agent on a laptop',
	keyCreatedAt: '2026-10-26T21:11:15.5963518Z',
	self: true
};

const MOCK_OTHER: AdministratorEntry = {
	adminId: '00000000-0000-4000-8000-000000000002',
	email: 'other@example.com',
	keyLabel: 'Another admin agent',
	keyCreatedAt: '2026-10-25T08:00:00Z',
	self: false
};

export function forgetMockRevoke(): void {
	revoked = false;
}

export function mockAdministrators(): Administrators {
	return { administrators: revoked ? [MOCK_OTHER] : [MOCK_SELF, MOCK_OTHER] };
}

export function mockRevoke(): CommandAccepted {
	revoked = true;
	return { id: crypto.randomUUID(), correlationId: MOCK_SELF.adminId };
}

export function mockSupportInbox() {
	const at = '2026-11-03T09:00:00Z';
	const words = 'The job stopped at the pull. Is the registry down?';
	return {
		waiting: 1,
		threads: [{ account: 'mock-account', waiting_since: at, last_message_at: at, last_message: words, page: '/accounts', messages: 1, unanswered: 1 }],
		feedbacks: [{ id: 'mock-message', account: 'mock-account', message: words, page: '/accounts', context: { route: '/accounts' }, trail: ['09:00:00 opened /accounts'], at }]
	};
}

export function mockSupportThread() {
	const [message] = mockSupportInbox().feedbacks;
	return { messages: [{ ...message, author: 'user' }], last_author: 'user' };
}

export function mockSupportReply(id: string): CommandAccepted {
	return { id, correlationId: id };
}

export function forgetMockSettings(): void {
	settingsSet = {};
}

export function mockPlatformSettings(): PlatformSettingsAnswer {
	return {
		settings: MOCK_PLATFORM_SETTINGS.map((s) => {
			const set = settingsSet[s.name];
			return (
				set
					? { ...s, value: set.value, is_default: false, set_by: set.by, set_by_self: set.by === MOCK_USER.subject, set_at: set.at }
					: { ...s, value: s.default, is_default: true, set_by: null, set_by_self: false, set_at: null }
			) as PlatformSettingsAnswer['settings'][number];
		})
	};
}

export function mockSetPlatformSetting(name: string, value: string, by: string): CommandAccepted | null {
	const setting = MOCK_PLATFORM_SETTINGS.find((s) => s.name === name);
	if (!setting) return null;
	if (setting.type !== 'integer') {
		settingsSet[name] = { value, by, at: new Date().toISOString() };
		return { id: crypto.randomUUID(), correlationId: 'platform-001' };
	}
	const number = Number(value);
	if (!/^\d+$/.test(value) || number < setting.minimum || number > setting.maximum) return null;
	settingsSet[name] = { value: number, by, at: new Date().toISOString() };
	return { id: crypto.randomUUID(), correlationId: 'platform-001' };
}

export function forgetMockDecision(): void {
	decided = null;
}

export function mockFleetNodes(): FleetNodes {
	return mockFleetAt();
}

export function mockFleetNode(id: string): FleetNodeDetail | null {
	return mockFleetNodeAt(id);
}

export function mockRegistration(code: string, now = Date.now()): AdminRegistration | null {
	if (decided || code !== MOCK_USER_CODE) return null;
	return {
		registrationId: MOCK_REGISTRATION_ID,
		agentLabel: MOCK_AGENT_LABEL,
		userCode: formatUserCode(MOCK_USER_CODE),
		expiresAt: new Date(now + REGISTRATION_TTL_MS - 60_000).toISOString(),
		keyModel: 'single-key: approving replaces the admin key your last agent held.'
	};
}

export function mockDecide(action: 'approve' | 'deny', registrationId: string, code: string): CommandAccepted | null {
	if (decided || registrationId.toLowerCase() !== MOCK_REGISTRATION_ID || code !== MOCK_USER_CODE) return null;
	decided = action;
	return { id: crypto.randomUUID(), correlationId: registrationId };
}

const MOCK_LOG_LINES = 120;
const MOCK_LOG_SPACING_MS = 45_000;
const MINUTE_MS = 60_000;
const TWO_HOURS_MS = 120 * MINUTE_MS;
const THIRTY_MINUTES_MS = 30 * MINUTE_MS;
const DAY_MS = 24 * 60 * MINUTE_MS;

const MOCK_LOG_BODY = {
	correlationId: null,
	commandType: null,
	errorType: null,
	errorMessage: null,
	stackTrace: null,
	node: 'mock-node-1',
	image: 'ghcr.io/example/windlet-mock:0000000'
};

const MOCK_LOG_TEMPLATES: Omit<LogLine, 'at'>[] = [
	{ ...MOCK_LOG_BODY, service: 'api', level: 'Information', correlationId: 'a1b2c3d4-order', commandType: 'PlaceOrder', message: 'Placeholder line: a command was accepted.', logger: 'Mock.Api.Commands', pod: 'api-mock-1' },
	{ ...MOCK_LOG_BODY, service: 'market', level: 'Information', correlationId: 'a1b2c3d4-order', commandType: 'PlaceOrder', message: 'Placeholder line: an order was placed on a node.', logger: 'Mock.Market.Placing', pod: 'market-mock-1' },
	{ ...MOCK_LOG_BODY, service: 'telemetry', level: 'Information', message: 'Placeholder line: a node reported its readings.', logger: 'Mock.Telemetry.Readings', pod: 'telemetry-mock-1' },
	{ ...MOCK_LOG_BODY, service: 'synchroniser', level: 'Information', message: 'Placeholder line: a projection caught up.', logger: 'Mock.Synchroniser.Projection', pod: 'synchroniser-mock-1' },
	{ ...MOCK_LOG_BODY, service: 'telemetry', level: 'Information', message: 'Placeholder line: a node reported its readings.', logger: 'Mock.Telemetry.Readings', pod: 'telemetry-mock-2' },
	{ ...MOCK_LOG_BODY, service: 'accounting', level: 'Warning', correlationId: 'e5f6a7b8-order', commandType: 'SettleOrder', message: 'Placeholder line: a read took longer than it should.', logger: 'Mock.Accounting.Settling', pod: 'accounting-mock-1' },
	{ ...MOCK_LOG_BODY, service: 'telemetry', level: 'Information', message: 'Placeholder line: a node reported its readings.', logger: 'Mock.Telemetry.Readings', pod: 'telemetry-mock-1' },
	{ ...MOCK_LOG_BODY, service: 'market-pm', level: 'Information', message: 'Placeholder line: a schedule sent its command.', logger: 'Mock.MarketPm.Schedule', pod: 'market-pm-mock-1' },
	{
		...MOCK_LOG_BODY,
		service: 'market',
		level: 'Error',
		correlationId: 'e5f6a7b8-order',
		commandType: 'PlaceOrder',
		message: 'Placeholder line: an order could not be placed.',
		errorType: 'MockException',
		errorMessage: 'Placeholder error: the node did not answer.',
		stackTrace: 'at Mock.Market.Placing.Place() in Placing.cs:line 1\nat Mock.Market.Worker.Handle() in Worker.cs:line 2',
		logger: 'Mock.Market.Placing',
		pod: 'market-mock-1'
	}
];

function countsOf(names: string[]): LogCount[] {
	const counts = new Map<string, number>();
	for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
	return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

function namesIn(value: string | undefined): string[] {
	return (value ?? '').split(',').filter(Boolean);
}

function saysAllOf(line: LogLine, text: string | undefined): boolean {
	const said = [line.message, line.errorMessage, line.logger].join(' ').toLowerCase();
	return (text ?? '')
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean)
		.every((word) => said.includes(word));
}

function timelineOf(lines: LogLine[], from: number, to: number, size: number): LogBucket[] {
	const timeline: LogBucket[] = [];
	for (let at = Math.floor(from / size) * size; at <= to; at += size) {
		const held = lines.filter((l) => Date.parse(l.at) >= at && Date.parse(l.at) < at + size);
		timeline.push({ at: new Date(at).toISOString(), lines: held.length, errors: held.filter((l) => l.level === 'Error').length });
	}
	return timeline;
}

const ORDERED_COLUMNS = ['service', 'level', 'correlationId', 'errorType', 'logger'];

function inOrder(lines: LogLine[], sort: string | undefined, order: string | undefined): LogLine[] {
	if (!sort || !ORDERED_COLUMNS.includes(sort)) return order === 'asc' ? [...lines].reverse() : lines;
	const sign = order === 'asc' ? 1 : -1;
	const held = (l: LogLine): string | null => l[sort as keyof LogLine] ?? null;
	return [...lines].sort((a, b) => {
		const [x, y] = [held(a), held(b)];
		if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
		return sign * x.localeCompare(y);
	});
}

export function mockLogs(filters: QueryParams, limit: number, after?: string, now = Date.now()): LogsAnswer {
	const to = filters.to ? Date.parse(filters.to) : now;
	const from = filters.from ? Date.parse(filters.from) : to - DAY_MS;
	const narrowed = Array.from({ length: MOCK_LOG_LINES }, (_, i) => ({ ...(MOCK_LOG_TEMPLATES[i % MOCK_LOG_TEMPLATES.length] as Omit<LogLine, 'at'>), at: new Date(now - i * MOCK_LOG_SPACING_MS).toISOString() }))
		.filter((l) => Date.parse(l.at) >= from && Date.parse(l.at) <= to)
		.filter((l) => !filters.level || l.level === filters.level)
		.filter((l) => !filters.correlationId || l.correlationId === filters.correlationId)
		.filter((l) => saysAllOf(l, filters.text));
	const kept = namesIn(filters.service);
	const left = namesIn(filters.excludeService);
	const lines = inOrder(narrowed.filter((l) => (kept.length === 0 || kept.includes(l.service)) && !left.includes(l.service)), filters.sort, filters.order);
	const offset = after ? Number(after.split('_')[1]) : 0;
	const end = offset + limit;
	return {
		summary: after
			? null
			: {
					from: new Date(from).toISOString(),
					to: new Date(to).toISOString(),
					lines: lines.length,
					errors: lines.filter((l) => l.level === 'Error').length,
					services: countsOf(narrowed.map((l) => l.service)),
					levels: countsOf(lines.map((l) => l.level)),
					bucket: to - from < TWO_HOURS_MS ? '1m' : '30m',
					timeline: timelineOf(lines, from, to, to - from < TWO_HOURS_MS ? MINUTE_MS : THIRTY_MINUTES_MS)
				},
		lines: lines.slice(offset, end),
		after: end < lines.length ? `0_${end}` : null
	};
}
