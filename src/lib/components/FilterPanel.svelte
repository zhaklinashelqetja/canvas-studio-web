<script>
	// Filter (Live-Vorschau über ctx.filter) und Pixel-Effekte (getImageData)
	import { onDestroy } from 'svelte';
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import { EFFECTS, FILTER_DEFS, FILTER_PRESETS, supportsCtxFilter } from '$lib/engine/filters.js';
	import Slider from './Slider.svelte';
	import Icon from './Icon.svelte';
	import LevelsPanel from './LevelsPanel.svelte';
	import FxPanel from './FxPanel.svelte';

	const supported = supportsCtxFilter();
	let amounts = $state(Object.fromEntries(EFFECTS.map((e) => [e.id, e.def])));

	// Beim Verlassen des Tabs die ungespeicherte Vorschau verwerfen
	onDestroy(() => s.resetFilter());
</script>

<div class="space-y-5">
	<LevelsPanel />

	<section class="space-y-3 border-t border-line pt-5">
		<h3 class="text-xs font-semibold uppercase tracking-wide text-muted">Filter · aktive Ebene</h3>
		{#if !supported}
			<p class="rounded-lg border border-line bg-surface-2 p-2 text-[11px] text-muted">Dein Browser unterstützt Live-Filter (ctx.filter) nicht. Die Pixel-Effekte unten funktionieren trotzdem.</p>
		{:else}
			<div class="flex flex-wrap gap-1">
				{#each FILTER_PRESETS as p}
					<button class="chip" onclick={() => s.setFilterParams(p.params)}>{p.label}</button>
				{/each}
			</div>
			{#each FILTER_DEFS as d}
				<Slider label={d.label} value={s.filterParams[d.id]} min={d.min} max={d.max} step={d.step} unit={d.unit} oninput={(v) => s.setFilterParam(d.id, v)} />
			{/each}
			<div class="flex gap-2">
				<button class="btn btn-primary flex-1" disabled={!s.filterActive} onclick={() => s.applyFilter()}><Icon name="check" size={14} />Anwenden</button>
				<button class="btn" disabled={!s.filterActive} onclick={() => s.resetFilter()}>Zurücksetzen</button>
			</div>
		{/if}
	</section>

	<section class="space-y-2 border-t border-line pt-4">
		<h3 class="text-xs font-semibold uppercase tracking-wide text-muted">Pixel-Effekte</h3>
		<p class="text-[11px] text-muted">Diese Effekte rechnen direkt mit den Pixeldaten der Ebene.</p>
		{#each EFFECTS as e (e.id)}
			<div class="rounded-xl border border-line bg-surface-2/60 p-2.5">
				<div class="mb-1 flex items-center justify-between">
					<span class="text-xs font-medium">{e.label}</span>
					<button class="btn h-7" onclick={() => s.applyEffect(e, amounts[e.id])}>Anwenden</button>
				</div>
				<Slider label={e.hint} bind:value={amounts[e.id]} min={e.min} max={e.max} step={e.step} />
			</div>
		{/each}
	</section>

	<div class="border-t border-line pt-5"><FxPanel /></div>
</div>
