import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onSessionReturn, session } from './session.svelte';

const roots: (() => void)[] = [];

afterEach(() => {
	for (const stop of roots.splice(0)) stop();
	session.expired = false;
	flushSync();
});

function watching(): ReturnType<typeof vi.fn> {
	const returned = vi.fn();
	roots.push($effect.root(() => onSessionReturn(returned)));
	flushSync();
	return returned;
}

describe('onSessionReturn', () => {
	it('calls back when the session comes back after it was gone, once', () => {
		const returned = watching();
		session.expired = true;
		flushSync();
		expect(returned).not.toHaveBeenCalled();
		session.expired = false;
		flushSync();
		expect(returned).toHaveBeenCalledTimes(1);
		flushSync();
		expect(returned).toHaveBeenCalledTimes(1);
	});

	it('does not call back for a session that was never gone, or that goes', () => {
		const returned = watching();
		flushSync();
		session.expired = true;
		flushSync();
		expect(returned).not.toHaveBeenCalled();
	});

	it('calls back again for each time the session returns', () => {
		const returned = watching();
		for (let i = 0; i < 2; i++) {
			session.expired = true;
			flushSync();
			session.expired = false;
			flushSync();
		}
		expect(returned).toHaveBeenCalledTimes(2);
	});
});
