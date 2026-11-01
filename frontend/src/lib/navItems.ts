import type { SessionState } from './state/session.svelte';

export type NavId = 'fleet' | 'logs' | 'prices' | 'settings';

export interface NavItem {
	id: NavId;
	label: string;
	href: string;
	isActive: (path: string) => boolean;
}

export const FLEET_HREF = '/fleet';
export const LOGS_HREF = '/logs';
export const PROFILE_HREF = '/profile';
export const PRICES_HREF = '/prices';
export const SETTINGS_HREF = '/settings';

export const NAV_ITEMS: NavItem[] = [
	{ id: 'fleet', label: 'Fleet', href: FLEET_HREF, isActive: (p) => /^\/fleet(\/|$)/.test(p) },
	{ id: 'logs', label: 'Logs', href: LOGS_HREF, isActive: (p) => /^\/logs\/?$/.test(p) },
	{ id: 'prices', label: 'Prices', href: PRICES_HREF, isActive: (p) => /^\/prices\/?$/.test(p) },
	{ id: 'settings', label: 'Settings', href: SETTINGS_HREF, isActive: (p) => /^\/settings\/?$/.test(p) }
];

export function nodeHref(node: string): string {
	return `${FLEET_HREF}/${encodeURIComponent(node)}`;
}

export function isHomePage(path: string): boolean {
	return /^\/fleet\/?$/.test(path);
}

export interface Crumb {
	label: string;
	href: string;
}

export function breadcrumbOf(path: string, nameOf: (id: string) => string = (id) => id): Crumb[] {
	const segments = path.split('/').filter(Boolean).map(decodeURIComponent);
	if (segments[0] !== 'fleet') return [];
	const crumbs: Crumb[] = [{ label: 'Fleet', href: FLEET_HREF }];
	if (segments[1]) crumbs.push({ label: nameOf(segments[1]), href: nodeHref(segments[1]) });
	return crumbs;
}

export function backLinkOf(path: string): Crumb | null {
	const crumbs = breadcrumbOf(path);
	if (crumbs.length < 2) return null;
	return crumbs[crumbs.length - 2] ?? null;
}

export function userMenuLinks(state: SessionState): { label: string; href: string }[] {
	return state === 'authenticated' ? [{ label: 'Profile', href: PROFILE_HREF }] : [];
}
