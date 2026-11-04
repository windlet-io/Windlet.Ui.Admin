export const NOT_SHOWING_AFTER_MS = 30_000;

export interface RevokeOutcome {
	error: string;
	waitForFact: boolean;
	recheckSession: boolean;
}

export function outcomeOfRevoke(status: number, body: { error?: string; unconfirmed?: boolean } | null): RevokeOutcome {
	if (status >= 200 && status < 300) return { error: '', waitForFact: true, recheckSession: false };
	const error = body?.error ?? `The revoke was not taken (HTTP ${status}).`;
	return { error, waitForFact: body?.unconfirmed === true, recheckSession: status === 401 };
}

export function outcomeOfFailure(sent: boolean, ownMessage: string | null): { error: string; notShowing: boolean } {
	const fallback = sent ? 'The key could not be read. Check your connection and try again.' : 'The revoke could not be sent. Check your connection and try again.';
	return { error: ownMessage ?? fallback, notShowing: sent };
}
