export class RecentIds {
	private readonly seen = new Set<string>();

	constructor(private readonly limit: number) {}

	get size(): number {
		return this.seen.size;
	}

	has(id: string): boolean {
		return this.seen.has(id);
	}

	add(id: string): void {
		this.seen.add(id);
		if (this.seen.size > this.limit) {
			const oldest = this.seen.values().next().value as string;
			this.seen.delete(oldest);
		}
	}
}
