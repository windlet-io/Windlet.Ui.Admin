import type { Handle } from '@sveltejs/kit/hooks';
import { HANKO_API_URL } from '$app/env/private';
import { MOCK_USER } from '#lib/server/mockData.js';
import { isMockMode } from '#lib/server/utils.js';

const BOT_PATH_PATTERN = /wp-(?:admin|login|includes|content)|\.php$|\/\.env|\/\.git(?:\/|$)|\/config\.json$|\/\.aws\//i;

const TIMEOUT_MS = 5000;
const RETRY_TIMEOUT_MS = 2500;

async function fetchOnce(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, { ...options, signal: controller.signal });
	} finally {
		clearTimeout(timeoutId);
	}
}

async function fetchHanko(url: string, options: RequestInit = {}): Promise<Response> {
	try {
		return await fetchOnce(url, options, TIMEOUT_MS);
	} catch (err) {
		if (!(err instanceof Error && err.name === 'AbortError')) throw err;
		console.warn(`[hooks] Hanko timed out after ${TIMEOUT_MS}ms; retrying once on a fresh connection`);
		const headers = { ...(options.headers as Record<string, string> | undefined), Connection: 'close' };
		return await fetchOnce(url, { ...options, headers }, RETRY_TIMEOUT_MS);
	}
}

function hankoApiUrl(): string {
	return (HANKO_API_URL || import.meta.env.VITE_HANKO_API_URL || '').replace(/\/$/, '');
}

async function resolveHanko(token: string): Promise<{ subject: string; userEmail: string } | null> {
	const api = hankoApiUrl();
	if (!api) return null;
	try {
		const validation = await fetchHanko(`${api}/sessions/validate`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ session_token: token })
		});
		if (!validation.ok) return null;
		const verdict = (await validation.json()) as { is_valid?: boolean };
		if (!verdict.is_valid) return null;
		const me = await fetchHanko(`${api}/me`, { headers: { Authorization: `Bearer ${token}` } });
		if (!me.ok) return null;
		const data = (await me.json()) as { user_id?: string; id?: string; emails?: { address: string; is_primary?: boolean }[] };
		const userId = data.user_id || data.id || '';
		if (!userId) return null;
		const userEmail = data.emails?.find((e) => e.is_primary)?.address || data.emails?.[0]?.address || '';
		return { subject: userId, userEmail };
	} catch (err) {
		console.error('[hooks] Hanko validation failed:', err instanceof Error ? err.message : err);
		return null;
	}
}

export const handle: Handle = async ({ event, resolve }) => {
	if (BOT_PATH_PATTERN.test(event.url.pathname)) return new Response(null, { status: 404 });

	event.locals.subject = '';
	event.locals.userEmail = '';
	event.locals.isAuthenticated = false;

	if (isMockMode()) {
		event.locals.subject = MOCK_USER.subject;
		event.locals.userEmail = MOCK_USER.userEmail;
		event.locals.isAuthenticated = true;
	} else {
		const token = event.cookies.get('hanko');
		if (token) {
			const user = await resolveHanko(token);
			if (user) {
				event.locals.subject = user.subject;
				event.locals.userEmail = user.userEmail;
				event.locals.isAuthenticated = true;
			}
		}
	}

	const response = await resolve(event);

	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
	response.headers.set('X-Robots-Tag', 'noindex, nofollow');
	if ((response.headers.get('content-type') ?? '').includes('text/html')) {
		response.headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
	}
	return response;
};
