import type { RequestEvent } from '@sveltejs/kit';
import { fetchRemoteApiWithAuth, FetchError } from './fetchTyped';
import { adminSurface, type QueryParams } from './surface';
import { getApiOrigin, isMockMode, json } from './utils';

export type RunQuery = <R>(name: string, params?: QueryParams) => Promise<R>;

export interface ProxyQueries<T> {
	read: (run: RunQuery) => Promise<T>;
	mock: () => T | null;
	timeoutMs?: number;
}

export interface ProxyRead<T> {
	query: string;
	params?: QueryParams;
	mock: () => T | null;
	timeoutMs?: number;
}

export async function proxyQueries<T>(event: RequestEvent, read: ProxyQueries<T>): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	if (isMockMode()) {
		const fixture = read.mock();
		return fixture === null ? json({ error: 'Not found.' }, 404) : json(fixture);
	}
	const origin = getApiOrigin();
	if (!origin) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const surface = await adminSurface(event.fetch, origin);
		const data = await read.read(<R>(name: string, params?: QueryParams) => fetchRemoteApiWithAuth<R>(event, event.fetch, surface.query(name, params), {}, read.timeoutMs));
		return json(data);
	} catch (err) {
		console.error(`[proxy] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		return refusalOf(err, event.cookies.get('hanko'));
	}
}

export function proxyRead<T>(event: RequestEvent, read: ProxyRead<T>): Promise<Response> {
	return proxyQueries<T>(event, { read: (run) => run<T>(read.query, read.params), mock: read.mock, timeoutMs: read.timeoutMs });
}

export const NOT_AN_ADMINISTRATOR = "This sign-in is not an administrator's. Sign in with an administrator's account.";

export function sessionInDate(token: string | undefined, nowMs = Date.now()): boolean {
	const payload = token?.split('.')[1];
	if (!payload) return false;
	try {
		const exp = (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: unknown }).exp;
		return typeof exp === 'number' && exp * 1000 > nowMs;
	} catch {
		return false;
	}
}

export function refusalOf(err: unknown, token?: string): Response {
	const status = err instanceof FetchError ? err.status : 502;
	if (status === 401 && !sessionInDate(token)) return json({ error: 'Sign in to see this.' }, 401);
	if (status === 401 || status === 403) return json({ error: NOT_AN_ADMINISTRATOR }, 403);
	if (status === 404) return json({ error: 'Not found.' }, 404);
	if (status >= 400 && status < 500) return json({ error: apiErrorText(err as FetchError) ?? 'The Windlet API refused this request.' }, status);
	return json({ error: 'The Windlet API did not answer. Try again in a moment.' }, 502);
}

export function apiErrorText(err: FetchError): string | null {
	const body = err.body.trim();
	if (!body) return null;
	try {
		const parsed = JSON.parse(body) as { error?: { message?: unknown } | null };
		const message = parsed.error && typeof parsed.error === 'object' ? parsed.error.message : null;
		return typeof message === 'string' && message ? message.slice(0, 300) : null;
	} catch {
		return null;
	}
}
