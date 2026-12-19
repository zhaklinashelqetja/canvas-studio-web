// Werkzeuge: Metadaten (für die UI) und Handler (für das Zeichnen).
//
// Grundprinzip: Jeder Strich wird zuerst in einen Zwischenpuffer ("preview"-Canvas)
// gezeichnet und erst beim Loslassen mit der gewünschten Deckkraft in die Ebene
// übernommen. So bleibt die Deckkraft über den ganzen Strich gleichmäßig.

import { floodMask } from './fill.js';
import { hexToRgb, hexToRgba } from '../color.js';

/* ------------------------------------------------------------------ */
/*  Metadaten                                                          */
/* ------------------------------------------------------------------ */

/** @type {{id:string,label:string,key:string,icon:string,hint:string,sizeRange?:[number,number],ring?:boolean}[]} */
export const TOOLS = [
	{ id: 'brush', label: 'Pinsel', key: 'B', icon: 'brush', ring: true, sizeRange: [1, 300], hint: 'Weicher Pinsel – Härte, Glättung und Stiftdruck einstellbar.' },
	{ id: 'pencil', label: 'Stift', key: 'N', icon: 'pencil', ring: true, sizeRange: [1, 40], hint: 'Harter, präziser Stift für Linien und Skizzen.' },
	{ id: 'marker', label: 'Marker', key: 'K', icon: 'marker', ring: true, sizeRange: [4, 200], hint: 'Transparenter Textmarker – Striche überlagern sich multiplikativ.' },
	{ id: 'spray', label: 'Spraydose', key: 'S', icon: 'spray', ring: true, sizeRange: [8, 300], hint: 'Airbrush: Halten für mehr Farbe, auch ohne Bewegung.' },
	{ id: 'eraser', label: 'Radierer', key: 'E', icon: 'eraser', ring: true, sizeRange: [1, 300], hint: 'Löscht Pixel der aktiven Ebene (macht sie transparent).' },
	{ id: 'select-rect', label: 'Rechteck-Auswahl', key: 'M', icon: 'select-rect', hint: 'Bereich aufziehen · Shift = hinzufügen · Alt = abziehen · Klick = aufheben.' },
	{ id: 'select-ellipse', label: 'Ellipsen-Auswahl', key: 'C', icon: 'select-ellipse', hint: 'Ovalen Bereich aufziehen · Shift = hinzufügen · Alt = abziehen.' },
	{ id: 'lasso', label: 'Lasso', key: 'A', icon: 'lasso', hint: 'Freihand um einen Bereich fahren · Shift = hinzufügen · Alt = abziehen.' },
	{ id: 'wand', label: 'Zauberstab', key: 'F', icon: 'wand', hint: 'Wählt ähnliche, zusammenhängende Farben · Shift = hinzufügen · Alt = abziehen.' },
	{ id: 'line', label: 'Linie', key: 'L', icon: 'line', sizeRange: [1, 80], hint: 'Ziehen für eine Linie · Shift = 15°-Winkel · Alt = von der Mitte.' },
	{ id: 'arrow', label: 'Pfeil', key: 'W', icon: 'arrow', sizeRange: [1, 60], hint: 'Pfeil ziehen · Shift = 15°-Winkel · Alt = von der Mitte.' },
	{ id: 'rect', label: 'Rechteck', key: 'R', icon: 'rect', sizeRange: [1, 80], hint: 'Rechteck ziehen · Shift = Quadrat · Alt = von der Mitte.' },
	{ id: 'ellipse', label: 'Ellipse', key: 'O', icon: 'ellipse', sizeRange: [1, 80], hint: 'Ellipse ziehen · Shift = Kreis · Alt = von der Mitte.' },
	{ id: 'polygon', label: 'Vieleck / Stern', key: 'P', icon: 'polygon', sizeRange: [1, 80], hint: 'Vom Mittelpunkt aus ziehen – Größe und Drehung folgen der Maus.' },
	{ id: 'text', label: 'Text', key: 'T', icon: 'text', sizeRange: [8, 400], hint: 'Klicken und tippen · Strg+Enter bestätigt · Esc bricht ab.' },
	{ id: 'fill', label: 'Füllen', key: 'G', icon: 'fill', hint: 'Füllt zusammenhängende, ähnliche Farbflächen.' },
	{ id: 'gradient', label: 'Verlauf', key: 'D', icon: 'gradient', hint: 'Ziehen, um einen Farbverlauf von Farbe 1 nach Farbe 2 aufzuziehen.' },
	{ id: 'picker', label: 'Pipette', key: 'I', icon: 'picker', hint: 'Farbe aus dem Bild aufnehmen · Shift = Farbe 2 · Alt+Klick geht mit jedem Werkzeug.' },
	{ id: 'move', label: 'Verschieben', key: 'V', icon: 'move', hint: 'Verschiebt den Inhalt der aktiven Ebene.' },
	{ id: 'hand', label: 'Hand', key: 'H', icon: 'hand', hint: 'Ansicht verschieben (auch: Leertaste halten oder mittlere Maustaste).' }
];

export const TOOL_MAP = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

/** Gruppierung für die Werkzeugleiste */
export const TOOL_GROUPS = [
	['brush', 'pencil', 'marker', 'spray', 'eraser'],
	['select-rect', 'select-ellipse', 'lasso', 'wand'],
	['line', 'arrow', 'rect', 'ellipse', 'polygon'],
	['text', 'fill', 'gradient', 'picker'],
	['move', 'hand']
];

/** Start-Einstellungen pro Werkzeug */
export function defaultToolPrefs() {
	return {
		brush: { size: 18, opacity: 1, hardness: 0.55, smoothing: 0.35, spacing: 0.08, scatter: 0, jitter: 0 },
		pencil: { size: 3, opacity: 1, hardness: 1, smoothing: 0.15, spacing: 0.08, scatter: 0, jitter: 0 },
		marker: { size: 34, opacity: 0.5, hardness: 1, smoothing: 0.3, spacing: 0.08, scatter: 0, jitter: 0 },
		spray: { size: 60, opacity: 1, hardness: 1, smoothing: 0 },
		eraser: { size: 28, opacity: 1, hardness: 0.8, smoothing: 0.25, spacing: 0.08 },
		line: { size: 4, opacity: 1, mode: 'stroke', dash: 'solid' },
		arrow: { size: 4, opacity: 1, mode: 'stroke', dash: 'solid' },
		rect: { size: 4, opacity: 1, mode: 'stroke', dash: 'solid', radius: 0 },
		ellipse: { size: 4, opacity: 1, mode: 'stroke', dash: 'solid' },
		polygon: { size: 4, opacity: 1, mode: 'both', dash: 'solid', sides: 5, star: true },
		text: { size: 48, opacity: 1, family: 'Inter, system-ui, sans-serif', bold: true, italic: false },
		fill: { opacity: 1, tolerance: 24, sampleAll: false },
		gradient: { opacity: 1, kind: 'linear', fade: false },
		picker: {},
		'select-rect': { mode: 'replace' },
		'select-ellipse': { mode: 'replace' },
		lasso: { mode: 'replace' },
		wand: { mode: 'replace', tolerance: 32, sampleAll: false },
		move: {},
		hand: {}
	};
}

/* ------------------------------------------------------------------ */
/*  Pinselspitzen                                                      */
/* ------------------------------------------------------------------ */

const tipCache = new Map();

/** Rundes Pinsel-Stempelbild mit weichem Rand (Radial-Verlauf) */
function getTip(size, hardness, color) {
	const key = `${Math.round(size)}|${Math.round(hardness * 20)}|${color}`;
	let tip = tipCache.get(key);
	if (tip) return tip;
	if (tipCache.size > 160) tipCache.clear();

	const d = Math.max(1, Math.ceil(size)) + 2;
	tip = document.createElement('canvas');
	tip.width = tip.height = d;
	const g = tip.getContext('2d');
	const c = d / 2;
	const r = size / 2;
	if (hardness >= 0.98) {
		g.fillStyle = color;
		g.beginPath();
		g.arc(c, c, r, 0, Math.PI * 2);
		g.fill();
	} else {
		const grad = g.createRadialGradient(c, c, r * hardness, c, c, r);
		grad.addColorStop(0, hexToRgba(color, 1));
		grad.addColorStop(0.5, hexToRgba(color, 0.45));
		grad.addColorStop(1, hexToRgba(color, 0));
		g.fillStyle = grad;
		g.fillRect(0, 0, d, d);
	}
	tipCache.set(key, tip);
	return tip;
}

/* ------------------------------------------------------------------ */
/*  Freihand-Werkzeuge                                                 */
/* ------------------------------------------------------------------ */

const pressureOf = (s, p) => (s.usePressure ? 0.15 + 0.85 * p.pressure : 1);

/** Einen Stempel setzen (inkl. Spiegelung) */
function stamp(s, x, y, factor) {
	const st = s.stroke;
	const pf = s.prefs;
	const tip = getTip(pf.size, st.hardness, st.color);
	// Dynamik: zufällige Größe (jitter) und Streuung (scatter) pro Stempel
	const d = tip.width * factor * (pf.jitter ? 1 - Math.random() * pf.jitter * 0.85 : 1);
	if (pf.scatter) {
		const a = Math.random() * Math.PI * 2;
		const r = Math.random() * pf.size * pf.scatter;
		x += Math.cos(a) * r;
		y += Math.sin(a) * r;
	}
	for (const [px, py] of s.symPoints(x, y)) {
		s.pctx.drawImage(tip, px - d / 2, py - d / 2, d, d);
		s.markDirty(px - d, py - d, px + d, py + d);
	}
}

/** Stempel gleichmäßig entlang eines Segments verteilen */
function stampSegment(s, x0, y0, f0, x1, y1, f1) {
	const st = s.stroke;
	const dx = x1 - x0;
	const dy = y1 - y0;
	const dist = Math.hypot(dx, dy);
	if (dist === 0) return;
	const spacing = Math.max(0.5, s.prefs.size * (s.prefs.spacing ?? 0.08) * ((f0 + f1) / 2));
	let pos = st.remain;
	while (pos <= dist) {
		const t = pos / dist;
		stamp(s, x0 + dx * t, y0 + dy * t, f0 + (f1 - f0) * t);
		pos += spacing;
	}
	st.remain = pos - dist;
}

function freehand({ op = 'source-over' } = {}) {
	return {
		down(s, p) {
			if (!s.beginStroke(op)) return;
			const st = s.stroke;
			const f = pressureOf(s, p);
			st.x = st.rx = p.x;
			st.y = st.ry = p.y;
			st.f = f;
			stamp(s, p.x, p.y, f);
			st.remain = Math.max(0.5, s.prefs.size * (s.prefs.spacing ?? 0.08) * f);
			s.requestRender();
		},
		move(s, p) {
			const st = s.stroke;
			if (!st) return;
			st.rx = p.x;
			st.ry = p.y;
			// Glättung: der Pinsel "hängt" etwas hinter der Maus her (exponentielles Mitteln)
			const k = 1 - Math.min(0.92, s.prefs.smoothing);
			const nx = st.x + (p.x - st.x) * k;
			const ny = st.y + (p.y - st.y) * k;
			const nf = st.f + (pressureOf(s, p) - st.f) * Math.max(k, 0.35);
			stampSegment(s, st.x, st.y, st.f, nx, ny, nf);
			st.x = nx;
			st.y = ny;
			st.f = nf;
			s.requestRender();
		},
		up(s) {
			const st = s.stroke;
			if (!st) return;
			// Am Ende zur echten Mausposition aufschließen
			stampSegment(s, st.x, st.y, st.f, st.rx, st.ry, st.f);
			s.endStroke(op === 'destination-out' ? 'Radieren' : 'Malen');
		}
	};
}

/** Spraydose: zufällige Punkte im Kreis, laufend solange die Maus gedrückt ist */
function sprayEmit(s) {
	const st = s.stroke;
	if (!st) return;
	const pf = s.prefs;
	const r = pf.size / 2;
	const count = Math.ceil(pf.size * 0.7);
	const ctx = s.pctx;
	ctx.fillStyle = st.color;
	for (let i = 0; i < count; i++) {
		const a = Math.random() * Math.PI * 2;
		const d = r * Math.sqrt(Math.random()); // gleichmäßig im Kreis verteilt
		const dot = 0.5 + Math.random() * 0.9;
		for (const [px, py] of s.symPoints(st.cx + Math.cos(a) * d, st.cy + Math.sin(a) * d)) {
			ctx.beginPath();
			ctx.arc(px, py, dot, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	for (const [px, py] of s.symPoints(st.cx, st.cy)) s.markDirty(px - r - 3, py - r - 3, px + r + 3, py + r + 3);
	s.requestRender();
}

const spray = {
	down(s, p) {
		if (!s.beginStroke('source-over')) return;
		const st = s.stroke;
		st.cx = p.x;
		st.cy = p.y;
		sprayEmit(s);
		st.timer = setInterval(() => sprayEmit(s), 16);
	},
	move(s, p) {
		if (!s.stroke) return;
		s.stroke.cx = p.x;
		s.stroke.cy = p.y;
	},
	up(s) {
		if (s.stroke) s.endStroke('Spray');
	}
};

/* ------------------------------------------------------------------ */
/*  Formen                                                             */
/* ------------------------------------------------------------------ */

const dashFor = (pf) => {
	if (pf.dash === 'dashed') return [pf.size * 2.8, pf.size * 2];
	if (pf.dash === 'dotted') return [0.1, pf.size * 2.2]; // mit runden Enden = Punkte
	return [];
};

function renderShape(s, kind, e, p) {
	const st = s.stroke;
	if (!st) return;
	const pf = s.prefs;
	const ctx = s.pctx;
	if (st.prev) ctx.clearRect(st.prev.x, st.prev.y, st.prev.w, st.prev.h);

	let x0 = st.x0;
	let y0 = st.y0;
	let x1 = p.x;
	let y1 = p.y;

	if (kind === 'line' || kind === 'arrow') {
		if (e.shiftKey) {
			const step = Math.PI / 12; // 15°
			const a = Math.round(Math.atan2(y1 - y0, x1 - x0) / step) * step;
			const dist = Math.hypot(x1 - x0, y1 - y0);
			x1 = x0 + Math.cos(a) * dist;
			y1 = y0 + Math.sin(a) * dist;
		}
		if (e.altKey) {
			x0 = 2 * st.x0 - x1;
			y0 = 2 * st.y0 - y1;
		}
	} else if (kind === 'rect' || kind === 'ellipse') {
		if (e.shiftKey) {
			const m = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
			x1 = x0 + (x1 >= x0 ? 1 : -1) * m;
			y1 = y0 + (y1 >= y0 ? 1 : -1) * m;
		}
		if (e.altKey) {
			x0 = 2 * st.x0 - x1;
			y0 = 2 * st.y0 - y1;
		}
	}

	ctx.save();
	ctx.lineWidth = pf.size;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	ctx.setLineDash(dashFor(pf));
	ctx.strokeStyle = s.color;
	ctx.fillStyle = pf.mode === 'fill' ? s.color : s.color2;
	const doFill = pf.mode !== 'stroke';
	const doStroke = pf.mode !== 'fill';
	let extra = 0;

	ctx.beginPath();
	if (kind === 'line') {
		ctx.moveTo(x0, y0);
		ctx.lineTo(x1, y1);
		ctx.stroke();
	} else if (kind === 'arrow') {
		const ang = Math.atan2(y1 - y0, x1 - x0);
		const head = Math.max(14, pf.size * 4);
		const spread = Math.PI / 7;
		extra = head;
		// Schaft endet etwas vor der Spitze, damit sie nicht stumpf wird
		ctx.moveTo(x0, y0);
		ctx.lineTo(x1 - Math.cos(ang) * head * 0.6, y1 - Math.sin(ang) * head * 0.6);
		ctx.stroke();
		ctx.setLineDash([]);
		ctx.beginPath();
		ctx.moveTo(x1, y1);
		ctx.lineTo(x1 - head * Math.cos(ang - spread), y1 - head * Math.sin(ang - spread));
		ctx.lineTo(x1 - head * Math.cos(ang + spread), y1 - head * Math.sin(ang + spread));
		ctx.closePath();
		ctx.fillStyle = s.color;
		ctx.fill();
	} else if (kind === 'rect') {
		const x = Math.min(x0, x1);
		const y = Math.min(y0, y1);
		const w = Math.abs(x1 - x0);
		const h = Math.abs(y1 - y0);
		const r = Math.min(pf.radius ?? 0, w / 2, h / 2);
		if (r > 0 && ctx.roundRect) ctx.roundRect(x, y, w, h, r);
		else ctx.rect(x, y, w, h);
		if (doFill) ctx.fill();
		if (doStroke) ctx.stroke();
	} else if (kind === 'ellipse') {
		ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2);
		if (doFill) ctx.fill();
		if (doStroke) ctx.stroke();
	} else if (kind === 'polygon') {
		const r = Math.hypot(x1 - x0, y1 - y0);
		const rot = Math.atan2(y1 - y0, x1 - x0);
		const n = Math.max(3, Math.round(pf.sides));
		const count = pf.star ? n * 2 : n;
		for (let i = 0; i < count; i++) {
			const rad = pf.star && i % 2 === 1 ? r * 0.45 : r;
			const a = rot + (i * Math.PI * 2) / count;
			const px = x0 + Math.cos(a) * rad;
			const py = y0 + Math.sin(a) * rad;
			if (i === 0) ctx.moveTo(px, py);
			else ctx.lineTo(px, py);
		}
		ctx.closePath();
		if (doFill) ctx.fill();
		if (doStroke) ctx.stroke();
		extra = r * 0; // Begrenzung unten über Radius
		x0 -= r;
		y0 -= r;
		x1 = x0 + r * 2;
		y1 = y0 + r * 2;
	}
	ctx.restore();

	const pad = pf.size + extra + 4;
	const bx = Math.min(x0, x1) - pad;
	const by = Math.min(y0, y1) - pad;
	const bw = Math.abs(x1 - x0) + pad * 2;
	const bh = Math.abs(y1 - y0) + pad * 2;
	const x = Math.max(0, Math.floor(bx));
	const y = Math.max(0, Math.floor(by));
	st.prev = { x, y, w: Math.min(s.width, Math.ceil(bx + bw)) - x, h: Math.min(s.height, Math.ceil(by + bh)) - y };
	s.markDirty(bx, by, bx + bw, by + bh);
	s.requestRender();
}

function shape(kind, label) {
	return {
		down(s, p) {
			if (!s.beginStroke('source-over')) return;
			s.stroke.x0 = p.x;
			s.stroke.y0 = p.y;
			s.stroke.prev = null;
		},
		move(s, p, e) {
			renderShape(s, kind, e, p);
		},
		up(s, p, e) {
			if (!s.stroke) return;
			renderShape(s, kind, e, p);
			s.endStroke(label);
		}
	};
}

/* ------------------------------------------------------------------ */
/*  Verlauf                                                            */
/* ------------------------------------------------------------------ */

function renderGradient(s, p) {
	const st = s.stroke;
	if (!st) return;
	const pf = s.prefs;
	const ctx = s.pctx;
	const { x0, y0 } = st;
	const dx = p.x - x0;
	const dy = p.y - y0;
	const dist = Math.max(1, Math.hypot(dx, dy));
	let g;
	if (pf.kind === 'radial') g = ctx.createRadialGradient(x0, y0, 0, x0, y0, dist);
	else if (pf.kind === 'conic') g = ctx.createConicGradient(Math.atan2(dy, dx), x0, y0);
	else g = ctx.createLinearGradient(x0, y0, p.x, p.y);
	g.addColorStop(0, s.color);
	g.addColorStop(1, pf.fade ? hexToRgba(s.color, 0) : s.color2);
	ctx.clearRect(0, 0, s.width, s.height);
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, s.width, s.height);
	s.markDirty(0, 0, s.width, s.height);
	s.requestRender();
}

const gradient = {
	down(s, p) {
		if (!s.beginStroke('source-over')) return;
		s.stroke.x0 = p.x;
		s.stroke.y0 = p.y;
	},
	move(s, p) {
		renderGradient(s, p);
	},
	up(s, p) {
		if (!s.stroke) return;
		renderGradient(s, p);
		s.endStroke('Verlauf');
	}
};

/* ------------------------------------------------------------------ */
/*  Füllen, Pipette, Text, Verschieben                                 */
/* ------------------------------------------------------------------ */

const fill = {
	down(s, p) {
		const layer = s.checkEditableLayer();
		if (!layer) return;
		const x = Math.floor(p.x);
		const y = Math.floor(p.y);
		if (x < 0 || y < 0 || x >= s.width || y >= s.height) return;
		const pf = s.prefs;
		const src = pf.sampleAll ? s.compositeImageData() : layer.canvas.getContext('2d').getImageData(0, 0, s.width, s.height);
		const res = floodMask(src, x, y, pf.tolerance, 1);
		if (!res) return;

		// Maske in ein kleines Farbbild umsetzen und mit Deckkraft auf die Ebene malen
		const { r, g, b } = hexToRgb(s.color);
		const patch = new ImageData(res.w, res.h);
		for (let yy = 0; yy < res.h; yy++) {
			for (let xx = 0; xx < res.w; xx++) {
				if (res.mask[(res.y + yy) * res.width + res.x + xx]) {
					const i = (yy * res.w + xx) * 4;
					patch.data[i] = r;
					patch.data[i + 1] = g;
					patch.data[i + 2] = b;
					patch.data[i + 3] = 255;
				}
			}
		}
		const tmp = document.createElement('canvas');
		tmp.width = res.w;
		tmp.height = res.h;
		const tg = tmp.getContext('2d');
		tg.putImageData(patch, 0, 0);
		if (s.selMask) {
			// nur innerhalb der Auswahl füllen
			tg.globalCompositeOperation = 'destination-in';
			tg.drawImage(s.selMask, -res.x, -res.y);
		}

		s.beginEdit(layer);
		const ctx = layer.canvas.getContext('2d');
		ctx.save();
		ctx.globalAlpha = pf.opacity;
		ctx.drawImage(tmp, res.x, res.y);
		ctx.restore();
		s.commitEdit('Füllen', { x: res.x, y: res.y, w: res.w, h: res.h });
		s.rememberColor(s.color);
		s.requestRender();
	}
};

const picker = {
	down(s, p, e) {
		s.pickColor(p.x, p.y, e.shiftKey);
	},
	move(s, p, e) {
		s.pickColor(p.x, p.y, e.shiftKey);
	}
};

const text = {
	down(s, p) {
		if (!s.checkEditableLayer()) return;
		s.openText(p.x, p.y);
	}
};

const move = {
	down(s, p) {
		const layer = s.checkEditableLayer();
		if (!layer) return;
		s.beginEdit(layer);
		s.liftFloat(); // bei Auswahl: nur die ausgewählten Pixel verschieben
		s.moveState = { x0: p.x, y0: p.y };
		s.moveDelta = { dx: 0, dy: 0 };
	},
	move(s, p) {
		const m = s.moveState;
		if (!m) return;
		s.moveDelta = { dx: Math.round(p.x - m.x0), dy: Math.round(p.y - m.y0) };
		s.requestRender();
	},
	up(s) {
		const d = s.moveDelta;
		s.moveState = null;
		s.moveDelta = null;
		if (d && (d.dx !== 0 || d.dy !== 0)) s.finishMove(d.dx, d.dy, 'Verschieben');
		s.requestRender();
	},
	cancel(s) {
		s.moveState = null;
		s.moveDelta = null;
	}
};

/* ------------------------------------------------------------------ */
/*  Auswahl-Werkzeuge                                                  */
/* ------------------------------------------------------------------ */

/** Shift = hinzufügen, Alt = abziehen, beides = Schnittmenge; sonst die Einstellung im Panel */
function selectMode(s, e) {
	if (e.shiftKey && e.altKey) return 'int';
	if (e.shiftKey) return 'add';
	if (e.altKey) return 'sub';
	return s.prefs.mode ?? 'replace';
}

function selectShape(kind) {
	return {
		down(s, p, e) {
			s.selDrag = { kind, x0: p.x, y0: p.y, x1: p.x, y1: p.y, pts: [[p.x, p.y]], mode: selectMode(s, e) };
		},
		move(s, p) {
			const d = s.selDrag;
			if (!d) return;
			d.x1 = p.x;
			d.y1 = p.y;
			if (kind === 'lasso') {
				const last = d.pts[d.pts.length - 1];
				if (Math.hypot(p.x - last[0], p.y - last[1]) > 1.5) d.pts.push([p.x, p.y]);
			}
			s.requestRender();
		},
		up(s, p) {
			const d = s.selDrag;
			s.selDrag = null;
			if (!d) return;
			d.x1 = p.x;
			d.y1 = p.y;
			s.selectFromDrag(d, d.mode);
		},
		cancel(s) {
			s.selDrag = null;
		}
	};
}

const wand = {
	down(s, p, e) {
		s.selectWand(p.x, p.y, selectMode(s, e));
	}
};

const hand = {};

/** Handler nach Werkzeug-ID */
export const HANDLERS = {
	brush: freehand(),
	pencil: freehand(),
	marker: freehand({ op: 'multiply' }),
	eraser: freehand({ op: 'destination-out' }),
	spray,
	'select-rect': selectShape('select-rect'),
	'select-ellipse': selectShape('select-ellipse'),
	lasso: selectShape('lasso'),
	wand,
	line: shape('line', 'Linie'),
	arrow: shape('arrow', 'Pfeil'),
	rect: shape('rect', 'Rechteck'),
	ellipse: shape('ellipse', 'Ellipse'),
	polygon: shape('polygon', 'Vieleck'),
	gradient,
	fill,
	picker,
	text,
	move,
	hand
};
