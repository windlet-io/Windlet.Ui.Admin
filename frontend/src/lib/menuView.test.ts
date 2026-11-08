import { describe, expect, it } from 'vitest';
import type { MenuOffers, SetFilter, SetOffer } from './apiTypes';
import { accepts, checkMenu, draftsOf, droppedOf, droppedText, GIB, hourRange, deviceNamesOf, isCardsFact, isMenuFact, isOffersFact, type MenuEdit, newFilter, newOffer, outcomeOfSave, parseFilter, parseOffer, perSecondOf, problems, reconcile, scrollFor, setAtText, showRange, unsoldRows, versionAtLeast, withDeviceName, withoutDeviceName } from './menuView';

const offer = (id: string, perSecond: number, over: Partial<SetOffer> = {}): SetOffer => ({
	Id: id,
	Model: id.toUpperCase(),
	DeviceNames: [`NVIDIA ${id}`],
	MemoryBytes: 24 * GIB,
	ComputeApi: 'cuda',
	ComputeVersion: '12',
	HostMemoryBytes: 24 * GIB,
	DiskBytes: 50 * GIB,
	PricePerSecond: perSecond,
	...over
});

const filter = (over: Partial<SetFilter> = {}): SetFilter => ({ Id: 'cuda-24gb', MemoryBytes: 24 * GIB, ComputeApi: 'cuda', ComputeVersion: '12', ...over });

const READ: MenuOffers = {
	currency: 'EUR',
	offers: [
		{
			id: 'a100-80gb',
			model: 'A100',
			title: 'A100 · 80 GB · CUDA 12',
			description: 'A data-centre card.',
			device_names: ['NVIDIA A100 80GB PCIe'],
			memory_bytes: 85899345920,
			compute: { api: 'cuda', version: '12' },
			host_memory_bytes: 51539607552,
			disk_bytes: 1_000_000_007,
			price_per_second: 0.000600000001,
			price_per_hour: 2.16,
			cards: 1
		}
	],
	filters: [
		{ id: 'cuda-80gb', description: null, memory_bytes: 85899345920, compute: { api: 'cuda', version: '12' }, host_memory_bytes: null, disk_bytes: null, offers: ['a100-80gb'], price_per_second: { low: 0.0006, high: 0.0006 }, price_per_hour: { low: 2.16, high: 2.16 } }
	],
	offers_set_at: null,
	filters_set_at: null,
	unsold: [
		{ device_name: 'NVIDIA RTX PRO 6000 Blackwell Workstation Edition', cards: 1 },
		{ device_name: 'NVIDIA RTX A6000', cards: 2 }
	]
};

describe("a filter's offers, by the API's rule", () => {
	it('compares versions part by part, a missing part as 0, and takes any when none is wanted', () => {
		expect(versionAtLeast('13.0', '12.8')).toBe(true);
		expect(versionAtLeast('12', '12.8')).toBe(false);
		expect(versionAtLeast('12.8', '12.8.0')).toBe(true);
		expect(versionAtLeast(null, '12')).toBe(false);
		expect(versionAtLeast(null, null)).toBe(true);
		expect(versionAtLeast('12', '')).toBe(true);
		expect(versionAtLeast('12.x', '12')).toBe(false);
	});

	it('accepts each offer meeting every floor on the same compute API, ignoring case, cheapest first and then by id', () => {
		const offers = [
			offer('rtx-4090', 0.00022),
			offer('rtx-3090', 0.00008),
			offer('rtx-5090', 0.00019, { MemoryBytes: 32 * GIB, ComputeVersion: '12.8' }),
			offer('mi300', 0.0001, { ComputeApi: 'rocm' }),
			offer('small-disk', 0.00001, { DiskBytes: undefined }),
			offer('old', 0.00001, { ComputeVersion: '11.8' }),
			offer('rtx-3090b', 0.00008)
		];
		expect(accepts(filter({ DiskBytes: 50 * GIB }), offers).map((o) => o.Id)).toEqual(['rtx-3090', 'rtx-3090b', 'rtx-5090', 'rtx-4090']);
		expect(accepts(filter({ ComputeApi: 'cuda', MemoryBytes: 32 * GIB }), offers).map((o) => o.Id)).toEqual(['rtx-5090']);
		expect(accepts(filter({ ComputeApi: 'rocm' }), offers).map((o) => o.Id)).toEqual(['mi300']);
		expect(accepts({ ...filter(), ComputeApi: 'CUDA' as never }, [offer('x', 1)]).map((o) => o.Id)).toEqual(['x']);
		expect(accepts(filter({ HostMemoryBytes: 48 * GIB }), offers)).toEqual([]);
	});

	it('gives the price range by the hour', () => {
		const range = hourRange([offer('a', 0.00008), offer('b', 0.0006)]);
		expect(range).toEqual({ low: 0.288, high: 2.16 });
		expect(showRange(range!, 'EUR')).toBe('EUR 0.288–2.16 an hour');
		expect(showRange({ low: 2.16, high: 2.16 }, 'EUR')).toBe('EUR 2.16 an hour');
		expect(hourRange([])).toBeNull();
	});
});

describe('what the API would refuse', () => {
	it('names an id used twice, a device name on two offers whatever its case, and a filter that accepts no offer', () => {
		const found = problems([offer('rtx-3090', 0.1), offer('rtx-4090', 0.2, { DeviceNames: [' nvidia rtx-3090 '] })], [filter({ Id: 'rtx-3090' }), filter({ Id: 'big', MemoryBytes: 200 * GIB })]);
		expect(found).toEqual(["'rtx-3090' names more than one offer or filter", "device 'NVIDIA rtx-3090' is named by offers rtx-3090, rtx-4090", "filter 'big' accepts no offer"]);
		expect(problems([offer('a', 0.1)], [filter()])).toEqual([]);
	});
});

describe('an offer as it is typed', () => {
	it('sends the bytes and the price it was read with when their figures are not changed, so nothing drifts', () => {
		const [draft] = draftsOf(READ).offers;
		expect(draft).toMatchObject({ memory: '80', hostMemory: '48', disk: '0.93', pricePerHour: '2.16', computeApi: 'cuda', computeVersion: '12' });
		expect(parseOffer(draft!).value).toEqual({
			Id: 'a100-80gb',
			Model: 'A100',
			Description: 'A data-centre card.',
			DeviceNames: ['NVIDIA A100 80GB PCIe'],
			MemoryBytes: 85899345920,
			ComputeApi: 'cuda',
			ComputeVersion: '12',
			HostMemoryBytes: 51539607552,
			DiskBytes: 1_000_000_007,
			PricePerSecond: 0.000600000001
		});
	});

	it('takes the memory and disk in GiB and the price by the hour, sent by the second', () => {
		const typed = { ...newOffer('n'), id: 'rtx-5090', model: ' RTX 5090 ', deviceNames: ['NVIDIA GeForce RTX 5090'], memory: '32', hostMemory: '', disk: '80.5', computeVersion: '12.8', pricePerHour: '0.684' };
		expect(parseOffer(typed)).toEqual({
			value: { Id: 'rtx-5090', Model: 'RTX 5090', DeviceNames: ['NVIDIA GeForce RTX 5090'], MemoryBytes: 32 * GIB, ComputeApi: 'cuda', ComputeVersion: '12.8', DiskBytes: Math.round(80.5 * GIB), PricePerSecond: 0.00019 },
			errors: {}
		});
		expect(perSecondOf('3600', null, {})).toBe(1);
		const errors = {};
		expect(perSecondOf('3601', null, errors)).toBeNull();
		expect(errors).toEqual({ pricePerHour: 'At most 3600 an hour.' });
	});

	it('says what is wrong with each field and sends nothing', () => {
		const { value, errors } = parseOffer({ ...newOffer('n'), id: 'RTX 5090', computeApi: 'metal', computeVersion: 'twelve', memory: '0', pricePerHour: 'free' });
		expect(value).toBeNull();
		expect(Object.keys(errors).sort()).toEqual(['computeApi', 'computeVersion', 'deviceNames', 'id', 'memory', 'model', 'pricePerHour']);
		expect(parseFilter({ ...newFilter('f'), id: 'cuda-24gb', memory: '24' }).value).toEqual({ Id: 'cuda-24gb', MemoryBytes: 24 * GIB, ComputeApi: 'cuda' });
	});
});

describe('the menu as edited', () => {
	it('sends only the list that changed, whole, and nothing when nothing did', () => {
		const base = draftsOf(READ);
		expect(checkMenu(base, base).data).toBeNull();
		const named = withDeviceName(base, base.offers[0]!.key, '  NVIDIA A100-SXM4-80GB ');
		const check = checkMenu(named, base);
		expect(check.data?.Offers?.[0]?.DeviceNames).toEqual(['NVIDIA A100 80GB PCIe', 'NVIDIA A100-SXM4-80GB']);
		expect(check.data).not.toHaveProperty('Filters');
		const both = { ...named, filters: [...named.filters, { ...newFilter('f'), id: 'cuda-24gb', memory: '24' }] };
		expect(Object.keys(checkMenu(both, base).data ?? {})).toEqual(['Offers', 'Filters']);
	});

	it('holds back a menu the API would refuse, saying why', () => {
		const base = draftsOf(READ);
		const tooBig = { ...base, filters: base.filters.map((f) => ({ ...f, memory: '96' })) };
		const check = checkMenu(tooBig, base);
		expect(check.data).toBeNull();
		expect(check.problems).toEqual(["filter 'cuda-80gb' accepts no offer"]);
		expect(checkMenu({ offers: [], filters: [] }, base).problems).toEqual(['the menu holds at least one offer']);
		const incomplete = checkMenu({ ...base, offers: [...base.offers, newOffer('n')] }, base);
		expect(incomplete).toMatchObject({ complete: false, data: null });
	});

	it('adds a device name once whatever its case, and removes one', () => {
		const base = draftsOf(READ);
		const key = base.offers[0]!.key;
		expect(withDeviceName(base, key, 'nvidia a100 80gb pcie')).toBe(base);
		expect(withDeviceName(base, key, '   ')).toBe(base);
		expect(withoutDeviceName(base, key, 'NVIDIA A100 80GB PCIe').offers[0]?.deviceNames).toEqual([]);
	});

	it('lists the names no offer names, less those an edit adds, and the one a node page asked to add first', () => {
		const base = draftsOf(READ);
		expect(unsoldRows(READ.unsold, base, '').map((r) => r.name)).toEqual(['NVIDIA RTX PRO 6000 Blackwell Workstation Edition', 'NVIDIA RTX A6000']);
		const named = withDeviceName(base, base.offers[0]!.key, 'NVIDIA RTX A6000');
		expect(unsoldRows(READ.unsold, named, '')).toEqual([{ name: 'NVIDIA RTX PRO 6000 Blackwell Workstation Edition', cards: 1 }]);
		expect(unsoldRows(READ.unsold, base, 'NVIDIA H100 PCIe')[0]).toEqual({ name: 'NVIDIA H100 PCIe', cards: null });
		expect(unsoldRows(READ.unsold, base, 'NVIDIA A100 80GB PCIe')).toHaveLength(2);
		expect(unsoldRows(READ.unsold, base, 'nvidia rtx a6000')).toHaveLength(2);
	});

	it('says who set the lists without naming them, and what a save came to', () => {
		expect(setAtText(null, (s) => s)).toBe("As the platform's menu file holds them: no administrator has set them.");
		expect(setAtText('2026-11-05T10:00:00Z', () => '05 Nov, 10:00')).toBe('Set by an administrator, 05 Nov, 10:00.');
		expect(outcomeOfSave(201, null)).toEqual({ error: '', reread: true, recheckSession: false, dropped: [] });
		expect(outcomeOfSave(201, { dropped: [{ offer: 'rtx-5090', filter: 'cuda-32gb' }] }).dropped).toEqual([{ offer: 'rtx-5090', filter: 'cuda-32gb' }]);
		expect(outcomeOfSave(400, { error: "Offers: the menu would not hold: filter 'x' accepts no offer." })).toEqual({ error: "Offers: the menu would not hold: filter 'x' accepts no offer.", reread: false, recheckSession: false, dropped: [] });
		expect(outcomeOfSave(503, { error: 'Not showing yet.', unconfirmed: true })).toMatchObject({ reread: true });
		expect(outcomeOfSave(401, null)).toMatchObject({ recheckSession: true });
	});

	it('names each offer a save took out of a filter, and nothing when none left one', () => {
		expect(droppedOf([{ offer: 'rtx-5090', filter: 'cuda-32gb' }, { offer: 1, filter: 'x' }, null, 'x'])).toEqual([{ offer: 'rtx-5090', filter: 'cuda-32gb' }]);
		expect(droppedOf(undefined)).toEqual([]);
		expect(droppedText([])).toBe('');
		expect(droppedText([{ offer: 'rtx-5090', filter: 'cuda-32gb' }])).toContain('rtx-5090 from cuda-32gb');
	});

	it('re-reads on the setting of the offers or the filters, and a node on the offers alone', () => {
		const fact = (name: string) => ({ type: 'PlatformSettingSet' as const, name, id: 'e', time: '', seq: 1 });
		expect(isMenuFact(fact('menu.offers') as never)).toBe(true);
		expect(isMenuFact(fact('menu.filters') as never)).toBe(true);
		expect(isMenuFact(fact('registry.quota_bytes') as never)).toBe(false);
		expect(isOffersFact(fact('menu.offers') as never)).toBe(true);
		expect(isOffersFact(fact('menu.filters') as never)).toBe(false);
	});

	it('reads the cards on the market again on the menu lists, a node registered, a node status and a node state (a closed or lost node no longer counts), never on an order', () => {
		const told = (type: string, extra: Record<string, unknown> = {}) => ({ type, id: 'e', time: '', seq: 1, ...extra }) as never;
		expect(isCardsFact(told('PlatformSettingSet', { name: 'menu.offers' }))).toBe(true);
		expect(isCardsFact(told('PlatformSettingSet', { name: 'registry.quota_bytes' }))).toBe(false);
		expect(isCardsFact(told('NodeRegistered'))).toBe(true);
		expect(isCardsFact(told('NodeStatusChanged'))).toBe(true);
		expect(isCardsFact(told('NodeStateChanged'))).toBe(true);
		expect(isCardsFact(told('JobPlaced'))).toBe(false);
	});

	it('names the devices each node reports, so a reading that changes no name changes nothing it is read again on', () => {
		const reading = (node_id: string, names: string[], observed_at = '2026-11-07T10:00:00Z') =>
			({ node_id, driver: null, build: null, devices: names.map((name, i) => ({ id: `gpu-${i}`, name })), download_bytes_per_second: null, download_measured_at: null, link_mbps: null, observed_at }) as never;
		const one = deviceNamesOf({ n2: reading('n2', ['RTX 4090']), n1: reading('n1', ['A100', 'RTX 3090']) });
		expect(deviceNamesOf({ n1: reading('n1', ['rtx 3090 ', 'A100'], '2026-11-07T10:00:01Z'), n2: reading('n2', ['RTX 4090']) })).toBe(one);
		expect(deviceNamesOf({ n1: reading('n1', ['A100']), n2: reading('n2', ['RTX 4090']) })).not.toBe(one);
		expect(deviceNamesOf({ n1: reading('n1', ['A100', 'RTX 3090']) })).not.toBe(one);
	});
});

describe('a read of the menu against the edits on the page', () => {
	const read = draftsOf(READ);
	const named = (d = read, name = 'NVIDIA A100-SXM4-80GB') => withDeviceName(d, d.offers[0]!.key, name);
	const editing = (drafts = named(), error = ''): MenuEdit => ({ drafts, begun: read, edited: true, stale: false, error });

	it('replaces the drafts when nothing is edited', () => {
		const next = reconcile({ drafts: read, begun: read, edited: false, stale: false, error: '' }, named());
		expect(next).toEqual({ drafts: named(), begun: named(), edited: false, stale: false, error: '' });
	});

	it('keeps the edits over a read that differs and says the menu changed under them only when it did', () => {
		expect(reconcile(editing(), read)).toEqual(editing());
		const elsewhere = withDeviceName(read, read.offers[0]!.key, 'NVIDIA A100 80GB SXM');
		expect(reconcile(editing(), elsewhere)).toEqual({ ...editing(), stale: true });
	});

	it('takes a read equal to the edits as the save landed and clears the words of a save it could not confirm', () => {
		const next = reconcile(editing(named(), 'The new menu is not confirmed yet.'), named());
		expect(next).toEqual({ drafts: named(), begun: named(), edited: false, stale: false, error: '' });
	});

	it('keeps the words of a refused save while the edits still differ from the read', () => {
		expect(reconcile(editing(named(), 'Offers: the menu would not hold.'), read).error).toBe('Offers: the menu would not hold.');
	});
});

describe('the scroll to a name asked for', () => {
	const PRO = 'NVIDIA RTX PRO 6000';

	it('scrolls once per name, once the menu is read, never again on a re-read', () => {
		expect(scrollFor(PRO, false, '')).toEqual({ to: '', scrolled: '' });
		expect(scrollFor(PRO, true, '')).toEqual({ to: PRO, scrolled: PRO });
		expect(scrollFor(PRO, true, PRO)).toEqual({ to: '', scrolled: PRO });
		expect(scrollFor('NVIDIA H100', true, PRO)).toEqual({ to: 'NVIDIA H100', scrolled: 'NVIDIA H100' });
	});

	it('scrolls again to a name asked for again after the address dropped it', () => {
		const cleared = scrollFor('', true, PRO);
		expect(cleared).toEqual({ to: '', scrolled: '' });
		expect(scrollFor(PRO, true, cleared.scrolled)).toEqual({ to: PRO, scrolled: PRO });
	});
});
