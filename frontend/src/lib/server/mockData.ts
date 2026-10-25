import type { FleetNodeDetail, FleetNodes } from '#lib/apiTypes.js';
import { mockFleetAt, mockFleetNodeAt } from './mockWorld';

export { isMockMode } from './utils';

export const MOCK_USER = { subject: 'mock-admin', userEmail: '' };

export function mockFleetNodes(): FleetNodes {
	return mockFleetAt();
}

export function mockFleetNode(id: string): FleetNodeDetail | null {
	return mockFleetNodeAt(id);
}
