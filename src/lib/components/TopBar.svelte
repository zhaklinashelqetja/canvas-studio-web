<script>
	import { studio as s, SYMMETRY_MODES } from '$lib/engine/studio.svelte.js';
	import { ui, pickFile } from '$lib/ui.svelte.js';
	import { base } from '$app/paths';
	import Icon from './Icon.svelte';
	import Menu from './Menu.svelte';

	const fileItems = $derived([
		{ label: 'Neues Dokument …', keys: 'Strg+N', run: () => (ui.dialog = 'new') },
		{ label: 'Projekt öffnen …', keys: 'Strg+O', run: openProject },
		{ label: 'Bild als Ebene einfügen …', run: openImage },
		{ sep: true },
		{ label: 'Projekt speichern', keys: 'Strg+S', run: () => s.saveProject() },
		{ label: 'Exportieren (PNG, JPG, WebP) …', keys: 'Strg+E', run: () => (ui.dialog = 'export') },
		{ label: 'Zeitraffer-Video exportieren …', run: () => (ui.dialog = 'timelapse') },
		{ label: 'In Zwischenablage kopieren', run: () => s.copyToClipboard() },
		...(ui.installPrompt ? [{ sep: true }, { label: 'Als App installieren', run: installApp }] : [])
	]);
	const selectItems = $derived([
		{ label: 'Alles auswählen', keys: 'Strg+A', run: () => s.selectAll() },
		{ label: 'Auswahl aufheben', keys: 'Strg+D', disabled: !s.hasSelection, run: () => s.deselect() },
		{ label: 'Auswahl umkehren', keys: 'Strg+I', run: () => s.invertSelection() },
		{ sep: true },
		{ label: 'Kopieren', keys: 'Strg+C', run: () => s.copySelection() },
		{ label: 'Ausschneiden', keys: 'Strg+X', disabled: !s.hasSelection, run: () => s.cutSelection() },
		{ label: 'Einfügen', keys: 'Strg+V', disabled: !s.clip, run: () => s.pasteClip() },
		{ label: 'Löschen', keys: 'Entf', run: () => s.deleteSelection() },
		{ sep: true },
		{ label: 'Mit Farbe 1 füllen', keys: 'Alt+Rücktaste', run: () => s.fillSelection() },
		{ label: 'Auswahl umranden', disabled: !s.hasSelection, run: () => s.strokeSelection(3) },
		{ label: 'Weiche Kante (8 px)', disabled: !s.hasSelection, run: () => s.featherSelection(8) },
		{ label: 'Auswahl erweitern (4 px)', disabled: !s.hasSelection, run: () => s.growSelection(4) },
		{ label: 'Auswahl verkleinern (4 px)', disabled: !s.hasSelection, run: () => s.growSelection(-4) }
	]);
	const imageItems = $derived([
		{ label: 'Bildgröße / Arbeitsfläche …', run: () => (ui.dialog = 'resize') },
		{ label: 'Auf Auswahl zuschneiden', disabled: !s.hasSelection, run: () => s.cropToSelection() },
		{ sep: true },
		{ label: 'Ebene transformieren …', keys: 'Strg+T', run: () => s.openTransform() },
		{ label: 'Ebene horizontal spiegeln', run: () => s.flipLayer('h') },
		{ label: 'Ebene vertikal spiegeln', run: () => s.flipLayer('v') },
		{ label: 'Ebene leeren', run: () => s.clearLayer() },
		{ sep: true },
		{ label: 'Arbeitsfläche 90° rechts drehen', run: () => s.rotateDocument(90) },
		{ label: 'Arbeitsfläche 90° links drehen', run: () => s.rotateDocument(-90) },
		{ label: 'Arbeitsfläche um 180° drehen', run: () => s.rotateDocument(180) }
	]);

	async function installApp() {
		const p = ui.installPrompt;
		if (!p) return;
		p.prompt();
		await p.userChoice;
		ui.installPrompt = null;
	}

	function openProject() {
		pickFile('.canvasstudio,.json', ([f]) => s.loadProject(f));
	}
	function openImage() {
		pickFile('image/*', (files) => files.forEach((f) => s.importImage(f)));
	}
	const pct = $derived(Math.round(s.view.zoom * 100));
</script>

<header class="flex h-12 shrink-0 items-center gap-1.5 border-b border-line bg-surface px-3">
	<div class="flex shrink-0 items-center gap-2 pr-1">
		<img src="{base}/favicon.svg" alt="" class="h-7 w-7 rounded-lg" />
		<span class="hidden whitespace-nowrap text-sm font-semibold tracking-tight md:inline">Canvas Studio</span>
	</div>

	<Menu label="Datei" items={fileItems} />
	<Menu label="Auswahl" items={selectItems} />
	<Menu label="Bild" items={imageItems} />

	<div class="mx-1 hidden h-6 w-px bg-line md:block"></div>
	<button class="icon-btn" disabled={!s.canUndo} onclick={() => s.undo()} title="Rückgängig (Strg+Z)" aria-label="Rückgängig"><Icon name="undo" /></button>
	<button class="icon-btn" disabled={!s.canRedo} onclick={() => s.redo()} title="Wiederholen (Strg+Y)" aria-label="Wiederholen"><Icon name="redo" /></button>

	<input
		class="input mx-2 hidden w-44 shrink-0 border-transparent bg-transparent text-center font-medium hover:border-line focus:bg-surface-2 xl:block"
		bind:value={s.docName}
		maxlength="60"
		aria-label="Dokumentname"
		onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
	/>
	<span class="hidden whitespace-nowrap text-[11px] text-muted 2xl:inline">{s.saveState}</span>

	<div class="ml-auto flex items-center gap-1">
		<div class="hidden shrink-0 items-center gap-0.5 md:flex">
			<button class="icon-btn" onclick={() => s.zoomAt(1 / 1.25)} title="Verkleinern (−)" aria-label="Verkleinern"><Icon name="zoom-out" /></button>
			<button class="btn w-16 px-0 font-mono" onclick={() => s.zoomTo(1)} title="100 % (1)">{pct}%</button>
			<button class="icon-btn" onclick={() => s.zoomAt(1.25)} title="Vergrößern (+)" aria-label="Vergrößern"><Icon name="zoom-in" /></button>
			<button class="icon-btn" onclick={() => s.fitView()} title="Einpassen (0)" aria-label="Ansicht einpassen"><Icon name="fit" /></button>
		</div>
		<div class="mx-1 hidden h-6 w-px bg-line xl:block"></div>
		<select class="input hidden w-44 shrink-0 xl:block" value={s.symmetry} onchange={(e) => ((s.symmetry = e.currentTarget.value), s.requestRender())} aria-label="Symmetrie" title="Symmetrie-Zeichnen">
			{#each SYMMETRY_MODES as [v, l]}<option value={v}>{v === 'off' ? 'Symmetrie: aus' : l}</option>{/each}
		</select>
		<button class="icon-btn {s.showGrid ? 'on' : ''}" onclick={() => ((s.showGrid = !s.showGrid), s.requestRender(), s.savePrefs())} title="Raster ein/aus" aria-label="Raster" aria-pressed={s.showGrid}><Icon name="grid" /></button>
		<button class="icon-btn" onclick={() => s.setTheme(s.theme === 'dark' ? 'light' : 'dark')} title="Design wechseln" aria-label="Design wechseln"><Icon name={s.theme === 'dark' ? 'sun' : 'moon'} /></button>
		<button class="icon-btn hidden sm:inline-flex" onclick={() => (ui.dialog = 'keys')} title="Tastenkürzel (?)" aria-label="Tastenkürzel"><Icon name="keyboard" /></button>
		<button class="btn btn-primary" onclick={() => (ui.dialog = 'export')}><Icon name="download" size={15} /><span class="hidden sm:inline">Export</span></button>
		<button class="icon-btn lg:hidden {ui.panelOpen ? 'on' : ''}" onclick={() => (ui.panelOpen = !ui.panelOpen)} aria-label="Panel ein/aus"><Icon name="panel" /></button>
	</div>
</header>
