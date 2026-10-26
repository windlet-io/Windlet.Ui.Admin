import { describe, expect, it } from 'vitest';
import { authDrawer, closeAuthDrawer, openAuthDrawer } from './authDrawer.svelte';

describe('the auth drawer', () => {
	it('opens and closes', () => {
		openAuthDrawer();
		expect(authDrawer.open).toBe(true);
		closeAuthDrawer();
		expect(authDrawer.open).toBe(false);
	});

	it('keeps where sign-in returns to for one opening, and forgets it on the next', () => {
		openAuthDrawer('/activate?code=XKCD-7946');
		expect(authDrawer.returnTo).toBe('/activate?code=XKCD-7946');
		closeAuthDrawer();
		openAuthDrawer();
		expect(authDrawer.returnTo).toBe('');
	});
});
