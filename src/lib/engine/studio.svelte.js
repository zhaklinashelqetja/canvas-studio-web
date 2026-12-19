// Studio: der zentrale Zustand und die Zeichen-Engine von Canvas Studio.
//
// Aufbau:
//  - Jede Ebene ist ein eigenes <canvas> (Offscreen). Das sichtbare Bild entsteht,
//    indem alle Ebenen mit Deckkraft und Mischmodus auf das Anzeige-Canvas gezeichnet werden.
//  - Striche landen zuerst im Zwischenpuffer (pcanvas) und werden beim Loslassen übernommen.
//  - Der Verlauf (Undo/Redo) speichert nur den geänderten Bildausschnitt (ImageData).
//  - Reaktiver Zustand (Svelte 5 Runes: $state) steuert die UI, das Zeichnen selbst läuft
//    imperativ über requestAnimationFrame.

import { HANDLERS, TOOL_MAP, defaultToolPrefs } from './tools.js';
import { buildCssFilter, defaultFilterParams, supportsCtxFilter } from './filters.js';
import { canvasToBlob, downloadBlob, idbDelete, idbGet, idbSet, sanitizeFilename, toBitmap } from './storage.js';
import { hexToRgb, rgbToHex } from '../color.js';
import { selectionMethods } from './selection.js';
import { adjustMethods } from './adjust.js';

export const BLEND_MODES = [
	['source-over', 'Normal'],
	['multiply', 'Multiplizieren'],
	['screen', 'Negativ multiplizieren'],
	['overlay', 'Überlagern'],
	['darken', 'Abdunkeln'],
	['lighten', 'Aufhellen'],
	['color-dodge', 'Abwedeln'],
	['color-burn', 'Nachbelichten'],
	['hard-light', 'Hartes Licht'],
	['soft-light', 'Weiches Licht'],
	['difference', 'Differenz'],
	['exclusion', 'Ausschluss'],
	['hue', 'Farbton'],
	['saturation', 'Sättigung'],
	['color', 'Farbe'],
	['luminosity', 'Luminanz']
];

export const SYMMETRY_MODES = [
	['off', 'Aus'],
	['h', 'Horizontal gespiegelt'],
	['v', 'Vertikal gespiegelt'],
	['quad', 'Vierfach']
];

export const MAX_SIDE = 4096;
export const MIN_SIDE = 16;
const MAX_PIXELS = 16_000_000;
const MAX_HISTORY = 100;
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 32;

const makeCanvas = (w, h) => {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return c;
};

let idCounter = 0;
const newId = () => `l${++idCounter}${Date.now().toString(36)}`;

class Studio {
	/* ---------- Reaktiver Zustand (UI) ---------- */
	width = $state(1280);
	height = $state(800);
	layers = $state([]); // Index 0 = unterste Ebene
	activeId = $state('');
	rev = $state(0); // zählt hoch, wenn sich Pixel ändern (Vorschaubilder aktualisieren)

	tool = $state('brush');
	prefsAll = $state(defaultToolPrefs());
	color = $state('#7c6cff');
	color2 = $state('#ffffff');
	recent = $state([]);
	usePressure = $state(true);
	symmetry = $state('off');
	showGrid = $state(false);
	gridSize = $state(32);

	view = $state({ zoom: 1, x: 0, y: 0 });
	docName = $state('Unbenannt');
	hist = $state({ labels: [], pos: 0 });
	textEdit = $state(null); // { x, y, value }
	filterParams = $state(defaultFilterParams());
	filterActive = $state(false);
	toastMsg = $state(null);
	cursorInfo = $state({ x: 0, y: 0, inside: false, color: null });
	saveState = $state('');
	ready = $state(false);
	theme = $state('dark');
	busy = $state(false);
	progress = $state(0); // Fortschritt des Zeitraffers (0–1)
	hasSelection = $state(false);
	selBounds = $state(null); // { x, y, w, h } der Auswahl
	levels = $state({ black: 0, gamma: 1, white: 255 }); // Tonwertkorrektur (Vorschau)
	xform = $state(null); // laufende Transformation (Dialog offen)

	/* ---------- Nicht-reaktive Arbeitsdaten ---------- */
	stroke = null;
	display = null;
	dpr = 1;
	vw = 0;
	vh = 0;
	hover = null;
	rafId = 0;
	pcanvas = null;
	pctx = null;
	backup = null;
	scratch = null;
	editLayerId = null;
	dirtyRect = null;
	moveState = null;
	moveDelta = null;
	stack = [];
	pos = 0;
	layerCounter = 1;
	saveTimer = 0;
	toastTimer = 0;
	checker = null;
	checkerKey = '';
	fitted = false;
	selMask = null; // Auswahl-Maske (Canvas)
	selOutline = null; // Umriss als Path2D
	selDrag = null; // gerade gezogene Auswahlform
	ants = 0; // Animationsphase der Auswahllinie
	antsTimer = 0;
	scratch2 = null;
	s2ctx = null;
	floatCanvas = null; // herausgehobene Pixel (Verschieben/Transformieren)
	clip = $state(null); // interne Zwischenablage { canvas, x, y }
	levelsPreview = null;
	lvCanvas = null;
	lvSrc = null;
	lvKey = '';
	lvRaf = 0;
	replaying = $state(false); // Zeitraffer läuft (die UI zeigt dann den Fortschritt)
	cancelFlag = false;

	/* ---------- Abgeleitete Werte ---------- */
	get prefs() {
		return this.prefsAll[this.tool];
	}
	get layer() {
		return this.layers.find((l) => l.id === this.activeId) ?? null;
	}
	get canUndo() {
		return this.hist.pos > 0;
	}
	get canRedo() {
		return this.hist.pos < this.hist.labels.length;
	}

	/* ================================================================== */
	/*  Start / Dokument                                                   */
	/* ================================================================== */

	async init() {
		// Auswahllinie ("marschierende Ameisen") animieren – nur wenn es eine Auswahl gibt
		this.antsTimer = setInterval(() => {
			if ((this.selOutline || this.selDrag) && !this.stroke && !this.replaying) {
				this.ants = (this.ants + 1) % 4096;
				this.requestRender();
			}
		}, 110);
		try {
			const t = localStorage.getItem('cs-theme');
			if (t === 'light' || t === 'dark') this.theme = t;
			const saved = JSON.parse(localStorage.getItem('cs-prefs') ?? 'null');
			if (saved) {
				if (saved.color) this.color = saved.color;
				if (saved.color2) this.color2 = saved.color2;
				if (Array.isArray(saved.recent)) this.recent = saved.recent.slice(0, 16);
				if (saved.prefsAll) for (const k of Object.keys(this.prefsAll)) Object.assign(this.prefsAll[k], saved.prefsAll[k] ?? {});
				if (typeof saved.showGrid === 'boolean') this.showGrid = saved.showGrid;
			}
		} catch {
			/* localStorage nicht verfügbar – egal */
		}

		let restored = false;
		try {
			const data = await idbGet('autosave');
			if (data?.layers?.length) {
				await this.restore(data);
				restored = true;
				this.toast('Letzte Sitzung wiederhergestellt');
			}
		} catch {
			/* IndexedDB nicht verfügbar */
		}
		if (!restored) this.newDocument({ width: 1280, height: 800, background: '#ffffff', name: 'Unbenannt' }, false);
		this.ready = true;
		this.requestRender();
	}

	/** Neues Dokument anlegen. bg = Hex-Farbe oder 'transparent' */
	newDocument({ width, height, background = '#ffffff', name = 'Unbenannt' }, record = true) {
		const w = this.clampSide(width);
		const h = this.clampSide(height);
		this.cancelTool();
		this.textEdit = null;
		this.width = w;
		this.height = h;
		this.docName = name;
		this.layers = [];
		this.clearSelectionSilently();
		this.layerCounter = 1;
		this.stack = [];
		this.pos = 0;
		this.syncHistory();
		this.ensureBuffers();

		const bgLayer = this.makeLayer('Hintergrund');
		if (background !== 'transparent') {
			const g = bgLayer.canvas.getContext('2d');
			g.fillStyle = background;
			g.fillRect(0, 0, w, h);
		}
		const top = this.makeLayer('Ebene 1');
		this.layers.push(bgLayer, top);
		this.activeId = top.id;
		this.layerCounter = 2;
		this.fitView();
		this.touch(record);
	}

	clampSide(v) {
		return Math.max(MIN_SIDE, Math.min(MAX_SIDE, Math.round(Number(v) || 800)));
	}

	makeLayer(name) {
		return {
			id: newId(),
			name,
			visible: true,
			locked: false,
			opacity: 1,
			blend: 'source-over',
			canvas: makeCanvas(this.width, this.height)
		};
	}

	/** Zwischenpuffer passend zur Dokumentgröße anlegen */
	ensureBuffers() {
		const w = this.width;
		const h = this.height;
		for (const key of ['pcanvas', 'backup', 'scratch', 'scratch2', 'floatCanvas']) {
			if (!this[key]) this[key] = makeCanvas(w, h);
			else if (this[key].width !== w || this[key].height !== h) {
				this[key].width = w;
				this[key].height = h;
			}
		}
		this.pctx = this.pcanvas.getContext('2d');
		this.s2ctx = this.scratch2.getContext('2d', { willReadFrequently: true });
	}

	/* ================================================================== */
	/*  Ansicht (Zoom / Pan)                                               */
	/* ================================================================== */

	attachDisplay(canvas) {
		this.display = canvas;
	}

	setViewport(w, h, dpr) {
		this.vw = w;
		this.vh = h;
		this.dpr = Math.min(2, dpr || 1);
		if (this.display) {
			this.display.width = Math.max(1, Math.round(w * this.dpr));
			this.display.height = Math.max(1, Math.round(h * this.dpr));
		}
		if (!this.fitted && w > 0 && h > 0) this.fitView();
		this.requestRender();
	}

	fitView() {
		if (!this.vw || !this.vh) return;
		const pad = 56;
		const z = Math.min((this.vw - pad) / this.width, (this.vh - pad) / this.height, 8);
		this.setZoomCentered(Math.max(MIN_ZOOM, z));
		this.fitted = true;
	}

	setZoomCentered(z) {
		this.view.zoom = z;
		this.view.x = (this.vw - this.width * z) / 2;
		this.view.y = (this.vh - this.height * z) / 2;
		this.requestRender();
	}

	/** Zoom um einen Bildschirmpunkt (cx, cy) – der Punkt unter dem Zeiger bleibt stehen */
	zoomAt(factor, cx = this.vw / 2, cy = this.vh / 2) {
		const v = this.view;
		const nz = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom * factor));
		const k = nz / v.zoom;
		v.x = cx - (cx - v.x) * k;
		v.y = cy - (cy - v.y) * k;
		v.zoom = nz;
		this.requestRender();
	}

	zoomTo(z) {
		this.zoomAt(z / this.view.zoom);
	}

	panBy(dx, dy) {
		this.view.x += dx;
		this.view.y += dy;
		this.requestRender();
	}

	/* ================================================================== */
	/*  Rendering                                                          */
	/* ================================================================== */

	requestRender() {
		if (this.rafId || typeof requestAnimationFrame === 'undefined') return;
		this.rafId = requestAnimationFrame(() => {
			this.rafId = 0;
			this.render();
		});
	}

	/** Schachbrett-Muster in Bildschirmgröße (unabhängig vom Zoom) */
	getChecker(ctx) {
		const cs = getComputedStyle(document.documentElement);
		const a = cs.getPropertyValue('--checker-a').trim() || '#2b2f40';
		const b = cs.getPropertyValue('--checker-b').trim() || '#232738';
		const key = a + b;
		if (this.checkerKey !== key) {
			const t = makeCanvas(16, 16);
			const g = t.getContext('2d');
			g.fillStyle = a;
			g.fillRect(0, 0, 16, 16);
			g.fillStyle = b;
			g.fillRect(0, 0, 8, 8);
			g.fillRect(8, 8, 8, 8);
			this.checker = ctx.createPattern(t, 'repeat');
			this.checkerKey = key;
		}
		return this.checker;
	}

	render() {
		const c = this.display;
		if (!c || !this.layers.length) return;
		const ctx = c.getContext('2d');
		const { zoom, x, y } = this.view;
		const w = this.width;
		const h = this.height;

		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, c.width, c.height);
		ctx.scale(this.dpr, this.dpr);

		// Papier mit Schatten + Schachbrett für Transparenz
		ctx.save();
		ctx.shadowColor = 'rgba(0,0,0,0.45)';
		ctx.shadowBlur = 28;
		ctx.shadowOffsetY = 6;
		ctx.fillStyle = '#888';
		ctx.fillRect(x, y, w * zoom, h * zoom);
		ctx.restore();
		ctx.save();
		ctx.beginPath();
		ctx.rect(x, y, w * zoom, h * zoom);
		ctx.clip();
		ctx.fillStyle = this.getChecker(ctx);
		ctx.fillRect(x, y, w * zoom, h * zoom);
		ctx.restore();

		// Ebenen von unten nach oben
		ctx.save();
		ctx.translate(x, y);
		ctx.scale(zoom, zoom);
		ctx.imageSmoothingEnabled = zoom < 2.5; // stark vergrößert: Pixel sichtbar lassen
		ctx.imageSmoothingQuality = 'high';

		const st = this.stroke;
		const useFilter = this.filterActive && supportsCtxFilter();
		for (const L of this.layers) {
			if (!L.visible) continue;
			let src = L.canvas;
			const isActive = L.id === this.activeId;
			const isStroke = st && st.layerId === L.id;
			const isFilter = useFilter && isActive;
			const isLevels = this.levelsPreview && isActive;
			const isMove = this.moveDelta && L.id === this.editLayerId;
			const isXform = this.xform && isActive;
			if (isStroke || isFilter || isLevels || isMove || isXform) {
				const g = this.scratch.getContext('2d');
				g.save();
				g.setTransform(1, 0, 0, 1, 0, 0);
				g.globalAlpha = 1;
				g.globalCompositeOperation = 'source-over';
				g.clearRect(0, 0, w, h);
				if (isMove) {
					if (this.selMask) {
						// nur den Auswahlinhalt verschieben, der Rest bleibt stehen
						g.drawImage(L.canvas, 0, 0);
						g.globalCompositeOperation = 'destination-out';
						g.drawImage(this.selMask, 0, 0);
						g.globalCompositeOperation = 'source-over';
						g.drawImage(this.floatCanvas, this.moveDelta.dx, this.moveDelta.dy);
					} else g.drawImage(L.canvas, this.moveDelta.dx, this.moveDelta.dy);
				} else if (isXform) {
					this.drawTransformed(g, L.canvas, this.xform);
				} else {
					if (isFilter) g.filter = buildCssFilter(this.filterParams);
					g.drawImage(isLevels ? this.levelsPreview : L.canvas, 0, 0);
					g.filter = 'none';
				}
				if (isStroke) {
					g.globalCompositeOperation = st.op;
					g.globalAlpha = st.alpha;
					g.drawImage(this.selMask ? this.getClippedPreview() : this.pcanvas, 0, 0);
				}
				g.restore();
				src = this.scratch;
			}
			ctx.globalAlpha = L.opacity;
			ctx.globalCompositeOperation = L.blend;
			ctx.drawImage(src, 0, 0);
		}
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';

		// Raster
		if (this.showGrid && this.gridSize * zoom >= 6) {
			ctx.beginPath();
			for (let gx = this.gridSize; gx < w; gx += this.gridSize) {
				ctx.moveTo(gx, 0);
				ctx.lineTo(gx, h);
			}
			for (let gy = this.gridSize; gy < h; gy += this.gridSize) {
				ctx.moveTo(0, gy);
				ctx.lineTo(w, gy);
			}
			ctx.lineWidth = 1 / zoom;
			ctx.strokeStyle = 'rgba(128,128,160,0.35)';
			ctx.stroke();
		}

		this.drawSelection(ctx, zoom);

		// Spiegel-Hilfslinien
		if (this.symmetry !== 'off') {
			ctx.save();
			ctx.setLineDash([6 / zoom, 6 / zoom]);
			ctx.lineWidth = 1.5 / zoom;
			ctx.strokeStyle = 'rgba(53,208,186,0.9)';
			ctx.beginPath();
			if (this.symmetry === 'h' || this.symmetry === 'quad') {
				ctx.moveTo(w / 2, 0);
				ctx.lineTo(w / 2, h);
			}
			if (this.symmetry === 'v' || this.symmetry === 'quad') {
				ctx.moveTo(0, h / 2);
				ctx.lineTo(w, h / 2);
			}
			ctx.stroke();
			ctx.restore();
		}
		ctx.restore();

		// Rahmen um das Dokument
		ctx.save();
		ctx.strokeStyle = 'rgba(128,128,160,0.45)';
		ctx.lineWidth = 1;
		ctx.strokeRect(x - 0.5, y - 0.5, w * zoom + 1, h * zoom + 1);
		ctx.restore();

		// Pinsel-Ring (zeigt die tatsächliche Größe)
		const tool = TOOL_MAP[this.tool];
		if (tool?.ring && this.hover && this.prefs?.size) {
			const r = Math.max(1.5, (this.prefs.size / 2) * zoom);
			ctx.save();
			ctx.lineWidth = 1;
			ctx.strokeStyle = 'rgba(0,0,0,0.65)';
			ctx.beginPath();
			ctx.arc(this.hover.x, this.hover.y, r + 0.5, 0, Math.PI * 2);
			ctx.stroke();
			ctx.strokeStyle = 'rgba(255,255,255,0.9)';
			ctx.beginPath();
			ctx.arc(this.hover.x, this.hover.y, r - 0.5, 0, Math.PI * 2);
			ctx.stroke();
			ctx.restore();
		}
	}

	/* ================================================================== */
	/*  Werkzeuge                                                          */
	/* ================================================================== */

	setTool(id) {
		if (!TOOL_MAP[id] || id === this.tool) return;
		if (this.textEdit) this.commitText();
		this.tool = id;
		this.requestRender();
	}

	toolDown(e, p) {
		HANDLERS[this.tool]?.down?.(this, p, e);
	}
	toolMove(e, p) {
		HANDLERS[this.tool]?.move?.(this, p, e);
	}
	toolUp(e, p) {
		HANDLERS[this.tool]?.up?.(this, p, e);
	}

	/** Laufenden Strich/Zug abbrechen, ohne etwas zu übernehmen */
	cancelTool() {
		const st = this.stroke;
		if (st) {
			clearInterval(st.timer);
			this.clearPreview();
			this.stroke = null;
		}
		if (this.moveState) HANDLERS.move.cancel?.(this);
		this.selDrag = null;
		this.requestRender();
	}

	clearPreview() {
		if (!this.pctx) return;
		const r = this.dirtyRect;
		if (r) this.pctx.clearRect(Math.floor(r.x0) - 2, Math.floor(r.y0) - 2, Math.ceil(r.x1 - r.x0) + 6, Math.ceil(r.y1 - r.y0) + 6);
		else this.pctx.clearRect(0, 0, this.width, this.height);
		this.dirtyRect = null;
	}

	/** Prüft, ob auf die aktive Ebene gezeichnet werden darf */
	checkEditableLayer() {
		const L = this.layer;
		if (!L) {
			this.toast('Keine Ebene ausgewählt');
			return null;
		}
		if (!L.visible) {
			this.toast('Die Ebene ist ausgeblendet');
			return null;
		}
		if (L.locked) {
			this.toast('Die Ebene ist gesperrt');
			return null;
		}
		return L;
	}

	/** Spiegelpunkte für die Symmetrie-Funktion */
	symPoints(x, y) {
		const pts = [[x, y]];
		const m = this.symmetry;
		if (m === 'h' || m === 'quad') pts.push([this.width - x, y]);
		if (m === 'v' || m === 'quad') pts.push([x, this.height - y]);
		if (m === 'quad') pts.push([this.width - x, this.height - y]);
		return pts;
	}

	markDirty(x0, y0, x1, y1) {
		const r = this.dirtyRect;
		if (!r) this.dirtyRect = { x0, y0, x1, y1 };
		else {
			if (x0 < r.x0) r.x0 = x0;
			if (y0 < r.y0) r.y0 = y0;
			if (x1 > r.x1) r.x1 = x1;
			if (y1 > r.y1) r.y1 = y1;
		}
	}

	/** Sichert die Ebene für Undo, bevor sie verändert wird */
	beginEdit(layer) {
		this.ensureBuffers();
		const g = this.backup.getContext('2d');
		g.save();
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.globalCompositeOperation = 'copy';
		g.drawImage(layer.canvas, 0, 0);
		g.restore();
		this.editLayerId = layer.id;
	}

	/** Schließt eine Änderung ab und legt einen Verlaufseintrag an. rect = geänderter Bereich */
	commitEdit(label, rect, sel = null) {
		const L = this.getLayer(this.editLayerId);
		if (!L) return;
		const r = this.clampRect(rect ?? { x: 0, y: 0, w: this.width, h: this.height });
		if (!r) return;
		const before = this.backup.getContext('2d', { willReadFrequently: true }).getImageData(r.x, r.y, r.w, r.h);
		const after = L.canvas.getContext('2d', { willReadFrequently: true }).getImageData(r.x, r.y, r.w, r.h);
		const id = L.id;
		// sel = { before, after }: auch die Auswahl ändert sich (z. B. beim Verschieben)
		if (sel) this.setMask(sel.after);
		this.pushHistory(label, {
			undo: () => {
				this.putPixels(id, before, r);
				if (sel) this.setMask(sel.before);
			},
			redo: () => {
				this.putPixels(id, after, r);
				if (sel) this.setMask(sel.after);
			}
		});
		this.touch(false);
	}

	/** Auswahllinie (Marching Ants) und Vorschau der gerade gezogenen Auswahl zeichnen */
	drawSelection(ctx, zoom) {
		const ants = (a) => {
			ctx.lineWidth = 1.4 / zoom;
			ctx.setLineDash([]);
			ctx.strokeStyle = '#ffffff';
			a();
			ctx.setLineDash([4 / zoom, 4 / zoom]);
			ctx.lineDashOffset = -(this.ants * 0.5) / zoom;
			ctx.strokeStyle = '#000000';
			a();
			ctx.setLineDash([]);
		};
		if (this.selOutline) {
			ctx.save();
			const d = this.moveDelta;
			if (d) ctx.translate(d.dx, d.dy);
			ants(() => ctx.stroke(this.selOutline));
			ctx.restore();
		}
		const d = this.selDrag;
		if (d) {
			ctx.save();
			const x = Math.min(d.x0, d.x1);
			const y = Math.min(d.y0, d.y1);
			const w = Math.abs(d.x1 - d.x0);
			const h = Math.abs(d.y1 - d.y0);
			const shape = () => {
				ctx.beginPath();
				if (d.kind === 'select-rect') ctx.rect(x, y, w, h);
				else if (d.kind === 'select-ellipse') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
				else d.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
				if (d.kind !== 'lasso') ctx.closePath();
			};
			shape();
			ctx.fillStyle = 'rgba(124,108,255,0.12)';
			ctx.fill();
			ants(shape);
			ctx.restore();
		}
	}

	clampRect(r) {
		const x = Math.max(0, Math.floor(r.x));
		const y = Math.max(0, Math.floor(r.y));
		const w = Math.min(this.width, Math.ceil(r.x + r.w)) - x;
		const h = Math.min(this.height, Math.ceil(r.y + r.h)) - y;
		return w > 0 && h > 0 ? { x, y, w, h } : null;
	}

	putPixels(layerId, data, r) {
		const L = this.getLayer(layerId);
		if (L) L.canvas.getContext('2d').putImageData(data, r.x, r.y);
	}

	/** Einen Freihand-/Form-Strich beginnen */
	beginStroke(op) {
		const L = this.checkEditableLayer();
		if (!L) return false;
		if (this.stroke) this.cancelTool();
		this.ensureBuffers();
		this.beginEdit(L);
		const pf = this.prefs;
		this.dirtyRect = null;
		if (this.selMask) this.s2ctx.clearRect(0, 0, this.width, this.height);
		this.stroke = {
			layerId: L.id,
			op,
			alpha: pf.opacity ?? 1,
			color: op === 'destination-out' ? '#000000' : this.color,
			hardness: pf.hardness ?? 1,
			remain: 0
		};
		if (op !== 'destination-out') this.rememberColor(this.color);
		return true;
	}

	/** Strich ins Ebenen-Canvas übernehmen */
	endStroke(label) {
		const st = this.stroke;
		if (!st) return;
		clearInterval(st.timer);
		const L = this.getLayer(st.layerId);
		const d = this.dirtyRect;
		if (L && d) {
			const g = L.canvas.getContext('2d');
			g.save();
			g.globalCompositeOperation = st.op;
			g.globalAlpha = st.alpha;
			g.drawImage(this.selMask ? this.getClippedPreview() : this.pcanvas, 0, 0);
			g.restore();
			this.commitEdit(label, { x: d.x0 - 2, y: d.y0 - 2, w: d.x1 - d.x0 + 4, h: d.y1 - d.y0 + 4 });
		}
		this.clearPreview();
		this.stroke = null;
		this.requestRender();
	}

	/* ================================================================== */
	/*  Farben                                                             */
	/* ================================================================== */

	rememberColor(hex) {
		const h = hex.toLowerCase();
		if (this.recent[0] === h) return;
		this.recent = [h, ...this.recent.filter((c) => c !== h)].slice(0, 16);
		this.savePrefs();
	}

	swapColors() {
		[this.color, this.color2] = [this.color2, this.color];
		this.savePrefs();
	}

	setColor(hex, second = false) {
		if (second) this.color2 = hex;
		else this.color = hex;
		this.savePrefs();
	}

	/** Farbe des zusammengesetzten Bildes an einer Stelle */
	sampleColor(x, y) {
		x = Math.floor(x);
		y = Math.floor(y);
		if (x < 0 || y < 0 || x >= this.width || y >= this.height) return null;
		const c = makeCanvas(1, 1);
		const g = c.getContext('2d', { willReadFrequently: true });
		for (const L of this.layers) {
			if (!L.visible) continue;
			g.globalAlpha = L.opacity;
			g.globalCompositeOperation = L.blend;
			g.drawImage(L.canvas, -x, -y);
		}
		const d = g.getImageData(0, 0, 1, 1).data;
		return d[3] === 0 ? null : rgbToHex(d[0], d[1], d[2]);
	}

	pickColor(x, y, second = false) {
		const hex = this.sampleColor(x, y);
		if (hex) this.setColor(hex, second);
	}

	compositeImageData() {
		return this.flatten(1).getContext('2d').getImageData(0, 0, this.width, this.height);
	}

	savePrefs() {
		clearTimeout(this._prefsTimer);
		this._prefsTimer = setTimeout(() => {
			try {
				localStorage.setItem(
					'cs-prefs',
					JSON.stringify({
						color: this.color,
						color2: this.color2,
						recent: this.recent,
						prefsAll: $state.snapshot(this.prefsAll),
						showGrid: this.showGrid
					})
				);
			} catch {
				/* ignorieren */
			}
		}, 400);
	}

	setTheme(t) {
		this.theme = t;
		document.documentElement.dataset.theme = t;
		try {
			localStorage.setItem('cs-theme', t);
		} catch {
			/* ignorieren */
		}
		this.checkerKey = '';
		requestAnimationFrame(() => this.requestRender());
	}

	/* ================================================================== */
	/*  Text                                                               */
	/* ================================================================== */

	openText(x, y) {
		if (this.textEdit) this.commitText();
		this.textEdit = { x, y, value: '' };
	}

	cancelText() {
		this.textEdit = null;
	}

	commitText() {
		const te = this.textEdit;
		this.textEdit = null;
		if (!te || !te.value.trim()) return;
		const L = this.checkEditableLayer();
		if (!L) return;
		const pf = this.prefsAll.text;
		this.beginEdit(L);
		const lines = te.value.split('\n');
		const lh = pf.size * 1.25;
		let maxW = 0;
		// drawClipped begrenzt den Text auf eine eventuell vorhandene Auswahl
		this.drawClipped(L, (g) => {
			g.save();
			g.globalAlpha = pf.opacity;
			g.fillStyle = this.color;
			g.textBaseline = 'top';
			g.font = `${pf.italic ? 'italic ' : ''}${pf.bold ? '700' : '400'} ${pf.size}px ${pf.family}`;
			lines.forEach((line, i) => {
				g.fillText(line, te.x, te.y + i * lh);
				maxW = Math.max(maxW, g.measureText(line).width);
			});
			g.restore();
		});
		this.rememberColor(this.color);
		this.commitEdit('Text', { x: te.x - 4, y: te.y - 4, w: maxW + 8, h: lines.length * lh + 8 });
		this.requestRender();
	}

	/* ================================================================== */
	/*  Verlauf (Undo / Redo)                                              */
	/* ================================================================== */

	pushHistory(label, entry) {
		this.stack.length = this.pos; // alles hinter der aktuellen Position verwerfen
		this.stack.push({ label, ...entry });
		if (this.stack.length > MAX_HISTORY) this.stack.shift();
		this.pos = this.stack.length;
		this.syncHistory();
	}

	syncHistory() {
		this.hist = { labels: this.stack.map((e) => e.label), pos: this.pos };
	}

	undo() {
		if (this.stroke) return;
		if (this.textEdit) return this.cancelText();
		if (this.pos === 0) return;
		this.stack[--this.pos].undo();
		this.afterHistory();
	}

	redo() {
		if (this.stroke || this.pos >= this.stack.length) return;
		this.stack[this.pos++].redo();
		this.afterHistory();
	}

	jumpTo(index) {
		if (this.stroke) return;
		while (this.pos > index) this.stack[--this.pos].undo();
		while (this.pos < index) this.stack[this.pos++].redo();
		this.afterHistory();
	}

	afterHistory() {
		this.syncHistory();
		if (!this.getLayer(this.activeId) && this.layers.length) this.activeId = this.layers[this.layers.length - 1].id;
		this.touch(false);
	}

	/** Änderung vermerken: Vorschauen neu zeichnen, Autosave planen */
	touch(_record = true) {
		this.rev++;
		this.saveState = 'Nicht gesichert';
		this.scheduleAutosave();
		this.requestRender();
	}

	/* ================================================================== */
	/*  Ebenen                                                             */
	/* ================================================================== */

	getLayer(id) {
		return this.layers.find((l) => l.id === id) ?? null;
	}

	layerIndex(id) {
		return this.layers.findIndex((l) => l.id === id);
	}

	selectLayer(id) {
		if (this.textEdit) this.commitText();
		this.activeId = id;
		this.requestRender();
	}

	/** Neue Ebene über der aktiven. draw(ctx) zeichnet optional Inhalt hinein. */
	addLayer({ name, draw, label = 'Neue Ebene' } = {}) {
		const L = this.makeLayer(name ?? `Ebene ${++this.layerCounter}`);
		draw?.(L.canvas.getContext('2d'));
		const idx = this.layerIndex(this.activeId) + 1;
		const prevActive = this.activeId;
		this.layers.splice(idx, 0, L);
		this.activeId = L.id;
		const id = L.id;
		this.pushHistory(label, {
			undo: () => {
				const i = this.layerIndex(id);
				if (i >= 0) this.layers.splice(i, 1);
				this.activeId = this.getLayer(prevActive) ? prevActive : (this.layers.at(-1)?.id ?? '');
			},
			redo: () => {
				this.layers.splice(Math.min(idx, this.layers.length), 0, this.getLayer(id) ?? L);
				this.activeId = id;
			}
		});
		this.touch();
		return L;
	}

	deleteLayer(id = this.activeId) {
		if (this.layers.length <= 1) {
			this.toast('Die letzte Ebene kann nicht gelöscht werden');
			return;
		}
		const idx = this.layerIndex(id);
		if (idx < 0) return;
		const L = this.layers[idx];
		const wasActive = this.activeId === id;
		this.layers.splice(idx, 1);
		if (wasActive) this.activeId = this.layers[Math.max(0, idx - 1)].id;
		this.pushHistory('Ebene löschen', {
			undo: () => {
				this.layers.splice(Math.min(idx, this.layers.length), 0, L);
				if (wasActive) this.activeId = L.id;
			},
			redo: () => {
				const i = this.layerIndex(id);
				if (i >= 0) this.layers.splice(i, 1);
				if (this.activeId === id) this.activeId = this.layers[Math.max(0, Math.min(idx - 1, this.layers.length - 1))].id;
			}
		});
		this.touch();
	}

	duplicateLayer(id = this.activeId) {
		const src = this.getLayer(id);
		if (!src) return;
		const L = this.addLayer({
			name: `${src.name} Kopie`,
			label: 'Ebene duplizieren',
			draw: (g) => g.drawImage(src.canvas, 0, 0)
		});
		L.opacity = src.opacity;
		L.blend = src.blend;
	}

	moveLayer(id, dir) {
		const i = this.layerIndex(id);
		const j = i + dir;
		if (i < 0 || j < 0 || j >= this.layers.length) return;
		const swap = (a, b) => {
			const t = this.layers[a];
			this.layers[a] = this.layers[b];
			this.layers[b] = t;
		};
		swap(i, j);
		this.pushHistory('Ebene verschieben', { undo: () => swap(j, i), redo: () => swap(i, j) });
		this.touch();
	}

	mergeDown(id = this.activeId) {
		const i = this.layerIndex(id);
		if (i <= 0) {
			this.toast('Keine Ebene darunter');
			return;
		}
		const top = this.layers[i];
		const bottom = this.layers[i - 1];
		if (bottom.locked) return this.toast('Die untere Ebene ist gesperrt');
		const g = bottom.canvas.getContext('2d');
		const before = g.getImageData(0, 0, this.width, this.height);
		g.save();
		if (top.visible) {
			g.globalAlpha = top.opacity;
			g.globalCompositeOperation = top.blend;
			g.drawImage(top.canvas, 0, 0);
		}
		g.restore();
		const after = g.getImageData(0, 0, this.width, this.height);
		const full = { x: 0, y: 0, w: this.width, h: this.height };
		const bid = bottom.id;
		this.layers.splice(i, 1);
		this.activeId = bid;
		this.pushHistory('Ebenen vereinen', {
			undo: () => {
				this.putPixels(bid, before, full);
				this.layers.splice(i, 0, top);
				this.activeId = top.id;
			},
			redo: () => {
				this.putPixels(bid, after, full);
				const k = this.layerIndex(top.id);
				if (k >= 0) this.layers.splice(k, 1);
				this.activeId = bid;
			}
		});
		this.touch();
	}

	clearLayer(id = this.activeId) {
		const L = this.getLayer(id);
		if (!L) return;
		if (L.locked) return this.toast('Die Ebene ist gesperrt');
		this.beginEdit(L);
		L.canvas.getContext('2d').clearRect(0, 0, this.width, this.height);
		this.commitEdit('Ebene leeren');
	}

	flipLayer(axis, id = this.activeId) {
		const L = this.getLayer(id);
		if (!L) return;
		if (L.locked) return this.toast('Die Ebene ist gesperrt');
		this.beginEdit(L);
		const g = L.canvas.getContext('2d');
		g.save();
		g.globalCompositeOperation = 'copy';
		g.translate(axis === 'h' ? this.width : 0, axis === 'v' ? this.height : 0);
		g.scale(axis === 'h' ? -1 : 1, axis === 'v' ? -1 : 1);
		g.drawImage(this.backup, 0, 0);
		g.restore();
		this.commitEdit(axis === 'h' ? 'Horizontal spiegeln' : 'Vertikal spiegeln');
	}

	/** Eigenschaft einer Ebene ändern (mit Verlaufseintrag) */
	setLayerProp(id, key, value, label) {
		const L = this.getLayer(id);
		if (!L || L[key] === value) return;
		const old = L[key];
		L[key] = value;
		this.pushHistory(label ?? 'Ebene ändern', {
			undo: () => {
				const l = this.getLayer(id);
				if (l) l[key] = old;
			},
			redo: () => {
				const l = this.getLayer(id);
				if (l) l[key] = value;
			}
		});
		this.touch();
	}

	renameLayer(id, name) {
		const clean = name.trim().slice(0, 40);
		if (clean) this.setLayerProp(id, 'name', clean, 'Ebene umbenennen');
	}

	/* ================================================================== */
	/*  Filter & Effekte                                                   */
	/* ================================================================== */

	setFilterParam(id, value) {
		this.filterParams[id] = value;
		this.filterActive = true;
		this.requestRender();
	}

	setFilterParams(params) {
		this.filterParams = { ...defaultFilterParams(), ...params };
		this.filterActive = true;
		this.requestRender();
	}

	resetFilter() {
		this.filterParams = defaultFilterParams();
		this.filterActive = false;
		this.requestRender();
	}

	applyFilter() {
		const L = this.checkEditableLayer();
		if (!L) return;
		const css = buildCssFilter(this.filterParams);
		if (css === 'none') return;
		this.beginEdit(L);
		this.applyThroughMask(L, (g) => {
			g.filter = css;
			g.drawImage(this.backup, 0, 0);
			g.filter = 'none';
		});
		this.commitEdit('Filter anwenden', this.selectionRect());
		this.resetFilter();
	}

	applyEffect(effect, amount) {
		const L = this.checkEditableLayer();
		if (!L) return;
		this.beginEdit(L);
		this.applyThroughMask(L, (g) => {
			g.drawImage(this.backup, 0, 0);
			effect.run(g, this.width, this.height, amount);
		});
		this.commitEdit(effect.label, this.selectionRect());
	}

	/* ================================================================== */
	/*  Dokument: Größe ändern                                             */
	/* ================================================================== */

	/**
	 * mode 'canvas' = Zuschneiden/Erweitern (anchor bestimmt, wo der Inhalt bleibt)
	 * mode 'scale'  = Bild skalieren
	 * anchor = [ax, ay] mit Werten 0, 0.5, 1
	 */
	resizeDocument({ width, height, mode = 'canvas', anchor = [0.5, 0.5], offset = null }) {
		const nw = this.clampSide(width);
		const nh = this.clampSide(height);
		if (nw * nh > MAX_PIXELS) return this.toast('Das Bild wäre zu groß (max. 16 Megapixel)');
		if (nw === this.width && nh === this.height && !offset) return;
		this.cancelTool();
		this.clearSelectionSilently();
		const ow = this.width;
		const oh = this.height;
		const oldCanvases = this.layers.map((l) => l.canvas);
		const newCanvases = oldCanvases.map((old) => {
			const c = makeCanvas(nw, nh);
			const g = c.getContext('2d');
			g.imageSmoothingQuality = 'high';
			if (mode === 'scale') g.drawImage(old, 0, 0, nw, nh);
			else if (offset) g.drawImage(old, offset[0], offset[1]);
			else g.drawImage(old, Math.round((nw - ow) * anchor[0]), Math.round((nh - oh) * anchor[1]));
			return c;
		});
		const apply = (canvases, w, h) => {
			this.width = w;
			this.height = h;
			this.layers.forEach((l, i) => (l.canvas = canvases[i]));
			this.clearSelectionSilently();
			this.ensureBuffers();
			this.fitView();
		};
		apply(newCanvases, nw, nh);
		this.pushHistory(offset ? 'Zuschneiden' : mode === 'scale' ? 'Bild skalieren' : 'Arbeitsfläche ändern', {
			undo: () => apply(oldCanvases, ow, oh),
			redo: () => apply(newCanvases, nw, nh)
		});
		this.touch();
	}

	/* ================================================================== */
	/*  Import / Export                                                    */
	/* ================================================================== */

	/** Bilddatei als neue Ebene einfügen (wird bei Bedarf eingepasst) */
	async importImage(file, name) {
		try {
			const bmp = await toBitmap(file);
			const sw = bmp.width;
			const sh = bmp.height;
			const k = Math.min(1, this.width / sw, this.height / sh);
			const dw = Math.round(sw * k);
			const dh = Math.round(sh * k);
			this.addLayer({
				name: sanitizeFilename(name ?? file.name ?? 'Bild').replace(/\.[a-z0-9]+$/i, '') || 'Bild',
				label: 'Bild einfügen',
				draw: (g) => {
					g.imageSmoothingQuality = 'high';
					g.drawImage(bmp, Math.round((this.width - dw) / 2), Math.round((this.height - dh) / 2), dw, dh);
				}
			});
			this.toast('Bild als neue Ebene eingefügt');
		} catch {
			this.toast('Das Bild konnte nicht gelesen werden');
		}
	}

	/** Alle sichtbaren Ebenen zu einem Canvas zusammenfügen */
	flatten(scale = 1, bg = null) {
		const w = Math.max(1, Math.round(this.width * scale));
		const h = Math.max(1, Math.round(this.height * scale));
		const c = makeCanvas(w, h);
		const g = c.getContext('2d', { willReadFrequently: true });
		if (bg) {
			g.fillStyle = bg;
			g.fillRect(0, 0, w, h);
		}
		g.imageSmoothingQuality = 'high';
		for (const L of this.layers) {
			if (!L.visible) continue;
			g.globalAlpha = L.opacity;
			g.globalCompositeOperation = L.blend;
			g.drawImage(L.canvas, 0, 0, w, h);
		}
		return c;
	}

	async exportBlob({ format = 'png', scale = 1, quality = 0.92, bg = null }) {
		const type = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' }[format] ?? 'image/png';
		const background = format === 'jpeg' ? (bg ?? '#ffffff') : bg;
		const canvas = this.flatten(scale, background);
		return canvasToBlob(canvas, type, quality);
	}

	async exportImage(opts) {
		this.busy = true;
		try {
			const blob = await this.exportBlob(opts);
			const ext = opts.format === 'jpeg' ? 'jpg' : opts.format;
			downloadBlob(blob, `${sanitizeFilename(this.docName)}.${ext}`);
			this.toast(`Exportiert als ${ext.toUpperCase()}`);
		} catch {
			this.toast('Export fehlgeschlagen');
		} finally {
			this.busy = false;
		}
	}

	async copyToClipboard() {
		try {
			const blob = await this.exportBlob({ format: 'png' });
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
			this.toast('In die Zwischenablage kopiert');
		} catch {
			this.toast('Zwischenablage nicht verfügbar – bitte exportieren');
		}
	}

	/* ================================================================== */
	/*  Projekt speichern / laden / Autosave                               */
	/* ================================================================== */

	async serialize(asDataUrl = false) {
		const layers = [];
		for (const L of this.layers) {
			const entry = { id: L.id, name: L.name, visible: L.visible, locked: L.locked, opacity: L.opacity, blend: L.blend };
			if (asDataUrl) entry.dataUrl = L.canvas.toDataURL('image/png');
			else entry.blob = await canvasToBlob(L.canvas);
			layers.push(entry);
		}
		return { format: 'canvas-studio', v: 1, name: this.docName, width: this.width, height: this.height, activeId: this.activeId, layers };
	}

	async restore(data) {
		if (!data?.layers?.length) throw new Error('Leeres Projekt');
		const w = this.clampSide(data.width);
		const h = this.clampSide(data.height);
		const layers = [];
		for (const l of data.layers) {
			const bmp = await toBitmap(l.blob ?? l.dataUrl);
			const c = makeCanvas(w, h);
			c.getContext('2d').drawImage(bmp, 0, 0);
			layers.push({
				id: newId(),
				name: String(l.name ?? 'Ebene').slice(0, 40),
				visible: l.visible !== false,
				locked: !!l.locked,
				opacity: Math.max(0, Math.min(1, Number(l.opacity ?? 1))),
				blend: BLEND_MODES.some(([v]) => v === l.blend) ? l.blend : 'source-over',
				canvas: c
			});
		}
		this.cancelTool();
		this.textEdit = null;
		this.width = w;
		this.height = h;
		this.docName = String(data.name ?? 'Unbenannt').slice(0, 80);
		this.layers = layers;
		this.clearSelectionSilently();
		const oldIndex = data.layers.findIndex((l) => l.id === data.activeId);
		this.activeId = (layers[oldIndex] ?? layers.at(-1)).id;
		this.layerCounter = layers.length + 1;
		this.stack = [];
		this.pos = 0;
		this.syncHistory();
		this.ensureBuffers();
		this.fitView();
		this.touch();
	}

	async saveProject() {
		this.busy = true;
		try {
			const data = await this.serialize(true);
			const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
			downloadBlob(blob, `${sanitizeFilename(this.docName)}.canvasstudio`);
			this.toast('Projekt gespeichert');
		} finally {
			this.busy = false;
		}
	}

	async loadProject(file) {
		this.busy = true;
		try {
			const data = JSON.parse(await file.text());
			if (data.format !== 'canvas-studio') throw new Error('Kein Canvas-Studio-Projekt');
			await this.restore(data);
			this.toast('Projekt geladen');
		} catch {
			this.toast('Die Datei ist kein gültiges Projekt');
		} finally {
			this.busy = false;
		}
	}

	scheduleAutosave() {
		clearTimeout(this.saveTimer);
		this.saveTimer = setTimeout(() => this.autosave(), 1500);
	}

	async autosave() {
		if (this.stroke || this.replaying) return this.scheduleAutosave();
		try {
			await idbSet('autosave', await this.serialize(false));
			const t = new Date().toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
			this.saveState = `Automatisch gesichert · ${t}`;
		} catch {
			this.saveState = 'Autosave nicht möglich';
		}
	}

	async clearAutosave() {
		try {
			await idbDelete('autosave');
		} catch {
			/* ignorieren */
		}
	}

	/* ================================================================== */
	/*  Meldungen                                                          */
	/* ================================================================== */

	toast(msg) {
		this.toastMsg = msg;
		clearTimeout(this.toastTimer);
		this.toastTimer = setTimeout(() => (this.toastMsg = null), 2600);
	}
}

// Auswahl- und Anpassungs-Methoden an die Klasse hängen (siehe selection.js und adjust.js)
Object.assign(Studio.prototype, selectionMethods, adjustMethods);

export const studio = new Studio();

// Hilfsexport für Komponenten, die nur Farben umrechnen wollen
export { hexToRgb };
