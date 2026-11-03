export const PAGE_SIZES = [10, 25, 50, 100] as const;

export const DEFAULT_PAGE_SIZE = PAGE_SIZES[0];

export function pageSizeOf(text: string | null): number {
	return PAGE_SIZES.find((size) => String(size) === text) ?? DEFAULT_PAGE_SIZE;
}

export function pagerShown(total: number): boolean {
	return total > PAGE_SIZES[0];
}

export interface Paged<T> {
	items: T[];
	page: number;
	pages: number;
	previous: number | null;
	next: number | null;
	first: number;
	last: number;
	total: number;
}

export function paged<T>(all: T[], page: number, size: number): Paged<T> {
	const pages = Math.max(1, Math.ceil(all.length / size));
	const at = Math.min(Math.max(1, page), pages);
	const items = all.slice((at - 1) * size, at * size);
	return {
		items,
		page: at,
		pages,
		previous: at > 1 ? at - 1 : null,
		next: at < pages ? at + 1 : null,
		first: items.length ? (at - 1) * size + 1 : 0,
		last: (at - 1) * size + items.length,
		total: all.length
	};
}
