import type { RequestEvent } from '@sveltejs/kit';
import { FetchError, withSession } from './fetchTyped';
import { mockEventStream } from './mockStream';
import { refusalOf } from './proxy';
import { fleetSurface } from './surface';
import { getApiOrigin, getFleetTenant, isMockMode, json } from './utils';

function sseResponse(body: ReadableStream<Uint8Array>): Response {
	return new Response(body, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache, no-store, must-revalidate',
			'X-Accel-Buffering': 'no'
		}
	});
}

export async function proxyEventStream(event: RequestEvent): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	const lastEventId = event.request.headers.get('last-event-id');
	if (isMockMode()) return sseResponse(mockEventStream(lastEventId, event.request.signal));
	const origin = getApiOrigin();
	if (!origin) return json({ error: 'The Windlet API is not configured.' }, 503);
	const headers = withSession(event, { Accept: 'text/event-stream' });
	if (lastEventId) headers.set('Last-Event-ID', lastEventId);
	try {
		const surface = await fleetSurface(event.fetch, origin, getFleetTenant());
		const upstream = await event.fetch(surface.events, { headers, signal: event.request.signal });
		if (!upstream.ok || !upstream.body) {
			console.error(`[stream] ${event.url.pathname}: HTTP ${upstream.status}`);
			return refusalOf(new FetchError(upstream.status, `HTTP ${upstream.status}`, await upstream.text().catch(() => '')));
		}
		return sseResponse(upstream.body);
	} catch (err) {
		console.error(`[stream] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		return json({ error: 'The Windlet API did not answer. Try again in a moment.' }, 502);
	}
}
