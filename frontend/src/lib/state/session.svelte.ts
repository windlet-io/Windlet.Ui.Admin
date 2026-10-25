import { untrack } from 'svelte';

export interface UserProfile {
	subject: string;
	email: string;
	authenticated: boolean;
}

export type SessionState = 'pending' | 'anonymous' | 'authenticated';

export function sessionStateOf(user: UserProfile | null): SessionState {
	if (user === null) return 'pending';
	return user.authenticated ? 'authenticated' : 'anonymous';
}

export const ANONYMOUS: UserProfile = { subject: '', email: '', authenticated: false };

class Session {
	user = $state<UserProfile | null>(null);
	expired = $state(false);
	mockMode = $state(false);
	state = $derived(sessionStateOf(this.user));
}

export const session = new Session();

let waiters: ((s: Exclude<SessionState, 'pending'>) => void)[] = [];

export function setUser(user: UserProfile | null): void {
	session.user = user;
	const state = sessionStateOf(user);
	if (state === 'pending') return;
	const ready = waiters;
	waiters = [];
	for (const w of ready) w(state);
}

export function whenSessionResolved(): Promise<Exclude<SessionState, 'pending'>> {
	const now = sessionStateOf(session.user);
	if (now !== 'pending') return Promise.resolve(now);
	return new Promise((resolve) => waiters.push(resolve));
}

export async function fetchCurrentUser(): Promise<UserProfile> {
	try {
		const res = await fetch('/session', { credentials: 'include', cache: 'no-store' });
		if (!res.ok) return ANONYMOUS;
		const data = (await res.json()) as { isAuthenticated?: boolean; subject?: string; userEmail?: string; mockMode?: boolean };
		session.mockMode = data.mockMode === true;
		if (data.isAuthenticated && data.subject) {
			return { subject: data.subject, email: data.userEmail ?? '', authenticated: true };
		}
	} catch {
		return ANONYMOUS;
	}
	return ANONYMOUS;
}

export async function ensureUserLoaded(): Promise<void> {
	if (typeof window === 'undefined' || session.user !== null) return;
	const user = await fetchCurrentUser();
	if (session.user === null) setUser(user);
}

const PROBE_INTERVAL_MS = 60_000;
let probeTimer: ReturnType<typeof setInterval> | null = null;

export async function recheckSession(): Promise<void> {
	if (typeof document === 'undefined' || session.state !== 'authenticated') return;
	try {
		const res = await fetch('/session', { credentials: 'include', cache: 'no-store' });
		if (!res.ok) return;
		const data = (await res.json().catch(() => null)) as { isAuthenticated?: unknown } | null;
		if (data && typeof data.isAuthenticated === 'boolean') session.expired = !data.isAuthenticated;
	} catch {
		return;
	}
}

export function startSessionProbe(): void {
	if (probeTimer) return;
	void recheckSession();
	probeTimer = setInterval(() => void recheckSession(), PROBE_INTERVAL_MS);
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') void recheckSession();
	});
}

export function onSessionReturn(callback: () => void): void {
	let wasExpired = false;
	$effect(() => {
		const expired = session.expired;
		const returned = wasExpired && !expired;
		wasExpired = expired;
		if (returned) untrack(callback);
	});
}
