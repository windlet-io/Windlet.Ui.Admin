import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@teamhanko/hanko-elements', () => ({ register: () => new Promise(() => {}) }));

const { default: HankoAuth } = await import('./HankoAuth.svelte');

describe('HankoAuth', () => {
	it('offers sign-in only, since administrators are never made by signing up', () => {
		const { body } = render(HankoAuth);
		expect(body).toContain('<hanko-login');
		expect(body).not.toContain('<hanko-auth');
	});
});
