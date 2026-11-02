import type { RequestEvent } from '@sveltejs/kit';
import type { AccountPricesAnswer, CommandAccepted, FleetNodes, PlatformSettingEntry, PlatformSettingsAnswer, PriceAmount, Prices } from '#lib/apiTypes.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { FetchError } from './fetchTyped';
import { apiErrorText, proxyQueries, refusalOf } from './proxy';
import { sanitiseText } from './sanitise';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { NO_CURRENCY, SET_UNCONFIRMED } from './settings';
import { getApiOrigin, isMockMode, json } from './utils';

const SET_TIMEOUT_MS = 30_000;
const SET_GLOBAL = { type: 'SetPlatformSetting', dataschema: 'set-platform-setting/1.0' } as const;
const SET_ACCOUNT = { type: 'SetAccountPrice', dataschema: 'set-account-price/1.0' } as const;
const PRICE = /^price(\.[a-z0-9_]+)+$/;
const ACCOUNT = /^\S{1,64}$/;

export function globalAmounts(answer: PlatformSettingsAnswer): PriceAmount[] {
	return answer.settings
		.filter((s): s is PlatformSettingEntry => s.type === 'integer' && PRICE.test(s.name))
		.map((s) => ({
			name: s.name,
			label: sanitiseText(s.label, 120) || s.name,
			description: sanitiseText(s.description, 1000),
			value: s.value,
			minimum: s.minimum,
			maximum: s.maximum,
			global: null,
			override: null,
			set_by_you: s.set_by_self === true,
			set_at: s.set_at
		}));
}

export function accountAmounts(answer: AccountPricesAnswer): PriceAmount[] {
	return answer.amounts.map((a) => ({
		name: a.name,
		label: sanitiseText(a.label, 120) || a.name,
		description: sanitiseText(a.description, 1000),
		value: a.value,
		minimum: a.minimum,
		maximum: a.maximum,
		global: a.global,
		override: a.override,
		set_by_you: a.set_by_self === true,
		set_at: a.set_at
	}));
}

export function hostingAccounts(fleet: FleetNodes): string[] {
	const accounts = fleet.nodes.flatMap((n) => (n.owner.kind === 'hosted' ? [n.owner.account] : []));
	return [...new Set(accounts)].sort();
}

export function readPrices(event: RequestEvent): Promise<Response> {
	const wanted = event.url.searchParams.get('account')?.trim() || null;
	if (wanted !== null && !ACCOUNT.test(wanted)) return Promise.resolve(json({ error: 'Name an account by its id, as the fleet shows it.' }, 400));
	return proxyQueries<Prices>(event, {
		read: async (run) => {
			const [settings, menu, fleet, account] = await Promise.all([
				run<PlatformSettingsAnswer>('get-platform-settings'),
				run<{ currency: string | null }>('get-menu'),
				run<FleetNodes>('get-fleet'),
				wanted === null
					? null
					: run<AccountPricesAnswer>('get-account-prices', { account: wanted }).catch((err: unknown) => {
							if (err instanceof FetchError && err.status === 400) return { refused: apiErrorText(err) ?? 'The Windlet API refused this account.' };
							throw err;
						})
			]);
			const refused = account && 'refused' in account ? sanitiseText(account.refused, 300) : null;
			return {
				currency: sanitiseText(menu.currency, 8) || NO_CURRENCY,
				amounts: globalAmounts(settings),
				accounts: hostingAccounts(fleet),
				account: account && !('refused' in account) ? { id: account.account, amounts: accountAmounts(account) } : null,
				refused
			};
		},
		mock: () => ({ currency: NO_CURRENCY, amounts: [], accounts: [], account: null, refused: 'Prices are read and set against the Windlet API, not in mock mode.' })
	});
}

export function requestedPrice(body: unknown): { name: string; value: string; account: string | null } | null {
	if (!body || typeof body !== 'object') return null;
	const { name, value, account } = body as { name?: unknown; value?: unknown; account?: unknown };
	if (typeof name !== 'string' || name.length > 64 || !PRICE.test(name)) return null;
	const onAccount = typeof account === 'string' && ACCOUNT.test(account);
	if (account !== undefined && account !== null && !onAccount) return null;
	if (typeof value !== 'string' || !(/^\d{1,16}$/.test(value) || (onAccount && value === 'default'))) return null;
	return { name, value, account: onAccount ? account : null };
}

export async function setPrice(event: RequestEvent): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	const wanted = requestedPrice(await event.request.json().catch(() => null));
	if (!wanted) return json({ error: 'Name an amount and give its value as a whole number.' }, 400);
	if (isMockMode()) return json({ error: 'Prices are set against the Windlet API, not in mock mode.' }, 400);
	if (!getApiOrigin()) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const command = wanted.account
			? createCloudEvent({ source: 'windlet-ui-admin', ...SET_ACCOUNT, payload: { TenantId: wanted.account, Name: wanted.name, Value: wanted.value } })
			: createCloudEvent({ source: 'windlet-ui-admin', ...SET_GLOBAL, payload: { Name: wanted.name, Value: wanted.value } });
		const accepted = (await sendCloudEventCommand(event, command, SET_TIMEOUT_MS)) as Partial<CommandAccepted> | null;
		return json({ id: accepted?.id ?? null, correlationId: accepted?.correlationId ?? null }, 201);
	} catch (err) {
		console.error(`[prices] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		if (err instanceof FetchError && err.status === 504) return json({ error: SET_UNCONFIRMED, unconfirmed: true }, 503);
		if (err instanceof FetchError && err.status === 503 && apiErrorText(err)) return json({ error: apiErrorText(err), unconfirmed: true }, 503);
		return refusalOf(err, event.cookies.get('hanko'));
	}
}
