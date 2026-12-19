<script>
	// Alle Dialoge: Neu, Export, Größe ändern, Tastenkürzel
	import { studio as s, MAX_SIDE, MIN_SIDE } from '$lib/engine/studio.svelte.js';
	import { ui } from '$lib/ui.svelte.js';
	import Modal from './Modal.svelte';
	import Slider from './Slider.svelte';

	const close = () => (ui.dialog = null);

	/* ---------- Neu ---------- */
	const PRESETS = [
		['Full HD', 1920, 1080],
		['Quadrat', 1080, 1080],
		['Hochformat', 1080, 1350],
		['Banner', 1500, 500],
		['Klein', 800, 600],
		['A4 (150 dpi)', 1240, 1754]
	];
	let nw = $state(1280);
	let nh = $state(800);
	let nbg = $state('white');
	let ncolor = $state('#ffffff');
	let nname = $state('Unbenannt');

	function create() {
		s.newDocument({ width: nw, height: nh, background: nbg === 'transparent' ? 'transparent' : nbg === 'white' ? '#ffffff' : nbg === 'black' ? '#000000' : ncolor, name: nname.trim() || 'Unbenannt' });
		s.clearAutosave();
		close();
	}

	/* ---------- Export ---------- */
	let format = $state('png');
	let scale = $state(1);
	let quality = $state(0.92);
	let transparent = $state(true);
	let exBg = $state('#ffffff');
	const outW = $derived(Math.round(s.width * scale));
	const outH = $derived(Math.round(s.height * scale));

	async function doExport() {
		await s.exportImage({ format, scale, quality, bg: format === 'png' || format === 'webp' ? (transparent ? null : exBg) : exBg });
		close();
	}

	/* ---------- Größe ---------- */
	let rw = $state(s.width);
	let rh = $state(s.height);
	let rmode = $state('canvas');
	let rlock = $state(true);
	let anchor = $state([0.5, 0.5]);
	const ratio = s.width / s.height;
	const setW = (v) => {
		rw = v;
		if (rlock) rh = Math.round(v / ratio);
	};
	const setH = (v) => {
		rh = v;
		if (rlock) rw = Math.round(v * ratio);
	};

	function resize() {
		s.resizeDocument({ width: rw, height: rh, mode: rmode, anchor });
		close();
	}

	/* ---------- Zeitraffer ---------- */
	let tlSeconds = $state(10);
	let tlSide = $state(1080);
	function startTimelapse() {
		close();
		s.exportTimelapse({ seconds: tlSeconds, maxSide: tlSide });
	}

	/* ---------- Kürzel ---------- */
	const KEYS = [
		['Werkzeuge', [['B / N / K / S / E', 'Pinsel, Stift, Marker, Spray, Radierer'], ['M / C / A / F', 'Rechteck-, Ellipsen-Auswahl, Lasso, Zauberstab'], ['L / W / R / O / P', 'Linie, Pfeil, Rechteck, Ellipse, Vieleck'], ['T / G / D / I', 'Text, Füllen, Verlauf, Pipette'], ['V / H', 'Verschieben, Hand']]],
		['Pinsel', [['[  ]', 'Größe kleiner / größer'], ['1 … 0', 'Deckkraft 10 % … 100 %'], ['X', 'Farben tauschen'], ['Alt + Klick', 'Farbe aufnehmen']]],
		['Auswahl', [['Shift / Alt beim Ziehen', 'Hinzufügen / Abziehen'], ['Strg + A / Strg + D', 'Alles / Aufheben'], ['Strg + I', 'Auswahl umkehren'], ['Strg + C / X / V', 'Kopieren / Ausschneiden / Einfügen'], ['Entf', 'Auswahl löschen'], ['Alt + Rücktaste', 'Mit Farbe 1 füllen'], ['Pfeiltasten (Verschieben)', '1 px · mit Shift 10 px']]],
		['Formen', [['Shift', 'Quadrat / Kreis / 15°-Winkel'], ['Alt', 'Von der Mitte aus']]],
		['Ansicht', [['Leertaste + Ziehen', 'Ansicht verschieben'], ['Mausrad / + / −', 'Zoomen'], ['Strg + 0 / Strg + 1', 'Einpassen / 100 %'], ['Tab', 'Panels ein/aus']]],
		['Datei & Bearbeiten', [['Strg + Z / Strg + Y', 'Rückgängig / Wiederholen'], ['Strg + S', 'Projekt speichern'], ['Strg + E', 'Exportieren'], ['Strg + J', 'Ebene duplizieren'], ['Strg + T', 'Transformieren'], ['Alt + N', 'Neue Ebene']]]
	];
</script>

{#if ui.dialog === 'new'}
	<Modal title="Neues Dokument" onclose={close}>
		<div class="space-y-4">
			<label class="block text-xs"><span class="mb-1 block text-muted">Name</span><input class="input" bind:value={nname} maxlength="60" /></label>
			<div class="grid grid-cols-3 gap-1.5">
				{#each PRESETS as [l, w, h]}
					<button class="chip h-auto flex-col items-start py-1.5 {nw === w && nh === h ? 'on' : ''}" onclick={() => ((nw = w), (nh = h))}>
						<span class="text-text">{l}</span><span class="text-[10px]">{w}×{h}</span>
					</button>
				{/each}
			</div>
			<div class="grid grid-cols-2 gap-3">
				<label class="block text-xs"><span class="mb-1 block text-muted">Breite (px)</span><input class="input" type="number" min={MIN_SIDE} max={MAX_SIDE} bind:value={nw} /></label>
				<label class="block text-xs"><span class="mb-1 block text-muted">Höhe (px)</span><input class="input" type="number" min={MIN_SIDE} max={MAX_SIDE} bind:value={nh} /></label>
			</div>
			<div>
				<div class="mb-1 text-xs text-muted">Hintergrund</div>
				<div class="flex gap-1">
					{#each [['white', 'Weiß'], ['black', 'Schwarz'], ['transparent', 'Transparent'], ['color', 'Farbe']] as [v, l]}
						<button class="chip flex-1 justify-center {nbg === v ? 'on' : ''}" onclick={() => (nbg = v)}>{l}</button>
					{/each}
				</div>
				{#if nbg === 'color'}<input type="color" class="mt-2 h-8 w-full cursor-pointer rounded-lg border border-line bg-transparent" bind:value={ncolor} aria-label="Hintergrundfarbe" />{/if}
			</div>
			<p class="text-[11px] text-muted">Das aktuelle Dokument wird ersetzt. Maximal {MAX_SIDE}×{MAX_SIDE} px.</p>
		</div>
		{#snippet footer()}
			<button class="btn" onclick={close}>Abbrechen</button>
			<button class="btn btn-primary" onclick={create}>Erstellen</button>
		{/snippet}
	</Modal>
{:else if ui.dialog === 'export'}
	<Modal title="Exportieren" onclose={close}>
		<div class="space-y-4">
			<div class="flex gap-1">
				{#each [['png', 'PNG'], ['jpeg', 'JPG'], ['webp', 'WebP']] as [v, l]}
					<button class="chip flex-1 justify-center {format === v ? 'on' : ''}" onclick={() => (format = v)}>{l}</button>
				{/each}
			</div>
			<div>
				<div class="mb-1 text-xs text-muted">Größe</div>
				<div class="flex gap-1">
					{#each [0.5, 1, 2, 3] as k}
						<button class="chip flex-1 justify-center {scale === k ? 'on' : ''}" onclick={() => (scale = k)}>{k}×</button>
					{/each}
				</div>
				<p class="mt-1 font-mono text-[11px] text-muted">{outW} × {outH} px</p>
			</div>
			{#if format !== 'png'}
				<Slider label="Qualität" bind:value={quality} min={0.4} max={1} step={0.01} factor={100} unit="%" />
			{/if}
			{#if format === 'jpeg'}
				<label class="flex items-center justify-between text-xs"><span class="text-muted">Hintergrundfarbe (JPG hat keine Transparenz)</span><input type="color" bind:value={exBg} aria-label="Hintergrundfarbe" /></label>
			{:else}
				<label class="flex items-center justify-between text-xs"><span class="text-muted">Transparenten Hintergrund behalten</span><input type="checkbox" bind:checked={transparent} class="h-4 w-4 accent-[var(--accent)]" /></label>
				{#if !transparent}<label class="flex items-center justify-between text-xs"><span class="text-muted">Hintergrundfarbe</span><input type="color" bind:value={exBg} aria-label="Hintergrundfarbe" /></label>{/if}
			{/if}
		</div>
		{#snippet footer()}
			<button class="btn" onclick={close}>Abbrechen</button>
			<button class="btn btn-primary" disabled={s.busy} onclick={doExport}>Herunterladen</button>
		{/snippet}
	</Modal>
{:else if ui.dialog === 'resize'}
	<Modal title="Bildgröße / Arbeitsfläche" onclose={close}>
		<div class="space-y-4">
			<div class="flex gap-1">
				{#each [['canvas', 'Arbeitsfläche (zuschneiden/erweitern)'], ['scale', 'Bild skalieren']] as [v, l]}
					<button class="chip h-auto flex-1 justify-center py-1.5 text-center {rmode === v ? 'on' : ''}" onclick={() => (rmode = v)}>{l}</button>
				{/each}
			</div>
			<div class="grid grid-cols-2 gap-3">
				<label class="block text-xs"><span class="mb-1 block text-muted">Breite (px)</span><input class="input" type="number" min={MIN_SIDE} max={MAX_SIDE} value={rw} oninput={(e) => setW(+e.currentTarget.value)} /></label>
				<label class="block text-xs"><span class="mb-1 block text-muted">Höhe (px)</span><input class="input" type="number" min={MIN_SIDE} max={MAX_SIDE} value={rh} oninput={(e) => setH(+e.currentTarget.value)} /></label>
			</div>
			<label class="flex items-center gap-2 text-xs"><input type="checkbox" bind:checked={rlock} class="h-4 w-4 accent-[var(--accent)]" />Seitenverhältnis beibehalten</label>
			{#if rmode === 'canvas'}
				<div>
					<div class="mb-1 text-xs text-muted">Inhalt verankern</div>
					<div class="grid w-24 grid-cols-3 gap-1">
						{#each [0, 0.5, 1] as ay}
							{#each [0, 0.5, 1] as ax}
								<button class="aspect-square rounded-md border {anchor[0] === ax && anchor[1] === ay ? 'border-accent bg-accent' : 'border-line bg-surface-2'}" aria-label="Anker {ax} {ay}" onclick={() => (anchor = [ax, ay])}></button>
							{/each}
						{/each}
					</div>
				</div>
			{/if}
		</div>
		{#snippet footer()}
			<button class="btn" onclick={close}>Abbrechen</button>
			<button class="btn btn-primary" onclick={resize}>Übernehmen</button>
		{/snippet}
	</Modal>
{:else if ui.dialog === 'timelapse'}
	<Modal title="Zeitraffer-Video" onclose={close}>
		<div class="space-y-4">
			<p class="text-xs leading-relaxed text-muted">Spielt deinen Verlauf ab und nimmt ihn als WebM-Video auf. Verwendet werden die letzten {s.hist.labels.length} Schritte. Die Aufnahme läuft in Echtzeit.</p>
			<div>
				<div class="mb-1 text-xs text-muted">Dauer</div>
				<div class="flex gap-1">
					{#each [5, 10, 20, 30] as sec}
						<button class="chip flex-1 justify-center {tlSeconds === sec ? 'on' : ''}" onclick={() => (tlSeconds = sec)}>{sec} s</button>
					{/each}
				</div>
			</div>
			<div>
				<div class="mb-1 text-xs text-muted">Größe (längste Seite)</div>
				<div class="flex gap-1">
					{#each [[720, '720 px'], [1080, '1080 px'], [1440, '1440 px']] as [v, l]}
						<button class="chip flex-1 justify-center {tlSide === v ? 'on' : ''}" onclick={() => (tlSide = v)}>{l}</button>
					{/each}
				</div>
			</div>
			{#if !s.timelapseSupported()}<p class="rounded-lg border border-danger/50 p-2 text-xs text-danger">Dein Browser kann keine Videos aufnehmen (MediaRecorder fehlt).</p>{/if}
		</div>
		{#snippet footer()}
			<button class="btn" onclick={close}>Abbrechen</button>
			<button class="btn btn-primary" disabled={!s.timelapseSupported() || s.hist.labels.length < 2} onclick={startTimelapse}>Aufnahme starten</button>
		{/snippet}
	</Modal>
{:else if ui.dialog === 'keys'}
	<Modal title="Tastenkürzel" width="max-w-xl" onclose={close}>
		<div class="grid gap-5 sm:grid-cols-2">
			{#each KEYS as [title, rows]}
				<section>
					<h3 class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
					<dl class="space-y-1.5">
						{#each rows as [k, d]}
							<div class="flex items-start justify-between gap-3 text-xs"><dt class="text-muted">{d}</dt><dd class="shrink-0"><kbd>{k}</kbd></dd></div>
						{/each}
					</dl>
				</section>
			{/each}
		</div>
	</Modal>
{/if}
