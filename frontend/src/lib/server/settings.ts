import type { RequestEvent } from '@sveltejs/kit';
import type { AccountSettingsAnswer, CommandAccepted, NumberSetting, PlatformSetting, PlatformSettings, PlatformSettingsAnswer } from '#lib/apiTypes.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { PLATFORMS, SETTING_TEXT_MAX } from '#lib/settingsView.js';
import { FetchError } from './fetchTyped';
import { mockPlatformSettings, mockSetPlatformSetting } from './mockData';
import { apiErrorText, proxyQueries, refusalOf } from './proxy';
import { sanitiseText } from './sanitise';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { getApiOrigin, isMockMode, json } from './utils';

const SET_TIMEOUT_MS = 30_000;
const SET = { type: 'SetPlatformSetting', dataschema: 'set-platform-setting/1.0' } as const;
const SET_ACCOUNT = { type: 'SetAccountSetting', dataschema: 'set-account-setting/1.0' } as const;
const NAME = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const ACCOUNT = /^\S{1,64}$/;
export const NO_CURRENCY = 'units';
export const SET_UNCONFIRMED = 'The change was sent, and its answer did not come back in time: the settings are read again.';

export function settingsOf(answer: PlatformSettingsAnswer, currency = NO_CURRENCY): PlatformSettings {
	return {
		settings: answer.settings
			.filter((s) => !s.name.startsWith('price.'))
			.map((s): PlatformSetting => {
				const facts = {
					name: s.name,
					category: sanitiseText(s.category, 40) || 'General',
					label: sanitiseText(s.label, 120) || s.name,
					description: sanitiseText(s.description, 1000),
					is_default: s.is_default,
					set_by_you: s.set_by_self === true,
					set_at: s.set_at
				};
				return s.type === 'integer'
					? { ...facts, kind: 'number', unit: sanitiseText(s.unit, 40), currency, value: s.value, default: s.default, minimum: s.minimum, maximum: s.maximum }
					: { ...facts, kind: 'text', list: s.type === 'sites', value: s.value, default: s.default };
			})
	};
}

/** One account's own values as number settings: the platform's value is the default, and is_default says the account holds none of its own. */
export function accountSettingsOf(answer: AccountSettingsAnswer, categoryOf: (name: string) => string, currency = NO_CURRENCY): NumberSetting[] {
	return answer.settings.map((s) => ({
		kind: 'number',
		name: s.name,
		category: categoryOf(s.name),
		label: sanitiseText(s.label, 120) || s.name,
		description: sanitiseText(s.description, 1000),
		unit: sanitiseText(s.unit, 40),
		currency,
		value: s.value,
		default: s.global,
		minimum: s.minimum,
		maximum: s.maximum,
		is_default: s.override === null,
		set_by_you: s.override !== null && s.set_by_self === true,
		set_at: s.override === null ? null : s.set_at
	}));
}

export function readSettings(event: RequestEvent): Promise<Response> {
	const wanted = event.url.searchParams.get('account')?.trim() || null;
	if (wanted !== null && !ACCOUNT.test(wanted)) return Promise.resolve(json({ error: 'Name an account by its id, as the admin feed and the fleet show it.' }, 400));
	return proxyQueries<PlatformSettings>(event, {
		read: async (run) => {
			const [settings, menu, account] = await Promise.all([
				run<PlatformSettingsAnswer>('get-platform-settings'),
				run<{ currency: string | null }>('get-menu').catch(() => ({ currency: null })),
				wanted === null
					? null
					: run<AccountSettingsAnswer>('get-account-settings', { account: wanted }).catch((err: unknown) => {
							if (err instanceof FetchError && err.status === 400) return { refused: apiErrorText(err) ?? 'The Windlet API refused this account.' };
							throw err;
						})
			]);
			const shown = settingsOf(settings, sanitiseText(menu.currency, 8) || NO_CURRENCY);
			const categoryOf = (name: string) => shown.settings.find((s) => s.name === name)?.category ?? 'General';
			if (account === null) return shown;
			return 'refused' in account
				? { ...shown, account: null, refused: sanitiseText(account.refused, 300) }
				: { ...shown, account: { id: account.account, settings: accountSettingsOf(account, categoryOf, sanitiseText(menu.currency, 8) || NO_CURRENCY) }, refused: null };
		},
		mock: () => (wanted === null ? settingsOf(mockPlatformSettings()) : { ...settingsOf(mockPlatformSettings()), account: null, refused: "An account's own values are read and set against the Windlet API, not in mock mode." })
	});
}

export function requestedSetting(body: unknown): { name: string; value: string; account: string | null } | null {
	if (!body || typeof body !== 'object') return null;
	const { name, value, account } = body as { name?: unknown; value?: unknown; account?: unknown };
	if (typeof name !== 'string' || name.length > 64 || !NAME.test(name)) return null;
	if (account !== undefined && account !== null) {
		// An account's own value is a whole number, or the platform's again.
		if (typeof account !== 'string' || !ACCOUNT.test(account)) return null;
		return typeof value === 'string' && (/^\d{1,16}$/.test(value) || value === PLATFORMS) ? { name, value, account } : null;
	}
	if (typeof value !== 'string' || !value.isWellFormed()) return null;
	const clean = sanitiseText(value, SETTING_TEXT_MAX + 1);
	return clean && clean.length <= SETTING_TEXT_MAX ? { name, value: clean, account: null } : null;
}

export async function setSetting(event: RequestEvent): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	const wanted = requestedSetting(await event.request.json().catch(() => null));
	if (!wanted) return json({ error: 'Name a setting and give its value.' }, 400);
	if (isMockMode()) {
		if (wanted.account) return json({ error: "An account's own values are set against the Windlet API, not in mock mode." }, 400);
		const accepted = mockSetPlatformSetting(wanted.name, wanted.value, event.locals.subject ?? '');
		return accepted ? json(accepted, 201) : json({ error: 'No such setting, or a value outside its bounds.' }, 400);
	}
	if (!getApiOrigin()) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const command = wanted.account
			? createCloudEvent({ source: 'windlet-ui-admin', ...SET_ACCOUNT, payload: { TenantId: wanted.account, Name: wanted.name, Value: wanted.value } })
			: createCloudEvent({ source: 'windlet-ui-admin', ...SET, payload: { Name: wanted.name, Value: wanted.value } });
		const accepted = (await sendCloudEventCommand(event, command, SET_TIMEOUT_MS)) as Partial<CommandAccepted> | null;
		return json({ id: accepted?.id ?? null, correlationId: accepted?.correlationId ?? null }, 201);
	} catch (err) {
		console.error(`[settings] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		if (err instanceof FetchError && err.status === 504) return json({ error: SET_UNCONFIRMED, unconfirmed: true }, 503);
		if (err instanceof FetchError && err.status === 503 && apiErrorText(err)) return json({ error: apiErrorText(err), unconfirmed: true }, 503);
		return refusalOf(err, event.cookies.get('hanko'));
	}
}
