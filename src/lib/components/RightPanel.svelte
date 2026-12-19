<script>
	import { ui } from '$lib/ui.svelte.js';
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import Icon from './Icon.svelte';
	import ColorPicker from './ColorPicker.svelte';
	import ToolOptions from './ToolOptions.svelte';
	import LayersPanel from './LayersPanel.svelte';
	import FilterPanel from './FilterPanel.svelte';
	import HistoryPanel from './HistoryPanel.svelte';
	import CodePanel from './CodePanel.svelte';

	const TABS = [
		['paint', 'Malen', 'brush'],
		['layers', 'Ebenen', 'layers'],
		['filter', 'Filter', 'sparkles'],
		['history', 'Verlauf', 'undo'],
		['code', 'Code', 'book']
	];
</script>

<aside class="flex h-full w-full flex-col border-l border-line bg-surface" aria-label="Einstellungen">
	<div class="grid grid-cols-5 gap-0.5 border-b border-line p-1.5" role="tablist">
		{#each TABS as [id, label, icon]}
			<button
				role="tab"
				aria-selected={ui.tab === id}
				class="flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-medium transition-colors {ui.tab === id ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-surface-2 hover:text-text'}"
				onclick={() => (ui.tab = id)}
			>
				<Icon name={icon} size={16} />{label}
			</button>
		{/each}
	</div>
	<div class="min-h-0 flex-1 overflow-y-auto p-4">
		{#if ui.tab === 'paint'}
			<div class="space-y-5">
				<ColorPicker />
				<div class="border-t border-line pt-4"><ToolOptions /></div>
			</div>
		{:else if ui.tab === 'layers'}
			<LayersPanel />
		{:else if ui.tab === 'filter'}
			<FilterPanel />
		{:else if ui.tab === 'history'}
			<HistoryPanel />
		{:else}
			<CodePanel />
		{/if}
	</div>
</aside>
