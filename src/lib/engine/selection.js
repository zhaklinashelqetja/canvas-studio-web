// Auswahl-System: Maske (Alpha-Canvas) + Umriss (Marching Ants) + Operationen.
//
// Eine Auswahl ist ein Canvas in Dokumentgröße: weiß/deckend = ausgewählt, transparent = nicht.
// Weiche Kanten sind einfach Zwischenwerte im Alpha-Kanal. Alle Werkzeuge werden über
// "destination-in" mit dieser Maske auf die Auswahl begrenzt.

import { floodMask } from './fill.js';
import { canvasToBlob } from './storage.js';

const makeCanvas = (w, h) => {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return c;
};

/**
 * Untersucht eine Maske: Begrenzungsrahmen + Umriss als Path2D.
 * Der Umriss entsteht aus den Pixelkanten zwischen "ausgewählt" und "nicht ausgewählt",
 * benachbarte Kanten werden zu langen Linien zusammengefasst.
 */
export function analyzeMask(canvas) {
	const w = canvas.width;
	const h = canvas.height;
	const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
	const a = new Uint8Array(w * h);
	let minX = w;
	let minY = h;
	let maxX = -1;
	let maxY = -1;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (d[(y * w + x) * 4 + 3] > 127) {
				a[y * w + x] = 1;
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
	}
	if (maxX < 0) return null;

	const get = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]);
	const path = new Path2D();

	// waagerechte Kanten (zwischen Zeile y-1 und y)
	for (let y = minY; y <= maxY + 1; y++) {
		let start = -1;
		for (let x = minX; x <= maxX + 1; x++) {
			const edge = x <= maxX && get(x, y - 1) !== get(x, y);
			if (edge && start < 0) start = x;
			else if (!edge && start >= 0) {
				path.moveTo(start, y);
				path.lineTo(x, y);
				start = -1;
			}
		}
	}
	// senkrechte Kanten (zwischen Spalte x-1 und x)
	const vStart = new Int32Array(maxX - minX + 2).fill(-1);
	for (let y = minY; y <= maxY + 1; y++) {
		for (let x = minX; x <= maxX + 1; x++) {
			const edge = y <= maxY && get(x - 1, y) !== get(x, y);
			const k = x - minX;
			if (edge && vStart[k] < 0) vStart[k] = y;
			else if (!edge && vStart[k] >= 0) {
				path.moveTo(x, vStart[k]);
				path.lineTo(x, y);
				vStart[k] = -1;
			}
		}
	}
	return { path, bounds: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } };
}

/** Auswahl-Methoden – werden an die Studio-Klasse angehängt (this = Studio) */
export const selectionMethods = {
	clearSelectionSilently() {
		this.selMask = null;
		this.selOutline = null;
		this.selDrag = null;
		this.hasSelection = false;
		this.selBounds = null;
	},

	/** Maske setzen (oder mit null aufheben) und Umriss berechnen */
	setMask(canvas) {
		const info = canvas ? analyzeMask(canvas) : null;
		if (!info) this.clearSelectionSilently();
		else {
			this.selMask = canvas;
			this.selOutline = info.path;
			this.selBounds = info.bounds;
			this.hasSelection = true;
		}
		this.requestRender();
	},

	/** Auswahl ändern und in den Verlauf schreiben */
	commitSelection(newMask, label = 'Auswahl') {
		const before = this.selMask;
		this.setMask(newMask);
		const after = this.selMask;
		if (before === after) return;
		this.pushHistory(label, { undo: () => this.setMask(before), redo: () => this.setMask(after) });
	},

	/** Neue Form mit bestehender Auswahl verrechnen: replace | add | sub | int */
	combineMask(shape, mode = 'replace') {
		const cur = this.selMask;
		if (!cur || mode === 'replace') return mode === 'sub' ? null : shape;
		const out = makeCanvas(this.width, this.height);
		const g = out.getContext('2d');
		g.drawImage(cur, 0, 0);
		if (mode === 'add') g.drawImage(shape, 0, 0);
		else if (mode === 'sub') {
			g.globalCompositeOperation = 'destination-out';
			g.drawImage(shape, 0, 0);
		} else {
			g.globalCompositeOperation = 'destination-in';
			g.drawImage(shape, 0, 0);
		}
		return out;
	},

	/** Aus einer gezogenen Form (Rechteck, Ellipse, Lasso) eine Auswahl machen */
	selectFromDrag(d, mode) {
		const c = makeCanvas(this.width, this.height);
		const g = c.getContext('2d');
		g.fillStyle = '#fff';
		const x = Math.min(d.x0, d.x1);
		const y = Math.min(d.y0, d.y1);
		const w = Math.abs(d.x1 - d.x0);
		const h = Math.abs(d.y1 - d.y0);
		if (d.kind === 'select-rect') {
			g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
		} else if (d.kind === 'select-ellipse') {
			g.beginPath();
			g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
			g.fill();
		} else {
			g.beginPath();
			d.pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
			g.closePath();
			g.fill();
		}
		const tiny = d.kind === 'lasso' ? d.pts.length < 3 : w < 1 || h < 1;
		if (tiny) {
			if (mode === 'replace') this.commitSelection(null, 'Auswahl aufheben');
			return;
		}
		this.commitSelection(this.combineMask(c, mode), 'Auswahl');
	},

	/** Zauberstab: ähnliche, zusammenhängende Farbfläche auswählen */
	selectWand(x, y, mode) {
		x = Math.floor(x);
		y = Math.floor(y);
		if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
		const L = this.layer;
		if (!L) return;
		const pf = this.prefsAll['wand'];
		const src = pf.sampleAll ? this.compositeImageData() : L.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, this.width, this.height);
		const res = floodMask(src, x, y, pf.tolerance, 0);
		if (!res) return;
		const img = new ImageData(this.width, this.height);
		for (let yy = res.y; yy < res.y + res.h; yy++) {
			for (let xx = res.x; xx < res.x + res.w; xx++) {
				if (res.mask[yy * res.width + xx]) img.data[(yy * this.width + xx) * 4 + 3] = 255;
			}
		}
		const c = makeCanvas(this.width, this.height);
		c.getContext('2d').putImageData(img, 0, 0);
		this.commitSelection(this.combineMask(c, mode), 'Zauberstab');
	},

	selectAll() {
		const c = makeCanvas(this.width, this.height);
		const g = c.getContext('2d');
		g.fillStyle = '#fff';
		g.fillRect(0, 0, this.width, this.height);
		this.commitSelection(c, 'Alles auswählen');
	},

	deselect() {
		if (this.selMask) this.commitSelection(null, 'Auswahl aufheben');
	},

	invertSelection() {
		const c = makeCanvas(this.width, this.height);
		const g = c.getContext('2d');
		g.fillStyle = '#fff';
		g.fillRect(0, 0, this.width, this.height);
		if (this.selMask) {
			g.globalCompositeOperation = 'destination-out';
			g.drawImage(this.selMask, 0, 0);
		}
		this.commitSelection(c, 'Auswahl umkehren');
	},

	/** Weiche Kante: Maske weichzeichnen */
	featherSelection(radius) {
		if (!this.selMask || radius <= 0) return;
		if (!('filter' in CanvasRenderingContext2D.prototype)) return this.toast('Dein Browser unterstützt keine weichen Kanten');
		const c = makeCanvas(this.width, this.height);
		const g = c.getContext('2d');
		g.filter = `blur(${radius}px)`;
		g.drawImage(this.selMask, 0, 0);
		this.commitSelection(c, 'Weiche Kante');
	},

	/** Auswahl um n Pixel vergrößern (n > 0) oder verkleinern (n < 0) */
	growSelection(n) {
		if (!this.selMask || !n) return;
		const c = makeCanvas(this.width, this.height);
		const g = c.getContext('2d');
		const steps = Math.max(8, Math.ceil(Math.abs(n) * 6));
		const grow = n > 0;
		if (!grow) {
			// Verkleinern = Umkehrung wachsen lassen: Rand der Außenfläche verschieben
			g.drawImage(this.selMask, 0, 0);
			g.globalCompositeOperation = 'destination-out';
			const inv = makeCanvas(this.width, this.height);
			const ig = inv.getContext('2d');
			ig.fillStyle = '#fff';
			ig.fillRect(0, 0, this.width, this.height);
			ig.globalCompositeOperation = 'destination-out';
			ig.drawImage(this.selMask, 0, 0);
			for (let i = 0; i < steps; i++) {
				const a = (i / steps) * Math.PI * 2;
				g.drawImage(inv, Math.cos(a) * -n, Math.sin(a) * -n);
			}
		} else {
			g.drawImage(this.selMask, 0, 0);
			for (let i = 0; i < steps; i++) {
				const a = (i / steps) * Math.PI * 2;
				g.drawImage(this.selMask, Math.cos(a) * n, Math.sin(a) * n);
			}
		}
		this.commitSelection(c, grow ? 'Auswahl erweitern' : 'Auswahl verkleinern');
	},

	/* ---------- Pixel-Operationen mit Auswahl ---------- */

	/** Zeichnet mit fn auf die Ebene – begrenzt auf die Auswahl (falls vorhanden) */
	drawClipped(L, fn) {
		const g = L.canvas.getContext('2d');
		if (!this.selMask) return fn(g);
		const t = this.s2ctx;
		t.save();
		t.setTransform(1, 0, 0, 1, 0, 0);
		t.clearRect(0, 0, this.width, this.height);
		fn(t);
		t.globalCompositeOperation = 'destination-in';
		t.drawImage(this.selMask, 0, 0);
		t.restore();
		g.drawImage(this.scratch2, 0, 0);
	},

	/**
	 * Ersetzt den Ebeneninhalt durch das Ergebnis von produce(g) – aber nur innerhalb der Auswahl.
	 * produce bekommt einen leeren Kontext und zeichnet das fertige Ergebnis (meist aus this.backup).
	 */
	applyThroughMask(L, produce) {
		const g = L.canvas.getContext('2d');
		const w = this.width;
		const h = this.height;
		if (!this.selMask) {
			g.save();
			g.setTransform(1, 0, 0, 1, 0, 0);
			g.globalAlpha = 1;
			g.globalCompositeOperation = 'source-over';
			g.clearRect(0, 0, w, h);
			produce(g);
			g.restore();
			return;
		}
		const t = this.s2ctx;
		t.save();
		t.setTransform(1, 0, 0, 1, 0, 0);
		t.globalAlpha = 1;
		t.globalCompositeOperation = 'source-over';
		t.clearRect(0, 0, w, h);
		produce(t);
		t.globalCompositeOperation = 'destination-in';
		t.drawImage(this.selMask, 0, 0);
		t.restore();
		g.save();
		g.globalCompositeOperation = 'destination-out';
		g.drawImage(this.selMask, 0, 0);
		g.globalCompositeOperation = 'source-over';
		g.drawImage(this.scratch2, 0, 0);
		g.restore();
	},

	/** Strich-Vorschau auf die Auswahl begrenzen (nur der geänderte Bereich wird bearbeitet) */
	getClippedPreview() {
		const t = this.s2ctx;
		const r = this.dirtyRect;
		const x = r ? Math.max(0, Math.floor(r.x0) - 2) : 0;
		const y = r ? Math.max(0, Math.floor(r.y0) - 2) : 0;
		const w = r ? Math.min(this.width - x, Math.ceil(r.x1 - r.x0) + 6) : this.width;
		const h = r ? Math.min(this.height - y, Math.ceil(r.y1 - r.y0) + 6) : this.height;
		if (w <= 0 || h <= 0) return this.scratch2;
		t.save();
		t.setTransform(1, 0, 0, 1, 0, 0);
		t.globalCompositeOperation = 'source-over';
		t.clearRect(x, y, w, h);
		t.drawImage(this.pcanvas, x, y, w, h, x, y, w, h);
		t.globalCompositeOperation = 'destination-in';
		t.drawImage(this.selMask, x, y, w, h, x, y, w, h);
		t.restore();
		return this.scratch2;
	},

	selectionRect() {
		return this.selMask ? this.selBounds : undefined;
	},

	deleteSelection() {
		if (!this.selMask) return this.clearLayer();
		const L = this.checkEditableLayer();
		if (!L) return;
		this.beginEdit(L);
		const g = L.canvas.getContext('2d');
		g.save();
		g.globalCompositeOperation = 'destination-out';
		g.drawImage(this.selMask, 0, 0);
		g.restore();
		this.commitEdit('Auswahl löschen', this.selBounds);
	},

	fillSelection(hex = this.color) {
		const L = this.checkEditableLayer();
		if (!L) return;
		this.beginEdit(L);
		const bounds = this.selMask ? this.selBounds : undefined;
		this.drawClipped(L, (g) => {
			g.fillStyle = hex;
			g.fillRect(0, 0, this.width, this.height);
		});
		this.rememberColor(hex);
		this.commitEdit(this.selMask ? 'Auswahl füllen' : 'Ebene füllen', bounds);
	},

	strokeSelection(width = 3, hex = this.color) {
		if (!this.selMask) return this.toast('Zuerst etwas auswählen');
		const L = this.checkEditableLayer();
		if (!L) return;
		this.beginEdit(L);
		const g = L.canvas.getContext('2d');
		g.save();
		g.lineWidth = width;
		g.strokeStyle = hex;
		g.lineJoin = 'miter';
		g.stroke(this.selOutline);
		g.restore();
		const b = this.selBounds;
		const p = width + 2;
		this.commitEdit('Auswahl umranden', { x: b.x - p, y: b.y - p, w: b.w + p * 2, h: b.h + p * 2 });
	},

	/** Ausgewählte Pixel der aktiven Ebene in die interne Zwischenablage kopieren */
	async copySelection() {
		const L = this.layer;
		if (!L) return;
		const b = this.selMask ? this.selBounds : { x: 0, y: 0, w: this.width, h: this.height };
		const c = makeCanvas(b.w, b.h);
		const g = c.getContext('2d');
		g.drawImage(L.canvas, -b.x, -b.y);
		if (this.selMask) {
			g.globalCompositeOperation = 'destination-in';
			g.drawImage(this.selMask, -b.x, -b.y);
		}
		this.clip = { canvas: c, x: b.x, y: b.y };
		this.toast(this.selMask ? 'Auswahl kopiert' : 'Ebene kopiert');
		try {
			const blob = await canvasToBlob(c);
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
		} catch {
			/* Systemzwischenablage nicht verfügbar – die interne funktioniert trotzdem */
		}
	},

	async cutSelection() {
		await this.copySelection();
		this.deleteSelection();
	},

	/** Interne Zwischenablage als neue Ebene einfügen */
	pasteClip() {
		if (!this.clip) return false;
		const { canvas, x, y } = this.clip;
		this.addLayer({ name: 'Eingefügt', label: 'Einfügen', draw: (g) => g.drawImage(canvas, x, y) });
		return true;
	},

	/** Dokument auf den Auswahlrahmen zuschneiden */
	cropToSelection() {
		const b = this.selBounds;
		if (!this.selMask || !b) return this.toast('Zuerst etwas auswählen');
		this.resizeDocument({ width: b.w, height: b.h, mode: 'canvas', offset: [-b.x, -b.y] });
	},

	/* ---------- Verschieben (mit oder ohne Auswahl) ---------- */

	/** Ausgewählte Pixel aus dem Backup herausheben (für Verschieben) */
	liftFloat() {
		if (!this.selMask) return;
		const g = this.floatCanvas.getContext('2d');
		g.save();
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.globalCompositeOperation = 'copy';
		g.drawImage(this.backup, 0, 0);
		g.globalCompositeOperation = 'destination-in';
		g.drawImage(this.selMask, 0, 0);
		g.restore();
	},

	finishMove(dx, dy, label = 'Verschieben') {
		const L = this.getLayer(this.editLayerId);
		if (!L) return;
		const w = this.width;
		const h = this.height;
		const g = L.canvas.getContext('2d');
		let sel = null;
		g.save();
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.globalAlpha = 1;
		g.globalCompositeOperation = 'source-over';
		g.clearRect(0, 0, w, h);
		if (this.selMask) {
			g.drawImage(this.backup, 0, 0);
			g.globalCompositeOperation = 'destination-out';
			g.drawImage(this.selMask, 0, 0);
			g.globalCompositeOperation = 'source-over';
			g.drawImage(this.floatCanvas, dx, dy);
			const m = makeCanvas(w, h);
			m.getContext('2d').drawImage(this.selMask, dx, dy);
			sel = { before: this.selMask, after: m };
		} else {
			g.drawImage(this.backup, dx, dy);
		}
		g.restore();
		this.commitEdit(label, null, sel);
	},

	/** Pfeiltasten: Inhalt (oder Auswahlinhalt) um dx/dy Pixel verschieben */
	nudge(dx, dy) {
		const L = this.checkEditableLayer();
		if (!L) return;
		this.beginEdit(L);
		this.liftFloat();
		this.finishMove(dx, dy);
	}
};
