import { untrack } from 'svelte';
import { page } from '$app/state';
import { fetchOwn, OwnFetchError } from './fetchOwn';
import { handlePromiseError } from './handlePromiseError';
import type { AdminFact } from './adminEvents';
import { Reread } from './reread';
import { live } from './state/live.svelte';
import { recheckSession, whenSessionResolved } from './state/session.svelte';

export const SETTLE_MS = [1000, 3000];

export class OwnResource<T> {
	data = $state<T | null>(null);
	loading = $state(true);
	anonymous = $state(false);
	error = $state('');
	readAt = $state(0);
	private path = '';
	private pending = false;
	private seenOpen: number | null = null;
	private openedDuringLoad = false;
	private generation = 0;
	private failing = false;
	private settling: ReturnType<typeof setTimeout>[] = [];
	private disposed = false;
	private readonly reread = new Reread<{ of: number; at: number; data: T }>(
		async () => {
			const at = live.fleet.seq;
			return { of: this.generation, at, data: await fetchOwn<T>(this.path) };
		},
		({ of, at, data }) => {
			if (of !== this.generation) return;
			this.data = data;
			this.readAt = at;
			this.error = '';
			this.failing = false;
		},
		(err) => {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			else if (!this.failing) {
				this.failing = true;
				handlePromiseError(err, 'Could not refresh this page.');
			}
		}
	);

	constructor() {
		$effect(() => {
			const opened = live.opened;
			untrack(() => this.reopened(opened));
		});
		$effect(() => {
			const trimmed = live.fleet.trimmedSeq;
			const read = this.readAt;
			untrack(() => {
				if (!this.loading && this.data !== null && trimmed > read) void this.refresh();
			});
		});
	}

	rereadOnChange(key: () => string, settle = false): void {
		let seen = untrack(key);
		$effect(() => {
			const now = key();
			untrack(() => {
				if (now === seen) return;
				seen = now;
				this.reread_(settle);
			});
		});
	}

	rereadOnFacts(touches: (fact: AdminFact) => boolean, settle = false): void {
		let seen = untrack(() => live.fleet.seq);
		$effect(() => {
			const fleet = live.fleet;
			untrack(() => {
				const fresh = fleet.facts.filter((f) => f.seq > seen);
				seen = fleet.seq;
				if (fresh.some(touches)) this.reread_(settle);
			});
		});
	}

	private reread_(settle: boolean): void {
		if (this.disposed) return;
		void this.refresh();
		if (!settle) return;
		for (const timer of this.settling) clearTimeout(timer);
		this.settling = SETTLE_MS.map((ms) => setTimeout(() => void this.refresh(), ms));
	}

	private reopened(opened: number): void {
		if (this.seenOpen === null || opened <= this.seenOpen) return;
		this.seenOpen = opened;
		if (this.loading) this.openedDuringLoad = true;
		void this.refresh();
	}

	async load(path: string = page.url.pathname, onLoaded?: (data: T) => void): Promise<void> {
		this.path = path;
		this.generation += 1;
		this.seenOpen = live.opened;
		this.loading = true;
		this.error = '';
		const state = await whenSessionResolved();
		if (state === 'anonymous') {
			this.anonymous = true;
			this.loading = false;
			return;
		}
		try {
			const at = live.fleet.seq;
			const data = await fetchOwn<T>(path);
			onLoaded?.(data);
			this.data = data;
			this.readAt = at;
			this.failing = false;
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			this.error =
				err instanceof OwnFetchError && (err.status === 404 || err.status === 403)
					? err.message
					: err instanceof Error
						? err.message
						: 'Could not load this page.';
		} finally {
			this.loading = false;
		}
		const again = this.pending;
		this.pending = false;
		const reopened = this.openedDuringLoad;
		this.openedDuringLoad = false;
		if (this.error) {
			if (reopened) await this.load(path, onLoaded);
			return;
		}
		if (again) void this.refresh();
	}

	async refresh(): Promise<void> {
		if (this.anonymous) return;
		if (this.loading) {
			this.pending = true;
			return;
		}
		await this.reread.request();
	}

	dispose(): void {
		this.disposed = true;
		this.pending = false;
		this.openedDuringLoad = false;
		for (const timer of this.settling) clearTimeout(timer);
		this.settling = [];
		this.reread.stop();
	}
}
