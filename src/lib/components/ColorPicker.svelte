<script>
	// Eigener Farbwähler: Sättigung/Helligkeit-Fläche, Farbton-Regler, Hex-Eingabe, Paletten
	import { untrack } from 'svelte';
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import { hexToHsv, hsvToHex, isValidHex, normalizeHex } from '$lib/color.js';

	const PALETTE = [
		'#000000', '#3a3f55', '#7d8399', '#c4c8d6', '#ffffff', '#ff5d7a', '#ff8a3d', '#ffc83d', '#7bd957', '#35d0ba',
		'#3db8ff', '#4f6bff', '#7c6cff', '#b45cff', '#ff5cc8', '#8a5a3c', '#f2d3b3', '#1d3b2f', '#0f2a5c', '#5c1f2e'
	];

	let target = $state('fg'); // fg = Farbe 1, bg = Farbe 2
	const current = $derived(target === 'fg' ? s.color : s.color2);
	let hsv = $state(hexToHsv(s.color));
	let hex = $state(s.color);
	let area = $state();

	// Von außen geänderte Farbe (Pipette, Palette) in den Wähler übernehmen
	$effect(() => {
		const c = current;
		untrack(() => {
			if (hsvToHex(hsv.h, hsv.s, hsv.v) !== c) {
				const n = hexToHsv(c);
				// bei Grau/Schwarz bleibt der Farbton erhalten, sonst springt der Regler
				hsv = { h: n.s === 0 || n.v === 0 ? hsv.h : n.h, s: n.s, v: n.v };
			}
			hex = c;
		});
	});

	function commit() {
		const c = hsvToHex(hsv.h, hsv.s, hsv.v);
		hex = c;
		s.setColor(c, target === 'bg');
	}

	function pickArea(e) {
		const r = area.getBoundingClientRect();
		hsv.s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
		hsv.v = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
		commit();
	}
	function areaDown(e) {
		area.setPointerCapture(e.pointerId);
		pickArea(e);
	}
	function areaMove(e) {
		if (e.buttons) pickArea(e);
	}
	function onHex(e) {
		const v = e.currentTarget.value;
		if (isValidHex(v)) {
			s.setColor(normalizeHex(v), target === 'bg');
		}
	}
</script>

<div class="space-y-3">
	<div class="flex items-center gap-2">
		<button class="chip {target === 'fg' ? 'on' : ''}" onclick={() => (target = 'fg')}>
			<span class="mr-1.5 inline-block h-3 w-3 rounded-sm border border-line" style="background:{s.color}"></span>Farbe 1
		</button>
		<button class="chip {target === 'bg' ? 'on' : ''}" onclick={() => (target = 'bg')}>
			<span class="mr-1.5 inline-block h-3 w-3 rounded-sm border border-line" style="background:{s.color2}"></span>Farbe 2
		</button>
		<button class="icon-btn ml-auto" onclick={() => s.swapColors()} title="Farben tauschen (X)" aria-label="Farben tauschen">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>
		</button>
	</div>

	<!-- Sättigung (x) / Helligkeit (y) -->
	<div
		bind:this={area}
		class="relative h-36 w-full cursor-crosshair touch-none rounded-lg border border-line"
		style="background:linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl({hsv.h},100%,50%))"
		role="slider"
		tabindex="0"
		aria-label="Sättigung und Helligkeit"
		aria-valuenow={Math.round(hsv.s * 100)}
		onpointerdown={areaDown}
		onpointermove={areaMove}
	>
		<span
			class="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.5)]"
			style="left:{hsv.s * 100}%;top:{(1 - hsv.v) * 100}%;background:{hsvToHex(hsv.h, hsv.s, hsv.v)}"
		></span>
	</div>

	<input
		type="range"
		min="0"
		max="360"
		step="1"
		bind:value={hsv.h}
		oninput={commit}
		class="slider hue w-full"
		aria-label="Farbton"
		style="--pct:0%"
	/>

	<div class="flex items-center gap-2">
		<span class="h-8 w-8 shrink-0 rounded-lg border border-line" style="background:{current}"></span>
		<input class="input font-mono uppercase" value={hex} maxlength="7" spellcheck="false" aria-label="Hex-Farbwert" onchange={onHex} oninput={onHex} />
		{#if 'EyeDropper' in window}
			<button
				class="btn"
				title="Farbe vom Bildschirm aufnehmen"
				onclick={async () => {
					try {
						const r = await new window.EyeDropper().open();
						s.setColor(r.sRGBHex, target === 'bg');
					} catch {
						/* abgebrochen */
					}
				}}>Pipette</button
			>
		{/if}
	</div>

	<div>
		<div class="mb-1 text-[11px] text-muted">Palette</div>
		<div class="grid grid-cols-10 gap-1">
			{#each PALETTE as c}
				<button
					class="aspect-square rounded-md border border-line transition-transform hover:scale-110"
					style="background:{c}"
					title={c}
					aria-label="Farbe {c}"
					onclick={() => s.setColor(c, target === 'bg')}
				></button>
			{/each}
		</div>
	</div>

	{#if s.recent.length}
		<div>
			<div class="mb-1 text-[11px] text-muted">Zuletzt verwendet</div>
			<div class="grid grid-cols-8 gap-1">
				{#each s.recent as c}
					<button
						class="aspect-square rounded-md border border-line transition-transform hover:scale-110"
						style="background:{c}"
						title={c}
						aria-label="Farbe {c}"
						onclick={() => s.setColor(c, target === 'bg')}
					></button>
				{/each}
			</div>
		</div>
	{/if}
</div>
