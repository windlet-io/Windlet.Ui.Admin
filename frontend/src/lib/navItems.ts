import type { SessionState } from './state/session.svelte';

export type NavId = 'visitors' | 'fleet' | 'support' | 'logs' | 'menu' | 'prices' | 'settings';

export interface NavItem {
	id: NavId;
	label: string;
	href: string;
	isActive: (path: string) => boolean;
}

export const VISITORS_HREF = '/visitors';
export const FLEET_HREF = '/fleet';
export const LOGS_HREF = '/logs';
export const MENU_HREF = '/menu';
export const PROFILE_HREF = '/profile';
export const PRICES_HREF = '/prices';
export const SETTINGS_HREF = '/settings';
export const SUPPORT_HREF = '/support';

export const NAV_ITEMS: NavItem[] = [
	{ id: 'visitors', label: 'Visitors', href: VISITORS_HREF, isActive: (p) => /^\/visitors\/?$/.test(p) },
	{ id: 'fleet', label: 'Fleet', href: FLEET_HREF, isActive: (p) => /^\/fleet(\/|$)/.test(p) },
	{ id: 'support', label: 'Support', href: SUPPORT_HREF, isActive: (p) => /^\/support(\/|$)/.test(p) },
	{ id: 'logs', label: 'Logs', href: LOGS_HREF, isActive: (p) => /^\/logs\/?$/.test(p) },
	{ id: 'menu', label: 'Menu', href: MENU_HREF, isActive: (p) => /^\/menu\/?$/.test(p) },
	{ id: 'prices', label: 'Prices', href: PRICES_HREF, isActive: (p) => /^\/prices\/?$/.test(p) },
	{ id: 'settings', label: 'Settings', href: SETTINGS_HREF, isActive: (p) => /^\/settings\/?$/.test(p) }
];

export function nodeHref(node: string): string {
	return `${FLEET_HREF}/${encodeURIComponent(node)}`;
}

export function menuAddHref(deviceName: string): string {
	return `${MENU_HREF}?add=${encodeURIComponent(deviceName)}`;
}

export function supportHref(account: string): string {
	return `${SUPPORT_HREF}/${encodeURIComponent(account)}`;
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
	if (segments[0] === 'support') {
		const crumbs: Crumb[] = [{ label: 'Support', href: SUPPORT_HREF }];
		if (segments[1]) crumbs.push({ label: segments[1], href: supportHref(segments[1]) });
		return crumbs;
	}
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
