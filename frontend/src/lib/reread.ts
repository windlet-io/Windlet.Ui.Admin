export class Reread<T> {
	private inFlight = false;
	private again = false;
	private stopped = false;

	constructor(
		private readonly read: () => Promise<T>,
		private readonly apply: (data: T) => void,
		private readonly failed: (err: unknown) => void
	) {}

	stop(): void {
		this.stopped = true;
		this.again = false;
	}

	async request(): Promise<void> {
		if (this.stopped) return;
		if (this.inFlight) {
			this.again = true;
			return;
		}
		this.inFlight = true;
		try {
			do {
				this.again = false;
				try {
					const data = await this.read();
					if (!this.stopped) this.apply(data);
				} catch (err) {
					if (!this.stopped) this.failed(err);
				}
			} while (this.again && !this.stopped);
		} finally {
			this.inFlight = false;
		}
	}
}
