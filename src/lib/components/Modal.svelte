<script>
	// Einfacher Dialog: schließt mit Esc oder Klick auf den Hintergrund
	import Icon from './Icon.svelte';
	let { title, onclose, width = 'max-w-md', children, footer } = $props();

	function key(e) {
		if (e.key === 'Escape') {
			e.stopPropagation();
			onclose?.();
		}
	}
</script>

<svelte:window onkeydown={key} />

<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" role="presentation" onpointerdown={(e) => e.target === e.currentTarget && onclose?.()}>
	<div class="pop-in flex max-h-[90vh] w-full {width} flex-col rounded-2xl border border-line bg-surface shadow-2xl" role="dialog" aria-modal="true" aria-label={title}>
		<div class="flex items-center justify-between border-b border-line px-5 py-3">
			<h2 class="text-sm font-semibold">{title}</h2>
			<button class="icon-btn" onclick={onclose} aria-label="Schließen"><Icon name="x" /></button>
		</div>
		<div class="overflow-y-auto px-5 py-4">{@render children?.()}</div>
		{#if footer}
			<div class="flex justify-end gap-2 border-t border-line px-5 py-3">{@render footer()}</div>
		{/if}
	</div>
</div>
