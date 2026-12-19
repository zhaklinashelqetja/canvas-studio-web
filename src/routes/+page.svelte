<script>
	import { onMount } from 'svelte';
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import { TOOLS } from '$lib/engine/tools.js';
	import { ui, pickFile } from '$lib/ui.svelte.js';
	import TopBar from '$lib/components/TopBar.svelte';
	import Toolbar from '$lib/components/Toolbar.svelte';
	import Stage from '$lib/components/Stage.svelte';
	import RightPanel from '$lib/components/RightPanel.svelte';
	import Dialogs from '$lib/components/Dialogs.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import TransformBar from '$lib/components/TransformBar.svelte';

	let dragging = $state(false);
	const KEY_TO_TOOL = Object.fromEntries(TOOLS.map((t) => [t.key.toLowerCase(), t.id]));

	onMount(() => {
		s.init();
		// Mit ?debug in der URL ist die Engine in der Konsole erreichbar (window.studio) – praktisch für Live-Demos
		if (new URLSearchParams(location.search).has('debug')) window.studio = s;
		// Schutz vor versehentlichem Schließen mit ungesicherten Änderungen: Autosave läuft, daher nur Hinweis bei laufendem Strich
		const warn = (e) => s.stroke && e.preventDefault();
		const beforeInstall = (e) => {
			e.preventDefault();
			ui.installPrompt = e;
		};
		const installed = () => (ui.installPrompt = null);
		window.addEventListener('beforeunload', warn);
		window.addEventListener('beforeinstallprompt', beforeInstall);
		window.addEventListener('appinstalled', installed);
		return () => {
			window.removeEventListener('beforeunload', warn);
			window.removeEventListener('beforeinstallprompt', beforeInstall);
			window.removeEventListener('appinstalled', installed);
		};
	});

	/** Tippt der Nutzer gerade Text? (Regler, Checkboxen und Farbfelder blockieren keine Kürzel) */
	const typing = (e) => {
		const el = e.target;
		if (!el?.tagName) return false;
		if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
		if (el.tagName === 'INPUT') return !['range', 'checkbox', 'radio', 'button', 'color'].includes(el.type);
		return !!el.isContentEditable;
	};

	function onKey(e) {
		if (typing(e) || ui.dialog) return;
		const mod = e.ctrlKey || e.metaKey;
		const k = e.key.toLowerCase();

		if (mod) {
			const actions = {
				z: () => (e.shiftKey ? s.redo() : s.undo()),
				y: () => s.redo(),
				s: () => s.saveProject(),
				e: () => (ui.dialog = 'export'),
				o: () => pickFile('.canvasstudio,.json', ([f]) => s.loadProject(f)),
				n: () => (ui.dialog = 'new'),
				j: () => s.duplicateLayer(),
				a: () => s.selectAll(),
				d: () => s.deselect(),
				i: () => s.invertSelection(),
				c: () => s.copySelection(),
				x: () => s.cutSelection(),
				t: () => s.openTransform(),
				0: () => s.fitView(),
				1: () => s.zoomTo(1)
			};
			if (actions[k]) {
				e.preventDefault();
				actions[k]();
			}
			return;
		}
		if (e.altKey && e.code === 'KeyN') {
			e.preventDefault();
			return void s.addLayer();
		}
		if (e.altKey && k === 'backspace') {
			e.preventDefault();
			return void s.fillSelection();
		}
		if (e.altKey) return;

		if (KEY_TO_TOOL[k]) return void s.setTool(KEY_TO_TOOL[k]);
		if (k === 'x') return void s.swapColors();
		if (k === 'tab') {
			e.preventDefault();
			return void (ui.hideUi = !ui.hideUi);
		}
		if (k === '?' || k === 'f1') {
			e.preventDefault();
			return void (ui.dialog = 'keys');
		}
		if (k === '+' || k === '=') return void s.zoomAt(1.25);
		if (k === '-') return void s.zoomAt(1 / 1.25);
		if (k === 'escape') return void (s.hasSelection && s.deselect());
		if (k === 'delete' || k === 'backspace') {
			e.preventDefault();
			return void s.deleteSelection();
		}
		// Pfeiltasten verschieben mit dem Verschieben-Werkzeug (Shift = 10 px)
		if (s.tool === 'move' && k.startsWith('arrow')) {
			e.preventDefault();
			const n = e.shiftKey ? 10 : 1;
			return void s.nudge(k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0, k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0);
		}
		if (k === '[' || k === ']') {
			const t = s.prefs;
			const range = TOOLS.find((x) => x.id === s.tool)?.sizeRange;
			if (t?.size && range) {
				const step = Math.max(1, Math.round(t.size * 0.12));
				t.size = Math.max(range[0], Math.min(range[1], t.size + (k === ']' ? step : -step)));
				s.savePrefs();
				s.requestRender();
			}
			return;
		}
		// Ziffern: 1 = 10 % … 0 = 100 % Deckkraft; 0/1 mit Ansicht kollidiert nicht, da Ansicht über die Leiste läuft
		if (/^[0-9]$/.test(k) && s.prefs && 'opacity' in s.prefs) {
			s.prefs.opacity = k === '0' ? 1 : +k / 10;
			s.savePrefs();
		}
	}

	/** Bild aus der Zwischenablage einfügen */
	function onPaste(e) {
		if (typing(e)) return;
		const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
		if (files.length) {
			e.preventDefault();
			files.forEach((f) => s.importImage(f, 'Eingefügt'));
		} else if (s.pasteClip()) {
			e.preventDefault();
		}
	}

	function onDrop(e) {
		e.preventDefault();
		dragging = false;
		for (const f of e.dataTransfer?.files ?? []) {
			if (f.name.endsWith('.canvasstudio')) s.loadProject(f);
			else if (f.type.startsWith('image/')) s.importImage(f);
		}
	}
</script>

<svelte:window onkeydown={onKey} onpaste={onPaste} />

<div
	class="flex h-dvh flex-col overflow-hidden"
	role="application"
	ondragover={(e) => (e.preventDefault(), (dragging = true))}
	ondragleave={(e) => e.relatedTarget === null && (dragging = false)}
	ondrop={onDrop}
>
	{#if !ui.hideUi}<TopBar />{/if}

	<div class="flex min-h-0 flex-1">
		{#if !ui.hideUi}<Toolbar />{/if}

		<main class="relative min-w-0 flex-1">
			<Stage />
			<TransformBar />

			<!-- Statusleiste -->
			<div class="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-bg/80 to-transparent px-3 pb-2 pt-6 text-[11px] text-muted">
				<span class="font-mono">{s.width} × {s.height} px</span>
				{#if s.cursorInfo.inside}<span class="font-mono">x {s.cursorInfo.x} · y {s.cursorInfo.y}</span>{/if}
				{#if s.hasSelection}<span class="font-mono text-accent">Auswahl {s.selBounds.w} × {s.selBounds.h}</span>{/if}
				<span class="hidden truncate sm:inline">Ebene: <span class="text-text">{s.layer?.name}</span></span>
				<span class="ml-auto hidden md:inline">{s.saveState}</span>
			</div>

			{#if ui.hideUi}
				<button class="btn absolute right-3 top-3" onclick={() => (ui.hideUi = false)}>Panels anzeigen (Tab)</button>
			{/if}

			{#if s.toastMsg}
				<div class="pop-in pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 rounded-full border border-line bg-surface px-4 py-2 text-xs shadow-xl" role="status">{s.toastMsg}</div>
			{/if}

			{#if dragging}
				<div class="pointer-events-none absolute inset-3 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-accent/10 text-sm font-medium">
					<div class="flex items-center gap-2"><Icon name="image" />Bild loslassen, um es als Ebene einzufügen</div>
				</div>
			{/if}
		</main>

		{#if !ui.hideUi}
			<!-- Desktop: fest; schmal: Overlay -->
			<div class="hidden w-80 shrink-0 lg:block"><RightPanel /></div>
			{#if ui.panelOpen}
				<div class="fixed inset-y-12 right-0 z-30 w-80 max-w-[90vw] shadow-2xl lg:hidden"><RightPanel /></div>
			{/if}
		{/if}
	</div>
</div>

<Dialogs />

{#if s.replaying}
	<div class="fixed inset-0 z-[60] grid place-items-center bg-black/50 backdrop-blur-sm" role="status">
		<div class="w-80 rounded-2xl border border-line bg-surface p-5 shadow-2xl">
			<div class="mb-2 flex items-center gap-2 text-sm font-semibold"><Icon name="film" size={16} />Zeitraffer wird aufgenommen …</div>
			<div class="h-2 overflow-hidden rounded-full bg-surface-3"><div class="h-full rounded-full bg-accent transition-[width]" style="width:{Math.round(s.progress * 100)}%"></div></div>
			<div class="mt-3 flex items-center justify-between text-xs text-muted">
				<span>{Math.round(s.progress * 100)} %</span>
				<button class="btn" onclick={() => s.cancelTimelapse()}>Abbrechen</button>
			</div>
		</div>
	</div>
{:else if s.busy}
	<div class="fixed inset-0 z-[60] grid place-items-center bg-black/30 text-sm" role="status">Einen Moment …</div>
{/if}
