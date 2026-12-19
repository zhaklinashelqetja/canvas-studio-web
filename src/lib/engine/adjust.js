// Anpassungen: Tonwertkorrektur, Ebeneneffekte, Transformieren, Arbeitsfläche drehen, Zeitraffer.
// Wie selection.js: Methoden werden an die Studio-Klasse angehängt (this = Studio).

import { applyLut, autoLevels, buildLut, histogramOf } from './filters.js';
import { downloadBlob, sanitizeFilename } from './storage.js';
import { hexToRgba } from '../color.js';

const makeCanvas = (w, h) => {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return c;
};

/** Begrenzungsrahmen aller nicht-transparenten Pixel (oder null, wenn die Ebene leer ist) */
function contentBounds(canvas) {
	const w = canvas.width;
	const h = canvas.height;
	const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
	let minX = w;
	let minY = h;
	let maxX = -1;
	let maxY = -1;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (d[(y * w + x) * 4 + 3] > 0) {
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
	}
	return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export const adjustMethods = {
	/* ================================================================== */
	/*  Tonwertkorrektur                                                   */
	/* ================================================================== */

	levelsChanged() {
		const lv = this.levels;
		return lv.black !== 0 || lv.white !== 255 || Math.abs(lv.gamma - 1) > 0.001;
	},

	/** Histogramm der aktiven Ebene */
	layerHistogram() {
		const L = this.layer;
		if (!L) return null;
		return histogramOf(L.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, this.width, this.height));
	},

	/** Live-Vorschau der Tonwerte (auf einen Frame gebündelt) */
	updateLevels() {
		if (this.lvRaf) return;
		this.lvRaf = requestAnimationFrame(() => {
			this.lvRaf = 0;
			const L = this.layer;
			if (!L || !this.levelsChanged()) {
				this.levelsPreview = null;
				return this.requestRender();
			}
			const key = `${L.id}:${this.rev}`;
			if (this.lvKey !== key) {
				this.lvSrc = L.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, this.width, this.height);
				this.lvKey = key;
			}
			const out = new ImageData(new Uint8ClampedArray(this.lvSrc.data), this.width, this.height);
			applyLut(out, buildLut(this.levels));
			if (!this.lvCanvas || this.lvCanvas.width !== this.width || this.lvCanvas.height !== this.height) this.lvCanvas = makeCanvas(this.width, this.height);
			this.lvCanvas.getContext('2d').putImageData(out, 0, 0);
			this.levelsPreview = this.lvCanvas;
			this.requestRender();
		});
	},

	setLevel(key, value) {
		this.levels[key] = value;
		this.updateLevels();
	},

	resetLevels() {
		this.levels.black = 0;
		this.levels.gamma = 1;
		this.levels.white = 255;
		this.levelsPreview = null;
		this.lvKey = '';
		this.requestRender();
	},

	autoLevelsRun() {
		const hist = this.layerHistogram();
		if (!hist) return;
		Object.assign(this.levels, autoLevels(hist.l));
		this.updateLevels();
	},

	applyLevels() {
		const L = this.checkEditableLayer();
		if (!L || !this.levelsChanged()) return;
		const lut = buildLut(this.levels);
		this.beginEdit(L);
		this.applyThroughMask(L, (g) => {
			g.drawImage(this.backup, 0, 0);
			const img = g.getImageData(0, 0, this.width, this.height);
			applyLut(img, lut);
			g.putImageData(img, 0, 0);
		});
		this.commitEdit('Tonwertkorrektur', this.selectionRect());
		this.resetLevels();
	},

	/* ================================================================== */
	/*  Ebeneneffekte: Schlagschatten, Leuchten, Kontur                    */
	/* ================================================================== */

	applyLayerFx({ type, color, size, distance, angle, opacity }) {
		const L = this.checkEditableLayer();
		if (!L) return;
		this.beginEdit(L);
		const rgba = hexToRgba(color, opacity);
		const BIG = 20000; // Trick: Bild weit außerhalb zeichnen, nur der Schatten bleibt sichtbar

		/** Zeichnet nur den Schatten der Ebene */
		const shadowOnly = (g, blur, ox, oy, passes = 1) => {
			g.save();
			g.shadowColor = rgba;
			g.shadowBlur = blur;
			g.shadowOffsetX = ox + BIG;
			g.shadowOffsetY = oy;
			for (let i = 0; i < passes; i++) g.drawImage(this.backup, -BIG, 0);
			g.restore();
		};

		this.applyThroughMask(L, (g) => {
			if (type === 'shadow') {
				const a = (angle * Math.PI) / 180;
				shadowOnly(g, size, Math.cos(a) * distance, Math.sin(a) * distance);
			} else if (type === 'glow') {
				shadowOnly(g, size * 2, 0, 0, 2);
			} else {
				// Kontur: einfarbige Silhouette ringförmig versetzt mehrfach zeichnen
				const fc = this.floatCanvas.getContext('2d');
				fc.save();
				fc.setTransform(1, 0, 0, 1, 0, 0);
				fc.globalCompositeOperation = 'copy';
				fc.drawImage(this.backup, 0, 0);
				fc.globalCompositeOperation = 'source-in';
				fc.fillStyle = color;
				fc.fillRect(0, 0, this.width, this.height);
				fc.restore();
				const sc = this.scratch.getContext('2d');
				sc.save();
				sc.setTransform(1, 0, 0, 1, 0, 0);
				sc.globalAlpha = 1;
				sc.globalCompositeOperation = 'source-over';
				sc.clearRect(0, 0, this.width, this.height);
				const n = Math.max(24, Math.ceil(size * 5));
				for (const f of [1 / 3, 2 / 3, 1]) {
					for (let i = 0; i < n; i++) {
						const a = (i / n) * Math.PI * 2;
						sc.drawImage(this.floatCanvas, Math.cos(a) * size * f, Math.sin(a) * size * f);
					}
				}
				sc.restore();
				g.save();
				g.globalAlpha = opacity;
				g.drawImage(this.scratch, 0, 0);
				g.restore();
			}
			g.drawImage(this.backup, 0, 0); // Original obenauf
		});
		const pad = Math.ceil(size * 2 + distance + 4);
		const b = this.selectionRect();
		this.commitEdit(type === 'shadow' ? 'Schlagschatten' : type === 'glow' ? 'Leuchten' : 'Kontur', b ? { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 } : undefined);
	},

	/* ================================================================== */
	/*  Transformieren (Drehen, Skalieren, Spiegeln, Versatz)              */
	/* ================================================================== */

	/** Bereitet die Transformation vor. Rückgabe false, wenn die Ebene nicht bearbeitbar ist. */
	openTransform() {
		const L = this.checkEditableLayer();
		if (!L) return false;
		this.ensureBuffers();
		let pivot;
		if (this.selMask) {
			const b = this.selBounds;
			pivot = [b.x + b.w / 2, b.y + b.h / 2];
			// Auswahlinhalt in den Float-Puffer heben
			const g = this.floatCanvas.getContext('2d');
			g.save();
			g.setTransform(1, 0, 0, 1, 0, 0);
			g.globalCompositeOperation = 'copy';
			g.drawImage(L.canvas, 0, 0);
			g.globalCompositeOperation = 'destination-in';
			g.drawImage(this.selMask, 0, 0);
			g.restore();
		} else {
			const b = contentBounds(L.canvas);
			pivot = b ? [b.x + b.w / 2, b.y + b.h / 2] : [this.width / 2, this.height / 2];
		}
		this.xform = { sx: 100, sy: 100, lock: true, rot: 0, fx: false, fy: false, dx: 0, dy: 0, px: pivot[0], py: pivot[1] };
		this.requestRender();
		return true;
	},

	closeTransform() {
		this.xform = null;
		this.requestRender();
	},

	/** Zeichnet src mit der Transformationsmatrix auf g */
	drawMatrix(g, src, xf) {
		g.save();
		g.imageSmoothingQuality = 'high';
		g.translate(xf.px + xf.dx, xf.py + xf.dy);
		g.rotate((xf.rot * Math.PI) / 180);
		g.scale((xf.sx / 100) * (xf.fx ? -1 : 1), (xf.sy / 100) * (xf.fy ? -1 : 1));
		g.translate(-xf.px, -xf.py);
		g.drawImage(src, 0, 0);
		g.restore();
	},

	/** Ebene (oder nur den Auswahlinhalt) transformiert auf g zeichnen */
	drawTransformed(g, src, xf) {
		if (this.selMask) {
			g.drawImage(src, 0, 0);
			g.save();
			g.globalCompositeOperation = 'destination-out';
			g.drawImage(this.selMask, 0, 0);
			g.restore();
			this.drawMatrix(g, this.floatCanvas, xf);
		} else {
			this.drawMatrix(g, src, xf);
		}
	},

	applyTransform() {
		const xf = this.xform;
		const L = this.getLayer(this.activeId);
		if (!xf || !L) return;
		this.beginEdit(L);
		const g = L.canvas.getContext('2d');
		g.save();
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.globalAlpha = 1;
		g.globalCompositeOperation = 'source-over';
		g.clearRect(0, 0, this.width, this.height);
		this.drawTransformed(g, this.backup, xf);
		g.restore();
		let sel = null;
		if (this.selMask) {
			const m = makeCanvas(this.width, this.height);
			this.drawMatrix(m.getContext('2d'), this.selMask, xf);
			sel = { before: this.selMask, after: m };
		}
		this.xform = null;
		this.commitEdit('Transformieren', null, sel);
	},

	/** Gesamtes Dokument drehen: 90, -90 oder 180 Grad */
	rotateDocument(deg) {
		this.cancelTool();
		this.clearSelectionSilently();
		const ow = this.width;
		const oh = this.height;
		const swap = Math.abs(deg) === 90;
		const nw = swap ? oh : ow;
		const nh = swap ? ow : oh;
		const oldCanvases = this.layers.map((l) => l.canvas);
		const newCanvases = oldCanvases.map((old) => {
			const c = makeCanvas(nw, nh);
			const g = c.getContext('2d');
			g.translate(nw / 2, nh / 2);
			g.rotate((deg * Math.PI) / 180);
			g.drawImage(old, -ow / 2, -oh / 2);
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
		this.pushHistory(deg === 180 ? 'Um 180° drehen' : deg > 0 ? 'Rechts drehen' : 'Links drehen', {
			undo: () => apply(oldCanvases, ow, oh),
			redo: () => apply(newCanvases, nw, nh)
		});
		this.touch();
	},

	/* ================================================================== */
	/*  Zeitraffer: spielt den Verlauf ab und nimmt ihn als WebM-Video auf */
	/* ================================================================== */

	timelapseSupported() {
		return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
	},

	cancelTimelapse() {
		this.cancelFlag = true;
	},

	async exportTimelapse({ seconds = 10, maxSide = 1080, fps = 30 } = {}) {
		if (!this.timelapseSupported()) return this.toast('Dein Browser kann keine Videos aufnehmen');
		const total = this.stack.length;
		if (total < 2) return this.toast('Zu wenige Schritte im Verlauf – zeichne erst etwas');
		this.cancelTool();
		this.textEdit = null;

		const endPos = this.pos;
		const k = Math.min(1, maxSide / Math.max(this.width, this.height));
		const vw = Math.max(2, Math.round((this.width * k) / 2) * 2);
		const vh = Math.max(2, Math.round((this.height * k) / 2) * 2);
		const frames = Math.max(1, Math.round(seconds * fps));
		const holdFrames = Math.round(fps * 1.2); // Endbild kurz stehen lassen
		const drawFrames = Math.max(total, frames - holdFrames);

		const canvas = makeCanvas(vw, vh);
		const g = canvas.getContext('2d');
		const stream = canvas.captureStream(fps);
		const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
		if (!mime) return this.toast('WebM-Aufnahme wird nicht unterstützt');
		const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
		const chunks = [];
		rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
		const stopped = new Promise((r) => (rec.onstop = r));

		this.replaying = true;
		this.cancelFlag = false;
		this.busy = true;
		this.progress = 0;
		try {
			// zum Anfang zurückspulen
			while (this.pos > 0) this.stack[--this.pos].undo();
			const frame = () => {
				g.fillStyle = '#ffffff';
				g.fillRect(0, 0, vw, vh);
				g.drawImage(this.flatten(k), 0, 0, vw, vh);
			};
			rec.start();
			const wait = () => new Promise((r) => setTimeout(r, 1000 / fps));
			frame();
			await wait();
			for (let i = 1; i <= drawFrames && !this.cancelFlag; i++) {
				const target = Math.round((i / drawFrames) * total);
				while (this.pos < target) this.stack[this.pos++].redo();
				frame();
				this.progress = i / (drawFrames + holdFrames);
				await wait();
			}
			for (let i = 0; i < holdFrames && !this.cancelFlag; i++) {
				frame();
				this.progress = (drawFrames + i) / (drawFrames + holdFrames);
				await wait();
			}
			rec.stop();
			await stopped;
			if (!this.cancelFlag) {
				downloadBlob(new Blob(chunks, { type: 'video/webm' }), `${sanitizeFilename(this.docName)}-zeitraffer.webm`);
				this.toast('Zeitraffer gespeichert');
			} else {
				this.toast('Zeitraffer abgebrochen');
			}
		} catch {
			this.toast('Zeitraffer fehlgeschlagen');
			if (rec.state !== 'inactive') rec.stop();
		} finally {
			// ursprünglichen Zustand wiederherstellen
			while (this.pos < endPos) this.stack[this.pos++].redo();
			while (this.pos > endPos) this.stack[--this.pos].undo();
			stream.getTracks().forEach((t) => t.stop());
			this.replaying = false;
			this.busy = false;
			this.progress = 0;
			this.syncHistory();
			if (!this.getLayer(this.activeId) && this.layers.length) this.activeId = this.layers.at(-1).id;
			this.touch(false);
		}
	}
};
