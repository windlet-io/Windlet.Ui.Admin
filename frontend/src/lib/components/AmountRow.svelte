<script lang="ts">
	import type { PriceAmount } from '#lib/apiTypes.js';
	import { formatTime } from '#lib/format.js';
	import { inputOf, isMultiplier, NO_OVERRIDE, parseAmount, pendingOf, provenance, showAmount } from '#lib/pricesView.js';

	interface Props {
		amount: PriceAmount;
		label: string;
		currency: string;
		saving: boolean;
		busy: boolean;
		error: string;
		onask: (amount: PriceAmount, value: number | typeof NO_OVERRIDE) => void;
		onedit: (name: string) => void;
	}

	let { amount, label, currency, saving, busy, error, onask, onedit }: Props = $props();

	let draft = $state<string | null>(null);
	const parsed = $derived(draft === null ? null : parseAmount(amount, draft, currency));
	const pending = $derived(pendingOf(amount, parsed));
	const fieldId = $props.id();

	$effect(() => {
		void amount.value;
		draft = null;
	});
</script>

<form
	class="row"
	onsubmit={(e) => {
		e.preventDefault();
		if (pending !== null && !busy) onask(amount, pending);
	}}
>
	<label class="field" for={fieldId}>
		<span class="field-label">{label}</span>
		<span class="input-wrap">
			<input
				id={fieldId}
				type="text"
				inputmode="decimal"
				autocomplete="off"
				value={draft ?? inputOf(amount)}
				aria-invalid={parsed?.error ? 'true' : undefined}
				disabled={saving}
				oninput={(e) => {
					draft = e.currentTarget.value;
					onedit(amount.name);
				}}
			/>
			{#if !isMultiplier(amount)}<span class="unit">{currency}/h</span>{/if}
		</span>
	</label>
	<div class="actions">
		<button class="btn-primary" type="submit" disabled={pending === null || busy}>{saving ? 'Saving…' : 'Set'}</button>
		{#if amount.override !== null}
			<button class="btn-secondary" type="button" disabled={busy} onclick={() => onask(amount, NO_OVERRIDE)}>Use global</button>
		{/if}
	</div>
	<p class="meta">
		{amount.global !== null ? `Global ${showAmount(amount, amount.global, currency)}. ` : ''}{provenance(amount, formatTime)}
	</p>
	{#if parsed?.error}<p class="error" role="alert">{parsed.error}</p>{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</form>

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 8px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		flex: 1 1 100%;
	}

	.field-label {
		font-size: 0.72rem;
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.input-wrap {
		display: flex;
		align-items: center;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
		background: var(--color-surface-tint);
	}

	.input-wrap:focus-within {
		border-color: var(--color-accent);
	}

	input {
		flex: 1;
		min-width: 0;
		padding: 10px 12px;
		border: 0;
		background: transparent;
		color: var(--color-text-hi);
		font: inherit;
		outline: none;
	}

	.unit {
		padding: 0 12px;
		color: var(--color-text-med);
		font-size: 0.9rem;
		white-space: nowrap;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		flex: 1 1 100%;
	}

	.actions button {
		flex: 1 1 120px;
	}

	.meta {
		flex: 1 1 100%;
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.error {
		flex: 1 1 100%;
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	@media (min-width: 641px) {
		.field {
			flex: 0 1 260px;
		}

		.actions,
		.actions button {
			flex: 0 0 auto;
		}
	}
</style>
