import { describe, expect, it } from 'vitest';
import { Reread } from './reread';

function deferred<T>() {
	let resolve!: (v: T) => void;
	let reject!: (e: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

describe('Reread', () => {
	it('reads once at a time and reads again after one that arrived in flight, applying answers in order', async () => {
		const reads: ReturnType<typeof deferred<string>>[] = [];
		const applied: string[] = [];
		const r = new Reread<string>(
			() => {
				const d = deferred<string>();
				reads.push(d);
				return d.promise;
			},
			(v) => applied.push(v),
			() => {}
		);
		const first = r.request();
		void r.request();
		void r.request();
		expect(reads).toHaveLength(1);
		reads[0]!.resolve('running');
		await Promise.resolve();
		await Promise.resolve();
		expect(applied).toEqual(['running']);
		expect(reads).toHaveLength(2);
		reads[1]!.resolve('ended');
		await first;
		expect(applied).toEqual(['running', 'ended']);
		expect(reads).toHaveLength(2);
	});

	it('reports a failed read and keeps serving', async () => {
		const failures: unknown[] = [];
		let n = 0;
		const r = new Reread<number>(
			async () => {
				n += 1;
				if (n === 1) throw new Error('down');
				return n;
			},
			() => {},
			(e) => failures.push(e)
		);
		await r.request();
		expect(failures).toHaveLength(1);
		await r.request();
		expect(n).toBe(2);
	});
});

describe('Reread, stopped', () => {
	it('applies nothing after stop, not even an answer already in flight, and reads no more', async () => {
		const d = deferred<string>();
		const applied: string[] = [];
		let reads = 0;
		const r = new Reread<string>(
			() => {
				reads += 1;
				return d.promise;
			},
			(v) => applied.push(v),
			() => {}
		);
		const first = r.request();
		void r.request();
		r.stop();
		d.resolve('late');
		await first;
		await r.request();
		expect(applied).toEqual([]);
		expect(reads).toBe(1);
	});

	it('reports no failure after stop', async () => {
		const d = deferred<string>();
		const failures: unknown[] = [];
		const r = new Reread<string>(
			() => d.promise,
			() => {},
			(e) => failures.push(e)
		);
		const first = r.request();
		r.stop();
		d.reject(new Error('down'));
		await first;
		expect(failures).toEqual([]);
	});
});
