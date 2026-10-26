<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		show: boolean;
		title?: string;
		message?: string;
		confirmLabel?: string;
		cancelLabel?: string;
		variant?: 'danger' | 'default';
		onconfirm: () => void;
		oncancel: () => void;
		children?: Snippet;
	}

	let {
		show,
		title = '',
		message = 'Are you sure?',
		confirmLabel = 'Confirm',
		cancelLabel = 'Cancel',
		variant = 'default',
		onconfirm,
		oncancel,
		children
	}: Props = $props();
</script>

{#if show}
	<div
		class="backdrop"
		role="presentation"
		onclick={(e) => {
			if (e.target === e.currentTarget) oncancel();
		}}
	>
		<div
			class="modal"
			role="dialog"
			aria-modal="true"
			aria-label={title || message}
			tabindex="-1"
			onkeydown={(e) => {
				if (e.key === 'Escape') oncancel();
			}}
		>
			{#if title}<h3 class="title">{title}</h3>{/if}
			<div class="message">
				{#if children}{@render children()}{:else}{message}{/if}
			</div>
			<div class="actions">
				<button type="button" class="btn-secondary" onclick={oncancel}>{cancelLabel}</button>
				<button type="button" class={variant === 'danger' ? 'btn-primary danger' : 'btn-primary'} onclick={onconfirm}>{confirmLabel}</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: var(--color-backdrop);
		display: flex;
		align-items: flex-end;
		justify-content: center;
		z-index: 1000;
	}

	.modal {
		background: var(--color-modal-bg);
		border: 1px solid var(--color-modal-border);
		border-radius: 12px 12px 0 0;
		padding: 20px;
		width: 100%;
		box-sizing: border-box;
	}

	.title {
		margin: 0 0 8px;
		font-size: 1rem;
		color: var(--color-text-hi);
	}

	.message {
		margin: 0 0 20px;
		font-size: 0.9rem;
		line-height: 1.55;
		color: var(--color-text-med);
	}

	.actions {
		display: flex;
		gap: 10px;
	}

	.actions > :global(button) {
		flex: 1;
	}

	:global(.btn-primary.danger) {
		background: var(--color-danger);
		border-color: var(--color-danger);
		color: #ffffff;
	}

	@media (min-width: 481px) {
		.backdrop {
			align-items: center;
		}

		.modal {
			border-radius: 12px;
			max-width: 420px;
			padding: 24px;
		}
	}
</style>
