import type { AdministratorEntry, Administrators, AdminRegistration, CommandAccepted, FleetNodeDetail, FleetNodes, PlatformSettingsAnswer } from '#lib/apiTypes.js';
import { formatUserCode } from '#lib/activation.js';
import { MOCK_AGENT_LABEL, MOCK_PLATFORM_SETTINGS, MOCK_REGISTRATION_ID, MOCK_USER_CODE } from '#lib/mockFixtures.js';
import { mockFleetAt, mockFleetNodeAt } from './mockWorld';

export { isMockMode } from './utils';

export const MOCK_USER = { subject: 'mock-admin', userEmail: '' };

export const NO_PENDING_REGISTRATION = 'No pending request for that code. It may have expired - ask the agent to start again - or the code is not the one it showed you.';

const REGISTRATION_TTL_MS = 15 * 60_000;

let decided: 'approve' | 'deny' | null = null;
let revoked = false;
let settingsSet: Record<string, { value: number; by: string; at: string }> = {};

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

export function forgetMockSettings(): void {
	settingsSet = {};
}

export function mockPlatformSettings(): PlatformSettingsAnswer {
	return {
		settings: MOCK_PLATFORM_SETTINGS.map((s) => {
			const set = settingsSet[s.name];
			return set
				? { ...s, value: set.value, is_default: false, set_by: set.by, set_by_self: set.by === MOCK_USER.subject, set_at: set.at }
				: { ...s, value: s.default, is_default: true, set_by: null, set_by_self: false, set_at: null };
		})
	};
}

export function mockSetPlatformSetting(name: string, value: number, by: string): CommandAccepted | null {
	const setting = MOCK_PLATFORM_SETTINGS.find((s) => s.name === name);
	if (!setting || value < setting.minimum || value > setting.maximum) return null;
	settingsSet[name] = { value, by, at: new Date().toISOString() };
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
