import { FLEET_HREF } from './navItems';

export const USER_CODE_ALPHABET = 'CDFGHJKMNPQRTVWXY34679';
export const USER_CODE_LENGTH = 8;
export const ACTIVATE_HREF = '/activate';
const USER_CODE_PATTERN = new RegExp(`^[${USER_CODE_ALPHABET}]{${USER_CODE_LENGTH}}$`);
const REGISTRATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export type Decision = 'approve' | 'deny';

export function decidedBy(status: string): Decision | null {
	return status === 'approved' ? 'approve' : status === 'denied' ? 'deny' : null;
}

export function sameAgent(told: string, shown: string): boolean {
	return agentName(told) === agentName(shown);
}

export function agentName(label: string): string {
	return label || 'An agent that gave no name';
}

export function signInDestination(returnTo: string): string {
	if (!returnTo.startsWith('/') || returnTo.startsWith('//') || returnTo.startsWith('/\\')) return FLEET_HREF;
	const url = new URL(returnTo, 'http://admin.invalid');
	return url.pathname === ACTIVATE_HREF ? activationHref(normaliseUserCode(url.searchParams.get('code'))) : FLEET_HREF;
}
