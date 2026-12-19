<script>
	// Ebeneneffekte: Schlagschatten, Leuchten, Kontur
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import Slider from './Slider.svelte';
	import Icon from './Icon.svelte';

	let type = $state('shadow');
	let color = $state('#000000');
	let size = $state(12);
	let distance = $state(10);
	let angle = $state(45);
	let opacity = $state(0.6);

	const TYPES = [
		['shadow', 'Schatten'],
		['glow', 'Leuchten'],
		['outline', 'Kontur']
	];

	function pick(v) {
		type = v;
		// sinnvolle Startwerte je Effekt
		if (v === 'glow') [color, size, opacity] = ['#7c6cff', 14, 0.9];
		else if (v === 'outline') [color, size, opacity] = ['#ffffff', 6, 1];
		else [color, size, opacity] = ['#000000', 12, 0.6];
	}
</script>

<section class="space-y-3">
	<h3 class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><Icon name="shadow" size={14} />Ebeneneffekte</h3>
	<p class="text-[11px] text-muted">Wirkt auf die Form der aktiven Ebene (transparente Bereiche bleiben frei) – ideal für Text und Formen.</p>
	<div class="flex gap-1">
		{#each TYPES as [v, l]}
			<button class="chip flex-1 justify-center {type === v ? 'on' : ''}" onclick={() => pick(v)}>{l}</button>
		{/each}
	</div>
	<label class="flex items-center justify-between text-xs"><span class="text-muted">Farbe</span><input type="color" bind:value={color} aria-label="Effektfarbe" class="h-7 w-14 cursor-pointer rounded-md border border-line bg-transparent" /></label>
	<Slider label={type === 'outline' ? 'Breite' : 'Weichheit'} bind:value={size} min={1} max={type === 'outline' ? 40 : 60} unit=" px" />
	{#if type === 'shadow'}
		<Slider label="Abstand" bind:value={distance} min={0} max={80} unit=" px" />
		<Slider label="Richtung" bind:value={angle} min={0} max={360} unit="°" />
	{/if}
	<Slider label="Deckkraft" bind:value={opacity} min={0.05} max={1} step={0.05} factor={100} unit="%" />
	<button class="btn btn-primary w-full" onclick={() => s.applyLayerFx({ type, color, size, distance, angle, opacity })}><Icon name="check" size={14} />Effekt anwenden</button>
</section>
