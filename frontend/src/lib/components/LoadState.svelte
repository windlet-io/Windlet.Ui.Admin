<script lang="ts">
	import SignInRequired from './SignInRequired.svelte';

	interface Props {
		loading: boolean;
		anonymous: boolean;
		error: string;
		signInBody?: string;
		onretry?: () => void;
	}

	let { loading, anonymous, error, signInBody = '', onretry }: Props = $props();
</script>

{#if anonymous}
	<SignInRequired body={signInBody} />
{:else if loading}
	<div class="state"><span class="spinner-inline"></span><span>Loading…</span></div>
{:else if error}
	<div class="state error" role="alert">
		<span>{error}</span>
		{#if onretry}<button type="button" class="btn-secondary" onclick={onretry}>Try again</button>{/if}
	</div>
{/if}

<style>
	.state {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 48px 12px;
		color: var(--color-text-muted);
		text-align: center;
	}

	.state.error {
		color: var(--color-danger);
	}
</style>
