<script>
	// Aktionen für die aktuelle Auswahl (auch im Menü "Auswahl" verfügbar)
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import Icon from './Icon.svelte';
	import Slider from './Slider.svelte';

	let feather = $state(8);
	let grow = $state(4);
	const has = $derived(s.hasSelection);
</script>

<div class="space-y-3">
	<div class="flex items-center justify-between text-[11px]">
		<span class="text-muted">Auswahl</span>
		<span class="font-mono">{has ? `${s.selBounds.w} × ${s.selBounds.h} px` : 'keine'}</span>
	</div>

	<div class="grid grid-cols-3 gap-1">
		<button class="btn px-1" onclick={() => s.selectAll()} title="Alles auswählen (Strg+A)">Alles</button>
		<button class="btn px-1" disabled={!has} onclick={() => s.deselect()} title="Auswahl aufheben (Strg+D)">Aufheben</button>
		<button class="btn px-1" onclick={() => s.invertSelection()} title="Auswahl umkehren (Strg+I)">Umkehren</button>
		<button class="btn px-1" onclick={() => s.copySelection()} title="Kopieren (Strg+C)">Kopieren</button>
		<button class="btn px-1" disabled={!has} onclick={() => s.cutSelection()} title="Ausschneiden (Strg+X)">Ausschneiden</button>
		<button class="btn px-1" disabled={!s.clip} onclick={() => s.pasteClip()} title="Einfügen (Strg+V)">Einfügen</button>
		<button class="btn px-1" disabled={!has} onclick={() => s.deleteSelection()} title="Löschen (Entf)">Löschen</button>
		<button class="btn px-1" disabled={!has} onclick={() => s.fillSelection()} title="Mit Farbe 1 füllen (Alt+Rücktaste)">Füllen</button>
		<button class="btn px-1" disabled={!has} onclick={() => s.strokeSelection(3)} title="Umranden">Kontur</button>
	</div>
	<button class="btn w-full" disabled={!has} onclick={() => s.cropToSelection()}><Icon name="crop" size={15} />Auf Auswahl zuschneiden</button>

	<div class="space-y-2 rounded-xl border border-line bg-surface-2/60 p-2.5">
		<Slider label="Weiche Kante" bind:value={feather} min={1} max={60} unit=" px" />
		<button class="btn w-full" disabled={!has} onclick={() => s.featherSelection(feather)}>Weiche Kante anwenden</button>
	</div>
	<div class="space-y-2 rounded-xl border border-line bg-surface-2/60 p-2.5">
		<Slider label="Erweitern / Verkleinern" bind:value={grow} min={1} max={60} unit=" px" />
		<div class="grid grid-cols-2 gap-1">
			<button class="btn" disabled={!has} onclick={() => s.growSelection(grow)}>Erweitern</button>
			<button class="btn" disabled={!has} onclick={() => s.growSelection(-grow)}>Verkleinern</button>
		</div>
	</div>
</div>
