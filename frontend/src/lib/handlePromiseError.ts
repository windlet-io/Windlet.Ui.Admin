import { toast } from 'svelte-5-french-toast';

function messageOf(err: unknown): string {
	if (err instanceof AggregateError) return err.errors.map(messageOf).join('; ');
	const e = err as { cause?: unknown; message?: string } | null;
	if (e?.cause instanceof AggregateError) return messageOf(e.cause);
	if (e?.message) return e.message;
	return typeof err === 'string' ? err : JSON.stringify(err);
}

export function handlePromiseError(error: unknown, context = ''): void {
	let details = messageOf(error);
	if (/<html|<!doctype/i.test(details)) details = 'Unexpected server error.';
	console.error(`${context} ${details}`, error);
	toast.error(`${context} ${details}`.trim());
}
