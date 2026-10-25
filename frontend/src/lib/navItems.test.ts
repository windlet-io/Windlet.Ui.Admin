import { describe, expect, it } from 'vitest';
import { backLinkOf, breadcrumbOf, isHomePage, nodeHref, NAV_ITEMS } from './navItems';

describe('navigation', () => {
	it('lists the admin space in one entry, lit on the fleet and on every node under it', () => {
		expect(NAV_ITEMS.map((i) => i.label)).toEqual(['Fleet']);
		const [fleet] = NAV_ITEMS;
		expect(fleet?.isActive('/fleet')).toBe(true);
		expect(fleet?.isActive('/fleet/')).toBe(true);
		expect(fleet?.isActive('/fleet/verda-a6000-1')).toBe(true);
		expect(fleet?.isActive('/fleetwood')).toBe(false);
		expect(fleet?.isActive('/')).toBe(false);
	});

	it('knows the fleet as the one home page', () => {
		expect(isHomePage('/fleet')).toBe(true);
		expect(isHomePage('/fleet/')).toBe(true);
		expect(isHomePage('/fleet/node-a1')).toBe(false);
		expect(isHomePage('/')).toBe(false);
	});

	it('crumbs a node under the fleet, with the node name as the platform spells it', () => {
		expect(breadcrumbOf('/fleet')).toEqual([{ label: 'Fleet', href: '/fleet' }]);
		expect(breadcrumbOf('/fleet/node-a1')).toEqual([
			{ label: 'Fleet', href: '/fleet' },
			{ label: 'node-a1', href: '/fleet/node-a1' }
		]);
		expect(breadcrumbOf('/logout')).toEqual([]);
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
