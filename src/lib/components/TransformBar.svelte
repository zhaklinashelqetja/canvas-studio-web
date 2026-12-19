<script>
	// Schwebende Leiste zum Transformieren (Live-Vorschau auf der Zeichenfläche)
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import Icon from './Icon.svelte';
	import Slider from './Slider.svelte';

	const xf = $derived(s.xform);

	// Vorschau neu zeichnen, sobald sich ein Wert ändert
	$effect(() => {
		if (!s.xform) return;
		const x = s.xform;
		x.sx, x.sy, x.rot, x.fx, x.fy, x.dx, x.dy;
		s.requestRender();
	});

	function setX(v) {
		xf.sx = v;
		if (xf.lock) xf.sy = v;
	}
	function setY(v) {
		xf.sy = v;
		if (xf.lock) xf.sx = v;
	}
	function turn(d) {
		let r = xf.rot + d;
		if (r > 180) r -= 360;
		if (r < -180) r += 360;
		xf.rot = r;
	}
	function reset() {
		Object.assign(xf, { sx: 100, sy: 100, rot: 0, fx: false, fy: false, dx: 0, dy: 0 });
	}
	function key(e) {
		if (!s.xform) return;
		if (e.key === 'Escape') {
			e.stopPropagation();
			s.closeTransform();
		} else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
			e.preventDefault();
			s.applyTransform();
		}
	}
</script>

<svelte:window onkeydown={key} />

{#if xf}
	<div class="pop-in absolute bottom-12 left-1/2 z-30 w-[min(44rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-2xl border border-line bg-surface p-4 shadow-2xl" role="group" aria-label="Transformieren">
		<div class="mb-3 flex items-center justify-between">
			<h3 class="flex items-center gap-2 text-sm font-semibold"><Icon name="transform" size={16} />Transformieren {s.hasSelection ? '(Auswahl)' : '(Ebene)'}</h3>
			<div class="flex gap-1">
				<button class="btn" onclick={reset}>Zurücksetzen</button>
				<button class="btn" onclick={() => s.closeTransform()}>Abbrechen</button>
				<button class="btn btn-primary" onclick={() => s.applyTransform()}><Icon name="check" size={14} />Anwenden</button>
			</div>
		</div>
		<div class="grid gap-x-5 gap-y-3 sm:grid-cols-2">
			<Slider label="Breite" value={xf.sx} min={5} max={400} unit="%" oninput={setX} />
			<Slider label="Höhe" value={xf.sy} min={5} max={400} unit="%" oninput={setY} />
			<Slider label="Drehung" bind:value={xf.rot} min={-180} max={180} unit="°" />
			<div class="space-y-2">
				<div class="flex flex-wrap gap-1">
					<button class="btn px-2" onclick={() => turn(-90)} title="90° links"><Icon name="rotate-ccw" size={15} />90°</button>
					<button class="btn px-2" onclick={() => turn(90)} title="90° rechts"><Icon name="rotate-cw" size={15} />90°</button>
					<button class="chip {xf.fx ? 'on' : ''}" onclick={() => (xf.fx = !xf.fx)}>Horizontal</button>
					<button class="chip {xf.fy ? 'on' : ''}" onclick={() => (xf.fy = !xf.fy)}>Vertikal</button>
				</div>
				<label class="flex items-center gap-2 text-xs"><input type="checkbox" bind:checked={xf.lock} class="h-4 w-4 accent-[var(--accent)]" />Seitenverhältnis koppeln</label>
			</div>
			<Slider label="Versatz X" bind:value={xf.dx} min={-s.width} max={s.width} unit=" px" />
			<Slider label="Versatz Y" bind:value={xf.dy} min={-s.height} max={s.height} unit=" px" />
		</div>
		<p class="mt-2 text-[11px] text-muted">Dreh- und Skalierpunkt ist die Mitte des Inhalts · Enter = anwenden · Esc = abbrechen</p>
	</div>
{/if}
