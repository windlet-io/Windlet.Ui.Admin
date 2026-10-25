import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiOrigin } from './utils';

const env = vi.hoisted(() => ({ WINDLET_API_URL: '' }));

vi.mock('$app/env/private', () => ({
	MOCK_MODE: '',
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	HANKO_API_URL: ''
}));

afterEach(() => {
	env.WINDLET_API_URL = '';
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
