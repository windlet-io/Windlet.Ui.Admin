import { describe, expect, it } from 'vitest';
import { authDrawer, closeAuthDrawer, openAuthDrawer } from './authDrawer.svelte';

describe('the auth drawer', () => {
	it('opens and closes', () => {
		openAuthDrawer();
		expect(authDrawer.open).toBe(true);
		closeAuthDrawer();
		expect(authDrawer.open).toBe(false);
	});
});
