import { MOCK_MODE, WINDLET_API_URL } from '$app/env/private';

export function isMockMode(): boolean {
	return (MOCK_MODE ?? '').toLowerCase() === 'true';
}

export function getApiOrigin(): string {
	try {
		const url = new URL(WINDLET_API_URL ?? '');
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : '';
	} catch {
		return '';
	}
}

export function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'no-cache, no-store, must-revalidate',
			...extraHeaders
		}
	});
}
