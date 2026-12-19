<script>
	// Tonwertkorrektur mit Histogramm und Live-Vorschau
	import { onDestroy } from 'svelte';
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import Slider from './Slider.svelte';
	import Icon from './Icon.svelte';

	let canvas = $state();
	let hist = $state(null);

	// Histogramm neu berechnen, wenn sich Pixel oder die aktive Ebene ändern
	$effect(() => {
		s.rev;
		s.activeId;
		hist = s.layerHistogram();
	});

	// Histogramm zeichnen (logarithmisch, damit auch kleine Werte sichtbar sind)
	$effect(() => {
		if (!canvas || !hist) return;
		const g = canvas.getContext('2d');
		const W = canvas.width;
		const H = canvas.height;
		g.clearRect(0, 0, W, H);
		const chans = [
			[hist.r, 'rgb(255,70,90)'],
			[hist.g, 'rgb(70,220,110)'],
			[hist.b, 'rgb(70,130,255)']
		];
		let max = 1;
		for (const [a] of chans) for (let i = 0; i < 256; i++) max = Math.max(max, a[i]);
		const scale = Math.log1p(max);
		g.globalCompositeOperation = 'lighter';
		for (const [a, color] of chans) {
			g.fillStyle = color;
			g.globalAlpha = 0.55;
			for (let i = 0; i < 256; i++) {
				const h = (Math.log1p(a[i]) / scale) * (H - 4);
				g.fillRect(i * (W / 256), H - h, Math.ceil(W / 256), h);
			}
		}
		g.globalCompositeOperation = 'source-over';
		g.globalAlpha = 1;
		// Regler-Markierungen
		g.fillStyle = 'rgba(0,0,0,0.45)';
		g.fillRect(0, 0, (s.levels.black / 255) * W, H);
		g.fillRect((s.levels.white / 255) * W, 0, W, H);
		g.fillStyle = '#7c6cff';
		g.fillRect((s.levels.black / 255) * W - 1, 0, 2, H);
		g.fillRect((s.levels.white / 255) * W - 1, 0, 2, H);
	});

	onDestroy(() => s.resetLevels());

	const changed = $derived(s.levels.black !== 0 || s.levels.white !== 255 || Math.abs(s.levels.gamma - 1) > 0.001);
</script>

<section class="space-y-3">
	<h3 class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><Icon name="histogram" size={14} />Tonwertkorrektur</h3>
	<canvas bind:this={canvas} width="256" height="84" class="h-20 w-full rounded-lg border border-line bg-stage"></canvas>
	<Slider label="Schwarzpunkt" value={s.levels.black} min={0} max={254} oninput={(v) => s.setLevel('black', Math.min(v, s.levels.white - 1))} />
	<Slider label="Mitteltöne (Gamma)" value={s.levels.gamma} min={0.1} max={3} step={0.01} oninput={(v) => s.setLevel('gamma', v)} />
	<Slider label="Weißpunkt" value={s.levels.white} min={1} max={255} oninput={(v) => s.setLevel('white', Math.max(v, s.levels.black + 1))} />
	<div class="grid grid-cols-3 gap-1">
		<button class="btn px-1" onclick={() => s.autoLevelsRun()} title="Automatisch: schneidet ungenutzte Helligkeitsbereiche ab">Auto</button>
		<button class="btn btn-primary px-1" disabled={!changed} onclick={() => s.applyLevels()}>Anwenden</button>
		<button class="btn px-1" disabled={!changed} onclick={() => s.resetLevels()}>Zurück</button>
	</div>
</section>
