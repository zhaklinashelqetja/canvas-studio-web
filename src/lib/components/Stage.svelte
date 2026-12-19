<script>
	// Die Zeichenfläche: verbindet Pointer-Events (Maus, Stift, Touch) mit der Engine.
	import { onMount } from 'svelte';
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import { TOOL_MAP } from '$lib/engine/tools.js';
	import Icon from './Icon.svelte';

	let wrap = $state();
	let canvas = $state();
	let mode = null; // 'draw' | 'pan' | 'pinch'
	let panStart = null;
	let pinch = null;
	const touches = new Map();
	let spaceDown = $state(false);
	let panning = $state(false);
	let textarea = $state();

	const ALT_PICK_TOOLS = new Set(['brush', 'pencil', 'marker', 'spray', 'eraser', 'fill', 'gradient', 'text']);

	/** Mausposition → Position im Dokument */
	function pt(e) {
		const r = canvas.getBoundingClientRect();
		const sx = e.clientX - r.left;
		const sy = e.clientY - r.top;
		return {
			sx,
			sy,
			x: (sx - s.view.x) / s.view.zoom,
			y: (sy - s.view.y) / s.view.zoom,
			pressure: e.pointerType === 'pen' ? e.pressure || 0.5 : 1
		};
	}

	function down(e) {
		if (e.pointerType === 'mouse' && e.button === 2) return;
		canvas.setPointerCapture(e.pointerId);

		if (e.pointerType === 'touch') {
			touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
			if (touches.size === 2) {
				s.cancelTool();
				const [a, b] = [...touches.values()];
				pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
				mode = 'pinch';
				return;
			}
		}

		const p = pt(e);
		if (e.button === 1 || spaceDown || s.tool === 'hand') {
			mode = 'pan';
			panning = true;
			panStart = { cx: e.clientX, cy: e.clientY, vx: s.view.x, vy: s.view.y };
			e.preventDefault();
			return;
		}
		if (e.altKey && ALT_PICK_TOOLS.has(s.tool)) {
			s.pickColor(p.x, p.y, false);
			return;
		}
		mode = 'draw';
		s.toolDown(e, p);
	}

	function move(e) {
		const p = pt(e);
		s.hover = { x: p.sx, y: p.sy };
		s.cursorInfo = {
			x: Math.floor(p.x),
			y: Math.floor(p.y),
			inside: p.x >= 0 && p.y >= 0 && p.x < s.width && p.y < s.height,
			color: null
		};

		if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });

		if (mode === 'pinch' && touches.size === 2 && pinch) {
			const [a, b] = [...touches.values()];
			const d = Math.hypot(a.x - b.x, a.y - b.y);
			const mx = (a.x + b.x) / 2;
			const my = (a.y + b.y) / 2;
			const r = canvas.getBoundingClientRect();
			s.panBy(mx - pinch.mx, my - pinch.my);
			s.zoomAt(d / pinch.d, mx - r.left, my - r.top);
			pinch = { d, mx, my };
			return;
		}
		if (mode === 'pan' && panStart) {
			s.view.x = panStart.vx + (e.clientX - panStart.cx);
			s.view.y = panStart.vy + (e.clientY - panStart.cy);
			s.requestRender();
			return;
		}
		if (mode === 'draw') {
			// Zusammengefasste Events liefern auch bei schnellen Bewegungen glatte Linien
			const list = e.getCoalescedEvents?.();
			for (const ce of list?.length ? list : [e]) s.toolMove(ce, pt(ce));
		} else {
			s.requestRender(); // nur der Pinsel-Ring
		}
	}

	function up(e) {
		touches.delete(e.pointerId);
		if (mode === 'draw') s.toolUp(e, pt(e));
		if (mode === 'pinch' && touches.size < 2) pinch = null;
		if (touches.size === 0 || mode !== 'pinch') {
			mode = null;
			panning = false;
			panStart = null;
		}
	}

	function cancel() {
		touches.clear();
		s.cancelTool();
		mode = null;
		panning = false;
	}

	function leave() {
		s.hover = null;
		s.cursorInfo = { ...s.cursorInfo, inside: false };
		s.requestRender();
	}

	function wheel(e) {
		e.preventDefault();
		const r = canvas.getBoundingClientRect();
		if (e.shiftKey) s.panBy(-e.deltaY, 0);
		else if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) s.panBy(-e.deltaX, 0);
		else s.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
	}

	function keydown(e) {
		if (e.code === 'Space' && !isTyping(e)) {
			spaceDown = true;
			e.preventDefault();
		}
	}
	function keyup(e) {
		if (e.code === 'Space') spaceDown = false;
	}
	const isTyping = (e) => {
		const el = e.target;
		if (!el?.tagName) return false;
		if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
		return el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'color'].includes(el.type);
	};

	onMount(() => {
		s.attachDisplay(canvas);
		const ro = new ResizeObserver(() => {
			const r = wrap.getBoundingClientRect();
			s.setViewport(r.width, r.height, window.devicePixelRatio);
		});
		ro.observe(wrap);
		canvas.addEventListener('wheel', wheel, { passive: false });
		return () => {
			ro.disconnect();
			canvas.removeEventListener('wheel', wheel);
		};
	});

	// Textfeld fokussieren, sobald es erscheint
	$effect(() => {
		if (s.textEdit && textarea) textarea.focus();
	});

	function textKey(e) {
		if (e.key === 'Escape') {
			e.stopPropagation();
			s.cancelText();
		} else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
			e.preventDefault();
			s.commitText();
		}
	}

	const cursor = $derived(
		panning ? 'grabbing' : spaceDown || s.tool === 'hand' ? 'grab' : TOOL_MAP[s.tool]?.ring ? 'none' : s.tool === 'move' ? 'move' : s.tool === 'text' ? 'text' : 'crosshair'
	);
	// Position des Textfelds auf dem Bildschirm
	const textPos = $derived(s.textEdit ? `left:${s.textEdit.x * s.view.zoom + s.view.x}px;top:${s.textEdit.y * s.view.zoom + s.view.y}px` : '');
</script>

<svelte:window onkeydown={keydown} onkeyup={keyup} />

<div bind:this={wrap} class="relative h-full w-full overflow-hidden bg-stage">
	<canvas
		bind:this={canvas}
		class="absolute inset-0 h-full w-full touch-none select-none"
		style="cursor:{cursor}"
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={cancel}
		onpointerleave={leave}
		oncontextmenu={(e) => e.preventDefault()}
		aria-label="Zeichenfläche"
	></canvas>

	{#if s.textEdit}
		<div class="absolute" style={textPos}>
			<textarea
				bind:this={textarea}
				bind:value={s.textEdit.value}
				onkeydown={textKey}
				rows="1"
				spellcheck="false"
				placeholder="Text eingeben …"
				class="block min-w-40 resize-none overflow-hidden rounded-md border border-dashed border-accent bg-black/10 p-0 outline-none"
				style="font:{s.prefsAll.text.italic ? 'italic ' : ''}{s.prefsAll.text.bold ? 700 : 400} {s.prefsAll.text.size * s.view.zoom}px/1.25 {s.prefsAll.text.family};color:{s.color};field-sizing:content"
			></textarea>
			<div class="mt-1 flex gap-1" style="font:12px system-ui">
				<button class="btn btn-primary h-7" onclick={() => s.commitText()}><Icon name="check" size={14} />Übernehmen</button>
				<button class="btn h-7" onclick={() => s.cancelText()}>Abbrechen</button>
			</div>
		</div>
	{/if}

	{#if !s.ready}
		<div class="absolute inset-0 grid place-items-center text-sm text-muted">Lade Canvas Studio …</div>
	{/if}
</div>
