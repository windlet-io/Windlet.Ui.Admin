import { describe, expect, it } from 'vitest';
import { backLinkOf, breadcrumbOf, isHomePage, menuAddHref, nodeHref, NAV_ITEMS, supportHref, userMenuLinks } from './navItems';

describe('navigation', () => {
	it('lists the visitors, the fleet, lit on the fleet and on every node under it, support, the logs, the menu, the prices and the settings', () => {
		expect(NAV_ITEMS.map((i) => i.id)).toEqual(['visitors', 'fleet', 'support', 'logs', 'menu', 'prices', 'settings']);
		expect(NAV_ITEMS.map((i) => i.label)).toEqual(['Visitors', 'Fleet', 'Support', 'Logs', 'Menu', 'Prices', 'Settings']);
		const [visitors, fleet, support, logs, menu, prices, settings] = NAV_ITEMS;
		expect(visitors?.href).toBe('/visitors');
		expect(visitors?.isActive('/visitors')).toBe(true);
		expect(visitors?.isActive('/visitorsx')).toBe(false);
		expect(visitors?.isActive('/fleet')).toBe(false);
		expect(menu?.href).toBe('/menu');
		expect(menu?.isActive('/menu')).toBe(true);
		expect(menu?.isActive('/menus')).toBe(false);
		expect(support?.isActive('/support')).toBe(true);
		expect(support?.isActive('/support/acct-1')).toBe(true);
		expect(support?.isActive('/supported')).toBe(false);
		expect(logs?.href).toBe('/logs');
		expect(logs?.isActive('/logs')).toBe(true);
		expect(logs?.isActive('/logs/')).toBe(true);
		expect(logs?.isActive('/logsx')).toBe(false);
		expect(logs?.isActive('/fleet')).toBe(false);
		expect(prices?.isActive('/prices')).toBe(true);
		expect(prices?.isActive('/settings')).toBe(false);
		expect(settings?.isActive('/settings')).toBe(true);
		expect(settings?.isActive('/settings/')).toBe(true);
		expect(settings?.isActive('/settingsx')).toBe(false);
		expect(settings?.isActive('/fleet')).toBe(false);
		expect(fleet?.isActive('/fleet')).toBe(true);
		expect(fleet?.isActive('/fleet/')).toBe(true);
		expect(fleet?.isActive('/fleet/fleet-a100-1')).toBe(true);
		expect(fleet?.isActive('/fleetwood')).toBe(false);
		expect(fleet?.isActive('/')).toBe(false);
	});

	it('knows the fleet as the one home page', () => {
		expect(isHomePage('/fleet')).toBe(true);
		expect(isHomePage('/fleet/')).toBe(true);
		expect(isHomePage('/fleet/node-a1')).toBe(false);
		expect(isHomePage('/')).toBe(false);
	});

	it('crumbs a thread under support, and goes back to the list from it', () => {
		expect(supportHref('acct 1')).toBe('/support/acct%201');
		expect(breadcrumbOf('/support/acct-1')).toEqual([
			{ label: 'Support', href: '/support' },
			{ label: 'acct-1', href: '/support/acct-1' }
		]);
		expect(backLinkOf('/support/acct-1')).toEqual({ label: 'Support', href: '/support' });
		expect(backLinkOf('/support')).toBeNull();
	});

	it('crumbs a node under the fleet, with the node name as the platform spells it', () => {
		expect(breadcrumbOf('/fleet')).toEqual([{ label: 'Fleet', href: '/fleet' }]);
		expect(breadcrumbOf('/fleet/node-a1')).toEqual([
			{ label: 'Fleet', href: '/fleet' },
			{ label: 'node-a1', href: '/fleet/node-a1' }
		]);
		expect(breadcrumbOf('/logout')).toEqual([]);
		expect(breadcrumbOf('/logs')).toEqual([]);
	});

	it("crumbs a node by the name the fleet read gave it, and by its id until it is read", () => {
		const id = '00000000-0000-4000-8000-0000000001a1';
		expect(breadcrumbOf(`/fleet/${id}`, (x) => (x === id ? 'fleet-a100-1' : x))[1]).toEqual({ label: 'fleet-a100-1', href: `/fleet/${id}` });
		expect(breadcrumbOf(`/fleet/${id}`)[1]?.label).toBe(id);
	});

	it('links the menu ready to add a device name, encoded', () => {
		expect(menuAddHref('NVIDIA RTX PRO 6000 Blackwell Workstation Edition')).toBe('/menu?add=NVIDIA%20RTX%20PRO%206000%20Blackwell%20Workstation%20Edition');
		expect(menuAddHref('a&b')).toBe('/menu?add=a%26b');
	});

	it('links a node by its encoded name', () => {
		expect(nodeHref('node-a1')).toBe('/fleet/node-a1');
		expect(nodeHref('a/b')).toBe('/fleet/a%2Fb');
	});

	it('goes back from a node to the fleet and from the fleet nowhere', () => {
		expect(backLinkOf('/fleet/node-a1')).toEqual({ label: 'Fleet', href: '/fleet' });
		expect(backLinkOf('/fleet')).toBeNull();
	});
});

describe('the user menu', () => {
	it('offers the profile to a signed-in admin only, and keeps it out of the primary navigation', () => {
		expect(userMenuLinks('authenticated')).toEqual([{ label: 'Profile', href: '/profile' }]);
		expect(userMenuLinks('anonymous')).toEqual([]);
		expect(userMenuLinks('pending')).toEqual([]);
		expect(NAV_ITEMS.map((i) => i.href)).not.toContain('/profile');
		expect(breadcrumbOf('/profile')).toEqual([]);
	});
});
