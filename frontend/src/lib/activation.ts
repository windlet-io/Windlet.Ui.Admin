import { FLEET_HREF } from './navItems';

export const USER_CODE_ALPHABET = 'CDFGHJKMNPQRTVWXY34679';
export const USER_CODE_LENGTH = 8;
export const ACTIVATE_HREF = '/activate';
const USER_CODE_PATTERN = new RegExp(`^[${USER_CODE_ALPHABET}]{${USER_CODE_LENGTH}}$`);
const REGISTRATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LANDING_PATTERN = new RegExp(`^${ACTIVATE_HREF}(\\?code=[${USER_CODE_ALPHABET}]{4}-[${USER_CODE_ALPHABET}]{4})?$`);

export function normaliseUserCode(raw: string | null | undefined): string {
	const code = (raw ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
	return USER_CODE_PATTERN.test(code) ? code : '';
}

export function formatUserCode(code: string): string {
	return code.length === USER_CODE_LENGTH ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export function isRegistrationId(value: unknown): value is string {
	return typeof value === 'string' && REGISTRATION_ID_PATTERN.test(value);
}

export function activationHref(code: string): string {
	return code ? `${ACTIVATE_HREF}?code=${formatUserCode(code)}` : ACTIVATE_HREF;
}

export function signInDestination(returnTo: string): string {
	return LANDING_PATTERN.test(returnTo) ? returnTo : FLEET_HREF;
}

export function minutesLeft(expiresAt: string, now: number): number {
	const left = Date.parse(expiresAt) - now;
	return Number.isFinite(left) && left > 0 ? Math.ceil(left / 60_000) : 0;
}
