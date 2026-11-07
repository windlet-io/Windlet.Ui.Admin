import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OwnFetchError } from './fetchOwn';

const calls = vi.hoisted(() => ({ fetchOwn: [] as string[], recheck: 0, toasted: [] as string[] }));
const answers = vi.hoisted(() => ({ next: (): Promise<unknown> => Promise.resolve({}) }));

vi.mock('$app/state', () => ({ page: { url: { pathname: '/fleet' } } }));
vi.mock('./fetchOwn', async (orig) => ({
	...(await orig<typeof import('./fetchOwn')>()),
	fetchOwn: (path: string) => {
		calls.fetchOwn.push(path);
		return answers.next();
	}
}));
vi.mock('./handlePromiseError', () => ({
	handlePromiseError: (err: unknown, context: string) => {
		calls.toasted.push(`${context} ${(err as Error).message}`);
	}
}));
vi.mock('./state/session.svelte', () => ({
	whenSessionResolved: () => Promise.resolve('authenticated'),
	recheckSession: () => {
		calls.recheck += 1;
		return Promise.resolve();
	}
}));

const { OwnResource } = await import('./loader.svelte');
const { live } = await import('./state/live.svelte');
const { freshFleetLive, applyAdminEvent } = await import('./adminEvents');

type Page = { n: number };

const roots: (() => void)[] = [];

function own(): InstanceType<typeof OwnResource<Page>> {
	let res!: InstanceType<typeof OwnResource<Page>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<Page>();
		})
	);
	flushSync();
	return res;
}

const watched = $state({ key: 'a' });

function ownFollowingTheKey(settle = false): InstanceType<typeof OwnResource<Page>> {
	let res!: InstanceType<typeof OwnResource<Page>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<Page>();
			res.rereadOnChange(() => watched.key, settle);
		})
	);
	flushSync();
	return res;
}

function ownFollowingFacts(touches: Parameters<InstanceType<typeof OwnResource<Page>>['rereadOnFacts']>[0], settle = false): InstanceType<typeof OwnResource<Page>> {
	let res!: InstanceType<typeof OwnResource<Page>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<Page>();
			res.rereadOnFacts(touches, settle);
		})
	);
	flushSync();
	return res;
}

let n = 0;
function tell(type: string, data: Record<string, unknown>): void {
	live.fleet = applyAdminEvent(live.fleet, { id: `e${++n}`, type, time: '2026-10-26T12:00:00Z', data });
	flushSync();
}

const placed = (node_id: string) => tell('JobPlaced', { order: `o-${n}`, account: 'a', node_id, device: 'gpu-0' });

function told(count: number): void {
	live.fleet = { ...live.fleet, seq: live.fleet.seq + count };
	flushSync();
}

function open(): void {
	live.opened += 1;
	flushSync();
}

beforeEach(() => {
	calls.fetchOwn.length = 0;
	calls.recheck = 0;
	calls.toasted.length = 0;
	live.fleet = freshFleetLive();
	live.opened = 0;
});

afterEach(() => {
	for (const stop of roots.splice(0)) stop();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('OwnResource', () => {
	it('loads the page path, and rechecks the session when a refresh is refused with 401', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		expect(res.data).toEqual({ n: 1 });
		expect(calls.fetchOwn).toEqual(['/fleet']);
		answers.next = () => Promise.reject(new OwnFetchError(401, 'Sign in to see this.'));
		await res.refresh();
		expect(res.data).toEqual({ n: 1 });
		expect(calls.recheck).toBe(1);
		expect(calls.toasted).toEqual([]);
	});

	it('reports any other failed refresh and keeps the data it had', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		answers.next = () => Promise.reject(new OwnFetchError(502, 'The Windlet API did not answer. Try again in a moment.'));
		await res.refresh();
		expect(res.data).toEqual({ n: 1 });
		expect(res.error).toBe('');
		expect(calls.toasted).toEqual(['Could not refresh this page. The Windlet API did not answer. Try again in a moment.']);
	});

	it('says what a refusal of the load says, 403 and 404 included', async () => {
		const res = own();
		answers.next = () => Promise.reject(new OwnFetchError(403, "This sign-in is not an administrator's. Sign in with an administrator's account."));
		await res.load();
		expect(res.error).toBe("This sign-in is not an administrator's. Sign in with an administrator's account.");
		expect(res.data).toBeNull();
	});

	it('takes the sequence it read from before it asked, so facts told while the query was out are folded', async () => {
		const res = own();
		const start = live.fleet.seq;
		answers.next = () => {
			told(3);
			return Promise.resolve({ n: 1 });
		};
		await res.load();
		expect(res.readAt).toBe(start);
		expect(live.fleet.seq).toBe(start + 3);
		const again = live.fleet.seq;
		answers.next = () => {
			told(2);
			return Promise.resolve({ n: 2 });
		};
		await res.refresh();
		expect(res.data).toEqual({ n: 2 });
		expect(res.readAt).toBe(again);
	});

	it('reads again when the stream opens again, and not for its first open', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		calls.fetchOwn.length = 0;
		answers.next = () => Promise.resolve({ n: 2 });
		open();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		expect(calls.fetchOwn).toEqual(['/fleet']);
	});

	it('reads again each time what it follows changes, a change while it loads included, and not for what it was when it began', async () => {
		watched.key = 'a';
		const res = ownFollowingTheKey();
		let land!: (page: Page) => void;
		answers.next = () => new Promise((resolve) => (land = resolve));
		const loading = res.load();
		await Promise.resolve();
		answers.next = () => Promise.resolve({ n: 2 });
		watched.key = 'b';
		flushSync();
		land({ n: 1 });
		await loading;
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		expect(calls.fetchOwn).toEqual(['/fleet', '/fleet']);
		answers.next = () => Promise.resolve({ n: 3 });
		watched.key = 'b';
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(2);
		watched.key = 'c';
		flushSync();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 3 }));
		expect(calls.fetchOwn).toHaveLength(3);
	});

	it('settling, reads again at once and after the store has had time to show the change, the later reads moved on by a later change', async () => {
		vi.useFakeTimers();
		watched.key = 'a';
		const res = ownFollowingTheKey(true);
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		calls.fetchOwn.length = 0;
		watched.key = 'b';
		flushSync();
		await vi.advanceTimersByTimeAsync(0);
		expect(calls.fetchOwn).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(500);
		watched.key = 'c';
		flushSync();
		await vi.advanceTimersByTimeAsync(0);
		expect(calls.fetchOwn).toHaveLength(2);
		await vi.advanceTimersByTimeAsync(999);
		expect(calls.fetchOwn).toHaveLength(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(calls.fetchOwn).toHaveLength(3);
		await vi.advanceTimersByTimeAsync(2000);
		expect(calls.fetchOwn).toHaveLength(4);
	});

	it('disposed, drops the later reads still to come and arms none on a later change', async () => {
		vi.useFakeTimers();
		watched.key = 'a';
		const res = ownFollowingTheKey(true);
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		calls.fetchOwn.length = 0;
		watched.key = 'b';
		flushSync();
		await vi.advanceTimersByTimeAsync(0);
		expect(calls.fetchOwn).toHaveLength(1);
		expect(vi.getTimerCount()).toBeGreaterThan(0);
		res.dispose();
		expect(vi.getTimerCount()).toBe(0);
		watched.key = 'c';
		flushSync();
		expect(vi.getTimerCount()).toBe(0);
		await vi.advanceTimersByTimeAsync(5000);
		expect(calls.fetchOwn).toHaveLength(1);
	});

	it('settling on facts, reads again at once and at 1 s and 3 s after the fact, a later fact moving the later reads on', async () => {
		vi.useFakeTimers();
		const res = ownFollowingFacts((fact) => fact.type === 'NodeRegistered', true);
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		calls.fetchOwn.length = 0;
		placed('other');
		await vi.advanceTimersByTimeAsync(3000);
		expect(calls.fetchOwn).toHaveLength(0);
		tell('NodeRegistered', { node_id: 'n1', node: 'n1', owner: { kind: 'fleet' } });
		await vi.advanceTimersByTimeAsync(0);
		expect(calls.fetchOwn).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(500);
		tell('NodeRegistered', { node_id: 'n2', node: 'n2', owner: { kind: 'fleet' } });
		await vi.advanceTimersByTimeAsync(0);
		expect(calls.fetchOwn).toHaveLength(2);
		await vi.advanceTimersByTimeAsync(999);
		expect(calls.fetchOwn).toHaveLength(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(calls.fetchOwn).toHaveLength(3);
		await vi.advanceTimersByTimeAsync(2000);
		expect(calls.fetchOwn).toHaveLength(4);
		await vi.advanceTimersByTimeAsync(5000);
		expect(calls.fetchOwn).toHaveLength(4);
	});

	it('reads again, once, when the stream reopened during the load', async () => {
		const res = own();
		let release!: (v: unknown) => void;
		answers.next = () => new Promise((r) => (release = r));
		const loading = res.load();
		await Promise.resolve();
		await Promise.resolve();
		open();
		answers.next = () => Promise.resolve({ n: 2 });
		release({ n: 1 });
		await loading;
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		expect(calls.fetchOwn).toEqual(['/fleet', '/fleet']);
	});

	it('reads again, and moves its sequence on, when facts it had not folded were let go', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		expect(res.readAt).toBe(0);
		answers.next = () => Promise.resolve({ n: 2 });
		live.fleet = { ...live.fleet, seq: 9, trimmedSeq: 4 };
		flushSync();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		expect(res.readAt).toBe(9);
		expect(calls.fetchOwn).toEqual(['/fleet', '/fleet']);
	});

	it('does not read again for facts let go that it had already folded', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		live.fleet = { ...live.fleet, seq: 9, trimmedSeq: 4 };
		await res.load();
		calls.fetchOwn.length = 0;
		live.fleet = { ...live.fleet, seq: 12, trimmedSeq: 9 };
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toEqual([]);
	});

	it('does not apply a read that was started for a path it has since left', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load('/fleet/a');
		let release!: (v: unknown) => void;
		answers.next = () => new Promise((r) => (release = r));
		const stale = res.refresh();
		await Promise.resolve();
		answers.next = () => Promise.resolve({ n: 3 });
		await res.load('/fleet/b');
		release({ n: 2 });
		await stale;
		expect(res.data).toEqual({ n: 3 });
	});

	it('reads again on a fact that touches what it shows, and not on one that does not', async () => {
		const res = ownFollowingFacts((fact) => 'node_id' in fact && fact.node_id === 'mine');
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		calls.fetchOwn.length = 0;
		answers.next = () => Promise.resolve({ n: 2 });
		placed('other');
		tell('JobQueued', { order: 'o-q', account: 'a' });
		await Promise.resolve();
		expect(calls.fetchOwn).toEqual([]);
		placed('mine');
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		expect(calls.fetchOwn).toEqual(['/fleet']);
		expect(res.readAt).toBe(live.fleet.seq);
	});

	it('coalesces the facts told while a read is out into one more read', async () => {
		const res = ownFollowingFacts(() => true);
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		calls.fetchOwn.length = 0;
		let release!: (v: unknown) => void;
		answers.next = () => new Promise((r) => (release = r));
		placed('x');
		await Promise.resolve();
		placed('y');
		placed('z');
		answers.next = () => Promise.resolve({ n: 3 });
		release({ n: 2 });
		await vi.waitFor(() => expect(res.data).toEqual({ n: 3 }));
		expect(calls.fetchOwn).toHaveLength(2);
	});

	it('does not read again on the facts it was started after', async () => {
		placed('mine');
		const res = ownFollowingFacts(() => true);
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toEqual(['/fleet']);
	});

	it('says once that the page could not be refreshed, keeps what it read, and says it again only after a read went through', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		answers.next = () => Promise.reject(new OwnFetchError(502, 'The Windlet API did not answer. Try again in a moment.'));
		await res.refresh();
		await res.refresh();
		expect(res.data).toEqual({ n: 1 });
		expect(calls.toasted).toEqual(['Could not refresh this page. The Windlet API did not answer. Try again in a moment.']);
		answers.next = () => Promise.resolve({ n: 2 });
		await res.refresh();
		expect(res.data).toEqual({ n: 2 });
		answers.next = () => Promise.reject(new OwnFetchError(502, 'The Windlet API did not answer. Try again in a moment.'));
		await res.refresh();
		expect(calls.toasted).toHaveLength(2);
	});
});
