export const NOT_SHOWING_AFTER_MS = 30_000;

export type RevokePhase = 'idle' | 'sending' | 'checking' | 'waiting' | 'not-showing';

export interface RevokeState {
	phase: RevokePhase;
	error: string;
	attempted: boolean;
}

export interface RevokeOutcome {
	error: string;
	waitForFact: boolean;
	recheckSession: boolean;
}

export const NO_REVOKE: RevokeState = { phase: 'idle', error: '', attempted: false };

export function outcomeOfRevoke(status: number, body: { error?: string; unconfirmed?: boolean } | null): RevokeOutcome {
	if (status >= 200 && status < 300) return { error: '', waitForFact: true, recheckSession: false };
	const error = body?.error ?? `The revoke was not taken (HTTP ${status}).`;
	return { error, waitForFact: body?.unconfirmed === true, recheckSession: status === 401 };
}

export function sending(): RevokeState {
	return { phase: 'sending', error: '', attempted: true };
}

export function checking(state: RevokeState): RevokeState {
	return { ...state, phase: 'checking', error: '' };
}

export function answered(state: RevokeState, outcome: RevokeOutcome): RevokeState {
	return { ...state, phase: outcome.waitForFact ? 'waiting' : 'idle', error: outcome.error };
}

export function notShowingYet(state: RevokeState): RevokeState {
	return state.phase === 'waiting' ? { ...state, phase: 'not-showing', error: '' } : state;
}

export function checked(state: RevokeState): RevokeState {
	return { ...state, phase: 'not-showing', error: '' };
}

export function sendFailed(state: RevokeState, ownMessage: string | null): RevokeState {
	return { ...state, phase: 'idle', error: ownMessage ?? 'The revoke could not be sent. Check your connection and try again.' };
}

export function checkFailed(state: RevokeState, ownMessage: string | null): RevokeState {
	return { ...state, phase: 'not-showing', error: ownMessage ?? 'The key could not be read. Check your connection and try again.' };
}

export function keyGone(state: RevokeState): { state: RevokeState; say: boolean } {
	return { state: NO_REVOKE, say: state.attempted };
}

export function isBusy(state: RevokeState): boolean {
	return state.phase === 'sending' || state.phase === 'checking' || state.phase === 'waiting';
}

export function offersCheck(state: RevokeState): boolean {
	return state.phase === 'not-showing' || state.phase === 'checking';
}
