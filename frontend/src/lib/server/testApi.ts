import { vi } from 'vitest';

const queries = (service: string) => ({
	name: 'io.best.agents.queries',
	version: '0.9.19',
	service,
	endpoints: [
		{ method: 'GET', path: '/queries' },
		{ method: 'GET', path: '/queries/{schema}/{version}' },
		{ method: 'GET', path: '/queries/{schema}' }
	]
});

const commands = (service: string) => ({
	name: 'io.best.agents.commands',
	version: '0.9.19',
	service,
	endpoints: [
		{ method: 'GET', path: '/commands' },
		{ method: 'POST', path: '/commands' },
		{ method: 'GET', path: '/commands/{schema}/{version}' }
	]
});

const events = (service: string) => ({
	name: 'io.best.agents.events',
	version: '0.9.19',
	service,
	endpoints: [
		{ method: 'GET', path: '/events' },
		{ method: 'GET', path: '/events/stream' }
	],
	push: { sse: true }
});

export const ADMIN_SERVICE = 'io.windlet.admin';

export const rootManifest = (origin: string) => ({
	best: {
		version: '0.9.19',
		authentication: { type: 'apiKey', in: 'header', scheme: 'X-Api-Key', tokenUrl: `${origin}/api/best/auth/token`, deviceAuthorizationUrl: `${origin}/api/best/auth/device` },
		services: {
			'io.windlet.platform': { version: '0.9.19', http: { endpoint: `${origin}/api/best/tenants` } },
			[ADMIN_SERVICE]: { version: '0.9.19', http: { endpoint: `${origin}/api/best/tenants/platform-001` } }
		},
		capabilities: [queries(ADMIN_SERVICE), commands(ADMIN_SERVICE), events(ADMIN_SERVICE)]
	}
});

export const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function serving(routes: Record<string, () => Response | Promise<Response>>) {
	return vi.fn(async (url: string, _init?: RequestInit) => (await routes[url]?.()) ?? answer(404, { error: { code: 'NOT_FOUND', message: 'No such page.' } }));
}

export function servingApi(origin: string, routes: Record<string, () => Response | Promise<Response>> = {}) {
	return serving({
		[`${origin}/.well-known/best/admin`]: () => answer(200, rootManifest(origin)),
		...routes
	});
}

export const asFetch = (f: ReturnType<typeof serving>) => f as unknown as typeof fetch;

export function sessionToken(expSeconds: number): string {
	const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
	return `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ sub: 'admin-1', exp: Math.floor(expSeconds) })}.signature`;
}
