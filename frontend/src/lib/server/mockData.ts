import type { AdminRegistration, CommandAccepted, FleetNodeDetail, FleetNodes } from '#lib/apiTypes.js';
import { formatUserCode } from '#lib/activation.js';
import { MOCK_AGENT_LABEL, MOCK_REGISTRATION_ID, MOCK_USER_CODE } from '#lib/mockFixtures.js';
import { mockFleetAt, mockFleetNodeAt } from './mockWorld';

export { isMockMode } from './utils';

export const MOCK_USER = { subject: 'mock-admin', userEmail: '' };

export const NO_PENDING_REGISTRATION = 'No pending request for that code. It may have expired - ask the agent to start again - or the code is not the one it showed you.';

const REGISTRATION_TTL_MS = 15 * 60_000;

let decided: 'approve' | 'deny' | null = null;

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
