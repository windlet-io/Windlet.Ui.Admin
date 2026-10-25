const DEFAULT_TIMEOUT_MS = 10_000;

export class FetchError extends Error {
	constructor(
		public readonly status: number,
		message: string,
		public readonly body = ''
	) {
		super(message);
		this.name = 'FetchError';
	}
}

export async function fetchTyped<T>(fetchFn: typeof fetch, url: string, options?: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const res = await fetchFn(url, { ...options, signal: controller.signal });
		if (!res.ok) {
			const body = await res.text().catch(() => '');
			throw new FetchError(res.status, `HTTP ${res.status}${body ? `: ${body.slice(0, 500)}` : ` ${res.statusText}`}`, body);
		}
		return (await res.json()) as T;
	} catch (err) {
		if (err instanceof Error && err.name === 'AbortError') throw new FetchError(504, `Request timed out after ${timeoutMs}ms`);
		throw err;
	} finally {
		clearTimeout(timeoutId);
	}
}

export type AuthEvent = { cookies: { get(name: string): string | undefined } };

const LANE_HEADER = /^x-(scope|lane)/i;

export function withSession(event: AuthEvent, init?: HeadersInit): Headers {
	const headers = new Headers(init ?? {});
	headers.delete('Authorization');
	for (const name of [...headers.keys()]) if (LANE_HEADER.test(name)) headers.delete(name);
	const jwt = event.cookies.get('hanko') ?? '';
	if (jwt) headers.set('Authorization', `Bearer ${jwt}`);
	return headers;
}

export async function fetchRemoteApiWithAuth<T>(
	event: AuthEvent,
	fetchFn: typeof fetch,
	url: string,
	options: RequestInit = {},
	timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
	const headers = withSession(event, options.headers);
	headers.set('Accept', 'application/json');
	return fetchTyped<T>(fetchFn, url, { ...options, headers }, timeoutMs);
}
