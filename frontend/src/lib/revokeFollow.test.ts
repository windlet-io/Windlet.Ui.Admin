import { describe, expect, it, vi } from 'vitest';
import type { Profile } from './apiTypes';
import { followUntilGone, pause, REREAD_INTERVAL_MS, REREAD_LIMIT_MS } from './revokeFollow';

const KEY: Profile = { key: { label: 'Claude Code on a laptop', created_at: '2026-10-26T21:11:15Z' } };
const GONE: Profile = { key: null };

function clock() {
	let t = 0;
	return {
		now: () => t,
		sleep: vi.fn(async (ms: number) => {
			t += ms;
		})
	};
}

describe('following a revoke', () => {
	it('ends gone as soon as the read shows no key, reading every 2 s', async () => {
		const c = clock();
		const answers = [KEY, KEY, GONE];
		const read = vi.fn(async () => answers.shift() ?? GONE);
		expect(await followUntilGone({ read, ...c })).toBe('gone');
		expect(read).toHaveBeenCalledTimes(3);
		expect(c.sleep.mock.calls.map(([ms]) => ms)).toEqual([REREAD_INTERVAL_MS, REREAD_INTERVAL_MS]);
		expect(REREAD_INTERVAL_MS).toBe(2000);
	});

	it('ends gone on the first read when the key is already gone', async () => {
		const c = clock();
		const read = vi.fn(async () => GONE);
		expect(await followUntilGone({ read, ...c })).toBe('gone');
		expect(read).toHaveBeenCalledTimes(1);
		expect(c.sleep).not.toHaveBeenCalled();
	});

	it('ends not showing yet once 30 s have passed with the key still listed', async () => {
		const c = clock();
		const read = vi.fn(async () => KEY);
		expect(await followUntilGone({ read, ...c })).toBe('not-showing');
		expect(REREAD_LIMIT_MS).toBe(30_000);
		expect(c.now()).toBe(30_000);
		expect(read).toHaveBeenCalledTimes(16);
	});

	it('counts a slow read against the 30 s', async () => {
		let t = 0;
		const read = vi.fn(async () => KEY);
		const slow = { now: () => t, sleep: async (ms: number) => void (t += ms + 3000) };
		expect(await followUntilGone({ read, ...slow })).toBe('not-showing');
		expect(read.mock.calls.length).toBeLessThan(16);
	});

	it('stops without another read once it is told to, and says nothing of the outcome', async () => {
		const controller = new AbortController();
		const read = vi.fn(async () => KEY);
		const c = clock();
		const sleep = vi.fn(async (ms: number, _signal?: AbortSignal) => {
			await c.sleep(ms);
			controller.abort();
		});
		expect(await followUntilGone({ read, now: c.now, sleep, signal: controller.signal })).toBe('stopped');
		expect(read).toHaveBeenCalledTimes(1);
	});

	it('does not read at all when it is stopped before it starts', async () => {
		const controller = new AbortController();
		controller.abort();
		const read = vi.fn(async () => KEY);
		expect(await followUntilGone({ read, ...clock(), signal: controller.signal })).toBe('stopped');
		expect(read).not.toHaveBeenCalled();
	});

	it('does not report the outcome of a read that returns after it was stopped', async () => {
		const controller = new AbortController();
		const read = vi.fn(async () => {
			controller.abort();
			return GONE;
		});
		expect(await followUntilGone({ read, ...clock(), signal: controller.signal })).toBe('stopped');
	});

	it('lets a failed read end the follow with its error', async () => {
		const read = vi.fn(async () => {
			throw new Error('The Windlet API did not answer.');
		});
		await expect(followUntilGone({ read, ...clock() })).rejects.toThrow('The Windlet API did not answer.');
	});
});

describe('pausing', () => {
	it('waits the time given and lets go at once when told to stop', async () => {
		vi.useFakeTimers();
		try {
			let waited = false;
			void pause(2000).then(() => (waited = true));
			await vi.advanceTimersByTimeAsync(1999);
			expect(waited).toBe(false);
			await vi.advanceTimersByTimeAsync(1);
			expect(waited).toBe(true);
			const controller = new AbortController();
			let stopped = false;
			void pause(2000, controller.signal).then(() => (stopped = true));
			controller.abort();
			await vi.advanceTimersByTimeAsync(0);
			expect(stopped).toBe(true);
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});
});
