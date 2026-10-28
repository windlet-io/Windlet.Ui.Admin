import type { PlatformSetting } from './apiTypes';
import { formatBytes, formatNumber } from './format';

export const GIB = 1024 ** 3;

export const SET_WARNING = 'The value holds for every account from the moment it is set.';

export function unitOf(setting: PlatformSetting): string {
	return setting.unit === 'bytes' ? 'GiB' : '';
}

export function showValue(setting: PlatformSetting, value: number): string {
	if (setting.unit !== 'bytes') return formatNumber(value, 0);
	return value % GIB === 0 ? `${formatNumber(value / GIB, 0)} GiB` : `${formatBytes(value)} (${formatNumber(value, 0)} bytes)`;
}

export function inputOf(setting: PlatformSetting): string {
	return setting.unit === 'bytes' ? String(Math.round((setting.value / GIB) * 100) / 100) : String(setting.value);
}

export type Parsed = { value: number; error: null } | { value: null; error: string };

export function parseInput(setting: PlatformSetting, text: string): Parsed {
	const trimmed = text.trim();
	if (!/^\d+(\.\d+)?$/.test(trimmed)) return { value: null, error: `Enter a number${setting.unit === 'bytes' ? ' of GiB' : ''}.` };
	const value = setting.unit === 'bytes' ? Math.round(Number(trimmed) * GIB) : Number(trimmed);
	if (!Number.isSafeInteger(value)) return { value: null, error: 'Enter a whole number.' };
	if (value < setting.minimum || value > setting.maximum)
		return { value: null, error: `Enter between ${showValue(setting, setting.minimum)} and ${showValue(setting, setting.maximum)}.` };
	return { value, error: null };
}

export function pendingValue(setting: PlatformSetting, draft: string | undefined): number | null {
	if (draft === undefined) return null;
	const { value } = parseInput(setting, draft);
	return value !== null && value !== setting.value ? value : null;
}

export interface Awaited {
	value: number;
	setAt: string | null;
}

export function awaitedFrom(setting: PlatformSetting): Awaited {
	return { value: setting.value, setAt: setting.set_at };
}

export function without<T>(record: Record<string, T>, names: string[]): Record<string, T> {
	return Object.fromEntries(Object.entries(record).filter(([name]) => !names.includes(name)));
}

export interface Edits {
	drafts: Record<string, string>;
	errors: Record<string, string>;
	awaited: Record<string, Awaited>;
}

export const NO_EDITS: Edits = { drafts: {}, errors: {}, awaited: {} };

export function edited(edits: Edits, name: string, text: string): Edits {
	return { drafts: { ...edits.drafts, [name]: text }, errors: without(edits.errors, [name]), awaited: without(edits.awaited, [name]) };
}

export function answered(edits: Edits, name: string, outcome: Pick<SetOutcome, 'error' | 'reread'>, sentFrom: Awaited): Edits {
	if (!outcome.error) return { drafts: without(edits.drafts, [name]), errors: without(edits.errors, [name]), awaited: without(edits.awaited, [name]) };
	return {
		drafts: edits.drafts,
		errors: { ...edits.errors, [name]: outcome.error },
		awaited: outcome.reread ? { ...edits.awaited, [name]: sentFrom } : without(edits.awaited, [name])
	};
}

export function settle(edits: Edits, settings: PlatformSetting[]): Edits {
	const done = settings
		.filter((s) => {
			const sent = edits.awaited[s.name];
			return sent !== undefined && (sent.value !== s.value || sent.setAt !== s.set_at);
		})
		.map((s) => s.name);
	if (done.length === 0) return edits;
	return { drafts: without(edits.drafts, done), errors: without(edits.errors, done), awaited: without(edits.awaited, done) };
}

export function provenance(setting: PlatformSetting, formatAt: (iso: string | null) => string): string {
	if (setting.is_default || !setting.set_at) return 'The default: no administrator has set it.';
	return `Set by ${setting.set_by_you ? 'you' : 'another administrator'}, ${formatAt(setting.set_at)}.`;
}

export interface SetOutcome {
	error: string;
	reread: boolean;
	recheckSession: boolean;
}

export function outcomeOfSet(status: number, body: { error?: string; unconfirmed?: boolean } | null): SetOutcome {
	if (status >= 200 && status < 300) return { error: '', reread: true, recheckSession: false };
	if (status === 401) return { error: 'Sign in again to change a setting.', reread: false, recheckSession: true };
	if (body?.unconfirmed) return { error: body.error ?? 'The change was sent and is not showing yet.', reread: true, recheckSession: false };
	return { error: body?.error || 'The setting could not be changed. Try again in a moment.', reread: false, recheckSession: false };
}
