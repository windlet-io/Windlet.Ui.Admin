import type { FleetNodeDetail, FleetNodes } from '#lib/apiTypes.js';
import { mockFleet, mockFleetNodeDetail } from '#lib/mockFixtures.js';

export { isMockMode } from './utils';

export const MOCK_USER = { subject: 'mock-admin', userEmail: '' };

export function mockFleetNodes(now = Date.now()): FleetNodes {
	return { nodes: mockFleet(now) };
}

export function mockFleetNode(id: string, now = Date.now()): FleetNodeDetail | null {
	return mockFleetNodeDetail(id, now);
}
