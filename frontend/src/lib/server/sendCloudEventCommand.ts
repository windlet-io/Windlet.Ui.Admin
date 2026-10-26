import type { CloudEvent } from '#lib/cloudEvent.js';
import { fetchRemoteApiWithAuth, FetchError, type AuthEvent } from './fetchTyped';
import { adminSurface } from './surface';
import { getApiOrigin } from './utils';

type CommandEvent = AuthEvent & { locals: App.Locals; fetch: typeof fetch };

export async function sendCloudEventCommand<T extends Record<string, unknown>>(event: CommandEvent, cloudEvent: CloudEvent<T>, timeoutMs?: number): Promise<unknown> {
	if (!event.locals.isAuthenticated) throw new FetchError(401, 'Sign in to send a command.');
	const origin = getApiOrigin();
	if (!origin) throw new Error('WINDLET_API_URL is not set.');
	const surface = await adminSurface(event.fetch, origin);
	return fetchRemoteApiWithAuth<unknown>(
		event,
		event.fetch,
		surface.commands,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/cloudevents+json' },
			body: JSON.stringify(cloudEvent)
		},
		timeoutMs
	);
}
