import type { RequestEvent } from '@sveltejs/kit';
import type { Administrators, CommandAccepted, Profile } from '#lib/apiTypes.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { FetchError } from './fetchTyped';
import { mockAdministrators, mockRevoke } from './mockData';
import { apiErrorText, proxyQueries, refusalOf } from './proxy';
import { cleanLabel } from './sanitise';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { getApiOrigin, isMockMode, json } from './utils';

const REVOKE_TIMEOUT_MS = 30_000;
const REVOKE = { type: 'RevokeAdminKey', dataschema: 'revoke-admin-key/1.0' } as const;
export const REVOKE_UNCONFIRMED = 'The revoke was sent, and its answer did not come back in time: the key is read again until it is gone.';

export function profileOf(answer: Administrators): Profile {
	const own = answer.administrators.find((a) => a.self === true);
	return own ? { key: { label: cleanLabel(own.keyLabel), created_at: own.keyCreatedAt } } : { key: null };
}

export function readProfile(event: RequestEvent): Promise<Response> {
	return proxyQueries<Profile>(event, {
		read: async (run) => profileOf(await run<Administrators>('get-administrators')),
		mock: () => profileOf(mockAdministrators())
	});
}

export async function revokeKey(event: RequestEvent): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	if (isMockMode()) return json(mockRevoke(), 201);
	if (!getApiOrigin()) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const accepted = (await sendCloudEventCommand(event, createCloudEvent({ source: 'windlet-ui-admin', ...REVOKE, payload: {} }), REVOKE_TIMEOUT_MS)) as Partial<CommandAccepted> | null;
		return json({ id: accepted?.id ?? null, correlationId: accepted?.correlationId ?? null }, 201);
	} catch (err) {
		console.error(`[profile] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		if (err instanceof FetchError && err.status === 504) return json({ error: REVOKE_UNCONFIRMED, unconfirmed: true }, 503);
		if (err instanceof FetchError && err.status === 503 && apiErrorText(err)) return json({ error: apiErrorText(err), unconfirmed: true }, 503);
		if (err instanceof FetchError && err.status === 404 && apiErrorText(err)) return json({ error: apiErrorText(err) }, 404);
		return refusalOf(err, event.cookies.get('hanko'));
	}
}
