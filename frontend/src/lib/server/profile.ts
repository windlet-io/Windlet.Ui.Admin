import type { RequestEvent } from '@sveltejs/kit';
import type { Administrators, Profile } from '#lib/apiTypes.js';
import { mockAdministrators } from './mockData';
import { proxyQueries } from './proxy';
import { cleanLabel } from './sanitise';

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
