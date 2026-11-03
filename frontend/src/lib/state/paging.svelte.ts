import { DEFAULT_PAGE_SIZE, PAGE_SIZES, paged, type Paged } from '#lib/paging.js';
import { readPageSize, writePageSize } from './remembered';

export interface ReadOn {
	has: boolean;
	reading: boolean;
	read: () => Promise<boolean>;
}

export class Paging {
	page = $state(1);
	size = $state<number>(DEFAULT_PAGE_SIZE);
	readonly list: string;
	#restored = false;
	#key: string | null = null;

	constructor(list: string) {
		this.list = list;
		this.restore();
	}

	restore(): void {
		if (this.#restored) return;
		this.#restored = true;
		this.size = readPageSize(this.list);
	}

	choose(size: number): void {
		if (!PAGE_SIZES.some((offered) => offered === size)) return;
		this.#restored = true;
		this.size = size;
		this.page = 1;
		writePageSize(this.list, size);
	}

	of<T>(all: T[]): Paged<T> {
		return paged(all, this.page, this.size);
	}

	async next(shown: Paged<unknown>, more?: ReadOn): Promise<number | null> {
		if (shown.next !== null) {
			this.page = shown.next;
			return this.page;
		}
		if (!more?.has || more.reading) return null;
		const from = shown.page;
		const size = this.size;
		if (!(await more.read())) return null;
		if (this.page !== from || this.size !== size) return null;
		this.page = from + 1;
		return this.page;
	}

	resetOn(key: string): void {
		if (key === this.#key) return;
		this.#key = key;
		this.page = 1;
	}
}
