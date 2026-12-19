<script>
	// Einstellungen des aktiven Werkzeugs (Größe, Deckkraft, Härte, Formmodus, Text …)
	import { studio as s, SYMMETRY_MODES } from '$lib/engine/studio.svelte.js';
	import { TOOL_MAP } from '$lib/engine/tools.js';
	import Slider from './Slider.svelte';
	import Icon from './Icon.svelte';
	import SelectionActions from './SelectionActions.svelte';

	const tool = $derived(TOOL_MAP[s.tool]);
	const pf = $derived(s.prefs);
	const FREEHAND = ['brush', 'pencil', 'marker', 'eraser'];
	const SHAPES = ['line', 'arrow', 'rect', 'ellipse', 'polygon'];
	const SELECT = ['select-rect', 'select-ellipse', 'lasso', 'wand'];
	const FONTS = [
		['Inter, system-ui, sans-serif', 'Sans-Serif'],
		['Georgia, "Times New Roman", serif', 'Serif'],
		['ui-monospace, Menlo, Consolas, monospace', 'Monospace'],
		['Impact, "Arial Black", sans-serif', 'Plakat'],
		['"Brush Script MT", "Segoe Script", cursive', 'Schreibschrift']
	];
	const save = () => s.savePrefs();
</script>

<div class="space-y-3">
	<div class="flex items-center gap-2">
		<span class="grid h-8 w-8 place-items-center rounded-lg bg-accent/15 text-accent"><Icon name={tool.icon} /></span>
		<div class="min-w-0">
			<div class="text-sm font-semibold">{tool.label} <kbd class="ml-1 align-middle">{tool.key}</kbd></div>
		</div>
	</div>
	<p class="text-[11px] leading-relaxed text-muted">{tool.hint}</p>

	{#if tool.sizeRange}
		<Slider label={SHAPES.includes(s.tool) ? 'Strichstärke' : s.tool === 'text' ? 'Schriftgröße' : 'Größe'} bind:value={pf.size} min={tool.sizeRange[0]} max={tool.sizeRange[1]} unit=" px" onchange={save} />
	{/if}
	{#if 'opacity' in pf}
		<Slider label="Deckkraft" bind:value={pf.opacity} min={0.05} max={1} step={0.05} factor={100} unit="%" onchange={save} />
	{/if}
	{#if s.tool === 'brush' || s.tool === 'eraser'}
		<Slider label="Härte" bind:value={pf.hardness} min={0} max={1} step={0.05} factor={100} unit="%" onchange={save} />
	{/if}
	{#if FREEHAND.includes(s.tool)}
		<Slider label="Glättung" bind:value={pf.smoothing} min={0} max={0.9} step={0.05} factor={100} unit="%" onchange={save} />
		<label class="flex items-center justify-between text-xs">
			<span class="text-muted">Stiftdruck verwenden</span>
			<input type="checkbox" bind:checked={s.usePressure} class="h-4 w-4 accent-[var(--accent)]" />
		</label>
	{/if}

	{#if FREEHAND.includes(s.tool)}
		<details class="rounded-xl border border-line bg-surface-2/50 p-2.5">
			<summary class="cursor-pointer text-[11px] font-medium text-muted">Pinsel-Dynamik</summary>
			<div class="mt-3 space-y-3">
				<Slider label="Abstand der Stempel" bind:value={pf.spacing} min={0.02} max={1} step={0.01} factor={100} unit="%" onchange={save} />
				{#if s.tool !== 'eraser'}
					<Slider label="Streuung" bind:value={pf.scatter} min={0} max={2} step={0.05} factor={100} unit="%" onchange={save} />
					<Slider label="Größen-Zufall" bind:value={pf.jitter} min={0} max={1} step={0.05} factor={100} unit="%" onchange={save} />
				{/if}
			</div>
		</details>
	{/if}

	{#if SELECT.includes(s.tool)}
		<div>
			<div class="mb-1 text-[11px] text-muted">Modus</div>
			<div class="flex gap-1">
				{#each [['replace', 'Neu'], ['add', 'Hinzufügen'], ['sub', 'Abziehen']] as [v, l]}
					<button class="chip flex-1 justify-center {pf.mode === v ? 'on' : ''}" onclick={() => ((pf.mode = v), save())}>{l}</button>
				{/each}
			</div>
		</div>
		{#if s.tool === 'wand'}
			<Slider label="Toleranz" bind:value={pf.tolerance} min={0} max={128} onchange={save} />
			<label class="flex items-center justify-between text-xs">
				<span class="text-muted">Alle Ebenen auswerten</span>
				<input type="checkbox" bind:checked={pf.sampleAll} onchange={save} class="h-4 w-4 accent-[var(--accent)]" />
			</label>
		{/if}
		<div class="border-t border-line pt-3"><SelectionActions /></div>
	{/if}

	{#if FREEHAND.includes(s.tool) || s.tool === 'spray'}
		<label class="block">
			<span class="mb-1 block text-[11px] text-muted">Symmetrie-Zeichnen</span>
			<select class="input" value={s.symmetry} onchange={(e) => ((s.symmetry = e.currentTarget.value), s.requestRender())}>
				{#each SYMMETRY_MODES as [v, l]}<option value={v}>{l}</option>{/each}
			</select>
		</label>
	{/if}

	{#if SHAPES.includes(s.tool)}
		{#if s.tool !== 'line' && s.tool !== 'arrow'}
			<div>
				<div class="mb-1 text-[11px] text-muted">Darstellung</div>
				<div class="flex gap-1">
					{#each [['stroke', 'Kontur'], ['fill', 'Füllung'], ['both', 'Beides']] as [v, l]}
						<button class="chip flex-1 justify-center {pf.mode === v ? 'on' : ''}" onclick={() => ((pf.mode = v), save())}>{l}</button>
					{/each}
				</div>
				{#if pf.mode === 'both'}
					<p class="mt-1 text-[11px] text-muted">Kontur = Farbe 1, Füllung = Farbe 2</p>
				{/if}
			</div>
		{/if}
		{#if s.tool !== 'arrow'}
			<div>
				<div class="mb-1 text-[11px] text-muted">Linienart</div>
				<div class="flex gap-1">
					{#each [['solid', 'Voll'], ['dashed', 'Gestrichelt'], ['dotted', 'Gepunktet']] as [v, l]}
						<button class="chip flex-1 justify-center {pf.dash === v ? 'on' : ''}" onclick={() => ((pf.dash = v), save())}>{l}</button>
					{/each}
				</div>
			</div>
		{/if}
		{#if s.tool === 'rect'}
			<Slider label="Eckenradius" bind:value={pf.radius} min={0} max={200} unit=" px" onchange={save} />
		{/if}
		{#if s.tool === 'polygon'}
			<Slider label="Ecken" bind:value={pf.sides} min={3} max={16} onchange={save} />
			<label class="flex items-center justify-between text-xs">
				<span class="text-muted">Stern statt Vieleck</span>
				<input type="checkbox" bind:checked={pf.star} onchange={save} class="h-4 w-4 accent-[var(--accent)]" />
			</label>
		{/if}
	{/if}

	{#if s.tool === 'text'}
		<label class="block">
			<span class="mb-1 block text-[11px] text-muted">Schrift</span>
			<select class="input" bind:value={pf.family} onchange={save}>
				{#each FONTS as [v, l]}<option value={v}>{l}</option>{/each}
			</select>
		</label>
		<div class="flex gap-1">
			<button class="chip flex-1 justify-center font-bold {pf.bold ? 'on' : ''}" onclick={() => ((pf.bold = !pf.bold), save())}>Fett</button>
			<button class="chip flex-1 justify-center italic {pf.italic ? 'on' : ''}" onclick={() => ((pf.italic = !pf.italic), save())}>Kursiv</button>
		</div>
	{/if}

	{#if s.tool === 'fill'}
		<Slider label="Toleranz" bind:value={pf.tolerance} min={0} max={128} onchange={save} />
		<label class="flex items-center justify-between text-xs">
			<span class="text-muted">Alle Ebenen auswerten</span>
			<input type="checkbox" bind:checked={pf.sampleAll} onchange={save} class="h-4 w-4 accent-[var(--accent)]" />
		</label>
	{/if}

	{#if s.tool === 'gradient'}
		<div class="flex gap-1">
			{#each [['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Konisch']] as [v, l]}
				<button class="chip flex-1 justify-center {pf.kind === v ? 'on' : ''}" onclick={() => ((pf.kind = v), save())}>{l}</button>
			{/each}
		</div>
		<label class="flex items-center justify-between text-xs">
			<span class="text-muted">Zu transparent auslaufen</span>
			<input type="checkbox" bind:checked={pf.fade} onchange={save} class="h-4 w-4 accent-[var(--accent)]" />
		</label>
		<p class="text-[11px] text-muted">Der Verlauf füllt die ganze aktive Ebene – von Farbe 1 nach Farbe 2.</p>
	{/if}
</div>
