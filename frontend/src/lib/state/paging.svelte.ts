import { DEFAULT_PAGE_SIZE, PAGE_SIZES, paged, type Paged } from '#lib/paging.js';
import { readPageSize, writePageSize } from './remembered';

export class Paging {
	page = $state(1);
	size = $state<number>(DEFAULT_PAGE_SIZE);
	readonly list: string;

	constructor(list: string) {
		this.list = list;
	}

	restore(): void {
		this.size = readPageSize(this.list);
	}

	choose(size: number): void {
		if (!PAGE_SIZES.some((offered) => offered === size)) return;
		this.size = size;
		this.page = 1;
		writePageSize(this.list, size);
	}

	of<T>(all: T[]): Paged<T> {
		return paged(all, this.page, this.size);
	}
}
