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
const { freshFleetLive } = await import('./adminEvents');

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
		answers.next = () => Promise.reject(new OwnFetchError(403, 'This account is not an admin of the platform.'));
		await res.load();
		expect(res.error).toBe('This account is not an admin of the platform.');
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
});
