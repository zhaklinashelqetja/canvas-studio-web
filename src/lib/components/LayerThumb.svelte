<script>
	// Kleines Vorschaubild einer Ebene; zeichnet sich neu, sobald sich Pixel ändern
	import { studio as s } from '$lib/engine/studio.svelte.js';
	let { layer } = $props();
	let c = $state();
	const TW = 56;
	const TH = 40;

	$effect(() => {
		s.rev; // Abhängigkeit: bei jeder Pixeländerung neu zeichnen
		s.width;
		if (!c) return;
		const g = c.getContext('2d');
		g.clearRect(0, 0, TW, TH);
		const k = Math.min(TW / layer.canvas.width, TH / layer.canvas.height);
		const w = layer.canvas.width * k;
		const h = layer.canvas.height * k;
		g.imageSmoothingQuality = 'high';
		g.drawImage(layer.canvas, (TW - w) / 2, (TH - h) / 2, w, h);
	});
</script>

<div class="checker h-10 w-14 shrink-0 overflow-hidden rounded-md border border-line">
	<canvas bind:this={c} width={TW} height={TH} class="h-full w-full"></canvas>
</div>
