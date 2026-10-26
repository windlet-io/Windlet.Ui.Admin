import type { Profile } from './apiTypes';

export const REREAD_INTERVAL_MS = 2000;
export const REREAD_LIMIT_MS = 30_000;

export type FollowEnd = 'gone' | 'not-showing' | 'stopped';

export interface Follow {
	read: () => Promise<Profile>;
	sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
	now: () => number;
	signal?: AbortSignal;
}

export async function followUntilGone({ read, sleep, now, signal }: Follow): Promise<FollowEnd> {
	const start = now();
	while (!signal?.aborted) {
		const profile = await read();
		if (signal?.aborted) break;
		if (profile.key === null) return 'gone';
		if (now() - start >= REREAD_LIMIT_MS) return 'not-showing';
		await sleep(REREAD_INTERVAL_MS, signal);
	}
	return 'stopped';
}

export function pause(ms: number, signal?: AbortSignal): Promise<void> {
	return new Promise((resolve) => {
		if (signal?.aborted) return resolve();
		const done = () => {
			clearTimeout(timer);
			signal?.removeEventListener('abort', done);
			resolve();
		};
		const timer = setTimeout(done, ms);
		signal?.addEventListener('abort', done);
	});
}

export interface RevokeOutcome {
	error: string;
	follow: 'until-gone' | 'quietly' | 'none';
	recheckSession: boolean;
}

export function outcomeOfRevoke(status: number, body: { error?: string; unconfirmed?: boolean } | null): RevokeOutcome {
	if (status >= 200 && status < 300) return { error: '', follow: 'until-gone', recheckSession: false };
	const error = body?.error ?? `The revoke was not taken (HTTP ${status}).`;
	const follow = body?.unconfirmed === true ? 'until-gone' : status === 503 ? 'quietly' : 'none';
	return { error, follow, recheckSession: status === 401 };
}

export function outcomeOfFailure(sent: boolean, ownMessage: string | null): { error: string; notShowing: boolean } {
	const fallback = sent ? 'The key could not be read. Check your connection and try again.' : 'The revoke could not be sent. Check your connection and try again.';
	return { error: ownMessage ?? fallback, notShowing: sent };
}
