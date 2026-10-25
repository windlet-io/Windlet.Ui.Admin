import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiOrigin, getFleetTenant } from './utils';

const env = vi.hoisted(() => ({ WINDLET_API_URL: '', FLEET_TENANT_ID: '' }));

vi.mock('$app/env/private', () => ({
	MOCK_MODE: '',
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	get FLEET_TENANT_ID() {
		return env.FLEET_TENANT_ID;
	},
	HANKO_API_URL: ''
}));

afterEach(() => {
	env.WINDLET_API_URL = '';
	env.FLEET_TENANT_ID = '';
});

describe('getApiOrigin', () => {
	it("reads the API's origin from WINDLET_API_URL, whatever path follows it", () => {
		env.WINDLET_API_URL = 'http://localhost:5180/';
		expect(getApiOrigin()).toBe('http://localhost:5180');
		env.WINDLET_API_URL = 'https://api.windlet.example/api/windlet';
		expect(getApiOrigin()).toBe('https://api.windlet.example');
	});

	it('is empty when unset or not a URL', () => {
		expect(getApiOrigin()).toBe('');
		env.WINDLET_API_URL = 'localhost:5180';
		expect(getApiOrigin()).toBe('');
		env.WINDLET_API_URL = 'not a url';
		expect(getApiOrigin()).toBe('');
	});
});

describe('getFleetTenant', () => {
	it("is the platform's reserved tenant unless the environment names another", () => {
		expect(getFleetTenant()).toBe('fleet-001');
		env.FLEET_TENANT_ID = ' fleet-test ';
		expect(getFleetTenant()).toBe('fleet-test');
	});
});
