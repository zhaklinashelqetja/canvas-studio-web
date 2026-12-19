// Filter & Effekte
//  1) CSS-Filter über ctx.filter (Live-Vorschau, GPU-beschleunigt)
//  2) Pixel-Effekte über getImageData / putImageData (zeigt die Pixel-Theorie)

/** Parameter der Live-Filter (ctx.filter) */
export const FILTER_DEFS = [
	{ id: 'brightness', label: 'Helligkeit', min: 0, max: 200, step: 1, def: 100, unit: '%' },
	{ id: 'contrast', label: 'Kontrast', min: 0, max: 200, step: 1, def: 100, unit: '%' },
	{ id: 'saturate', label: 'Sättigung', min: 0, max: 300, step: 1, def: 100, unit: '%' },
	{ id: 'hue-rotate', label: 'Farbton', min: 0, max: 360, step: 1, def: 0, unit: '°' },
	{ id: 'blur', label: 'Weichzeichner', min: 0, max: 40, step: 0.5, def: 0, unit: 'px' },
	{ id: 'grayscale', label: 'Graustufen', min: 0, max: 100, step: 1, def: 0, unit: '%' },
	{ id: 'sepia', label: 'Sepia', min: 0, max: 100, step: 1, def: 0, unit: '%' },
	{ id: 'invert', label: 'Invertieren', min: 0, max: 100, step: 1, def: 0, unit: '%' }
];

export function defaultFilterParams() {
	return Object.fromEntries(FILTER_DEFS.map((d) => [d.id, d.def]));
}

/** Fertige Looks, die mehrere Parameter setzen */
export const FILTER_PRESETS = [
	{ label: 'Schwarz-Weiß', params: { grayscale: 100, contrast: 115 } },
	{ label: 'Vintage', params: { sepia: 60, contrast: 90, brightness: 105, saturate: 110 } },
	{ label: 'Lebendig', params: { saturate: 160, contrast: 110 } },
	{ label: 'Kühl', params: { 'hue-rotate': 190, saturate: 110 } },
	{ label: 'Traum', params: { blur: 3, brightness: 115, saturate: 120 } },
	{ label: 'Negativ', params: { invert: 100 } }
];

/** Baut den ctx.filter-String – nur Werte, die vom Standard abweichen */
export function buildCssFilter(params) {
	const parts = [];
	for (const d of FILTER_DEFS) {
		const v = params[d.id];
		if (v === d.def || v === undefined) continue;
		const unit = d.id === 'blur' ? 'px' : d.id === 'hue-rotate' ? 'deg' : '%';
		parts.push(`${d.id}(${v}${unit})`);
	}
	return parts.length ? parts.join(' ') : 'none';
}

export const supportsCtxFilter = () => typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;

/* ------------------------------------------------------------------ */
/*  Pixel-Effekte                                                      */
/* ------------------------------------------------------------------ */

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** 3×3-Faltung (Convolution) auf RGB, Alpha bleibt erhalten */
function convolve(img, k, bias = 0) {
	const { width: w, height: h, data } = img;
	const out = new Uint8ClampedArray(data.length);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const i = (y * w + x) * 4;
			for (let c = 0; c < 3; c++) {
				let sum = 0;
				for (let ky = -1; ky <= 1; ky++) {
					const yy = Math.min(h - 1, Math.max(0, y + ky));
					for (let kx = -1; kx <= 1; kx++) {
						const xx = Math.min(w - 1, Math.max(0, x + kx));
						sum += data[(yy * w + xx) * 4 + c] * k[(ky + 1) * 3 + kx + 1];
					}
				}
				out[i + c] = clamp255(sum + bias);
			}
			out[i + 3] = data[i + 3];
		}
	}
	return new ImageData(out, w, h);
}

/** Effekt-Definitionen: run(ctx, w, h, amount) verändert die Ebene direkt */
export const EFFECTS = [
	{
		id: 'pixelate',
		label: 'Verpixeln',
		hint: 'Blockgröße in Pixeln',
		min: 2,
		max: 80,
		step: 1,
		def: 12,
		run(ctx, w, h, a) {
			const sw = Math.max(1, Math.ceil(w / a));
			const sh = Math.max(1, Math.ceil(h / a));
			const small = document.createElement('canvas');
			small.width = sw;
			small.height = sh;
			const sctx = small.getContext('2d');
			sctx.drawImage(ctx.canvas, 0, 0, sw, sh);
			ctx.save();
			ctx.globalCompositeOperation = 'copy';
			ctx.imageSmoothingEnabled = false; // harte Kanten statt Weichzeichnung
			ctx.drawImage(small, 0, 0, sw, sh, 0, 0, sw * a, sh * a);
			ctx.restore();
		}
	},
	{
		id: 'posterize',
		label: 'Posterisieren',
		hint: 'Anzahl der Farbstufen',
		min: 2,
		max: 12,
		step: 1,
		def: 4,
		run(ctx, w, h, levels) {
			const img = ctx.getImageData(0, 0, w, h);
			const d = img.data;
			const step = 255 / (levels - 1);
			for (let i = 0; i < d.length; i += 4) {
				d[i] = Math.round(d[i] / step) * step;
				d[i + 1] = Math.round(d[i + 1] / step) * step;
				d[i + 2] = Math.round(d[i + 2] / step) * step;
			}
			ctx.putImageData(img, 0, 0);
		}
	},
	{
		id: 'threshold',
		label: 'Schwellwert',
		hint: 'Helligkeitsgrenze (0–255)',
		min: 1,
		max: 254,
		step: 1,
		def: 128,
		run(ctx, w, h, t) {
			const img = ctx.getImageData(0, 0, w, h);
			const d = img.data;
			for (let i = 0; i < d.length; i += 4) {
				const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
				const v = lum >= t ? 255 : 0;
				d[i] = d[i + 1] = d[i + 2] = v;
			}
			ctx.putImageData(img, 0, 0);
		}
	},
	{
		id: 'noise',
		label: 'Filmkorn',
		hint: 'Stärke in %',
		min: 1,
		max: 100,
		step: 1,
		def: 20,
		run(ctx, w, h, amount) {
			const img = ctx.getImageData(0, 0, w, h);
			const d = img.data;
			const range = amount * 2.55;
			for (let i = 0; i < d.length; i += 4) {
				if (d[i + 3] === 0) continue; // transparente Pixel auslassen
				const n = (Math.random() - 0.5) * range;
				d[i] = clamp255(d[i] + n);
				d[i + 1] = clamp255(d[i + 1] + n);
				d[i + 2] = clamp255(d[i + 2] + n);
			}
			ctx.putImageData(img, 0, 0);
		}
	},
	{
		id: 'sharpen',
		label: 'Schärfen',
		hint: 'Stärke',
		min: 1,
		max: 5,
		step: 0.5,
		def: 1,
		run(ctx, w, h, k) {
			const img = ctx.getImageData(0, 0, w, h);
			const kernel = [0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0];
			ctx.putImageData(convolve(img, kernel), 0, 0);
		}
	},
	{
		id: 'edges',
		label: 'Kanten erkennen',
		hint: 'Sobel-Operator',
		min: 1,
		max: 4,
		step: 0.5,
		def: 1,
		run(ctx, w, h, gain) {
			const img = ctx.getImageData(0, 0, w, h);
			const { data } = img;
			const gray = new Float32Array(w * h);
			for (let i = 0; i < gray.length; i++) {
				gray[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
			}
			const out = new Uint8ClampedArray(data.length);
			const at = (x, y) => gray[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
			for (let y = 0; y < h; y++) {
				for (let x = 0; x < w; x++) {
					const gx = -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) + at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
					const gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
					const m = clamp255(Math.hypot(gx, gy) * gain);
					const i = (y * w + x) * 4;
					out[i] = out[i + 1] = out[i + 2] = m;
					out[i + 3] = data[i + 3];
				}
			}
			ctx.putImageData(new ImageData(out, w, h), 0, 0);
		}
	},
	{
		id: 'vignette',
		label: 'Vignette',
		hint: 'Abdunklung in %',
		min: 10,
		max: 100,
		step: 1,
		def: 55,
		run(ctx, w, h, amount) {
			ctx.save();
			// source-atop: Nur dort malen, wo die Ebene bereits Pixel hat
			ctx.globalCompositeOperation = 'source-atop';
			const r = Math.hypot(w, h) / 2;
			const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.35, w / 2, h / 2, r);
			g.addColorStop(0, 'rgba(0,0,0,0)');
			g.addColorStop(1, `rgba(0,0,0,${amount / 100})`);
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, w, h);
			ctx.restore();
		}
	}
];

/* ------------------------------------------------------------------ */
/*  Tonwertkorrektur (Levels) und Histogramm                           */
/* ------------------------------------------------------------------ */

/** Lookup-Tabelle (256 Einträge): Schwarzpunkt, Gamma, Weißpunkt */
export function buildLut({ black, gamma, white }) {
	const lut = new Uint8Array(256);
	const range = Math.max(1, white - black);
	for (let i = 0; i < 256; i++) {
		const v = Math.min(1, Math.max(0, (i - black) / range));
		lut[i] = Math.round(Math.pow(v, 1 / gamma) * 255);
	}
	return lut;
}

/** Wendet eine LUT auf die RGB-Kanäle an (Alpha bleibt) */
export function applyLut(img, lut) {
	const d = img.data;
	for (let i = 0; i < d.length; i += 4) {
		d[i] = lut[d[i]];
		d[i + 1] = lut[d[i + 1]];
		d[i + 2] = lut[d[i + 2]];
	}
}

/** Histogramm (R, G, B, Helligkeit) – transparente Pixel zählen nicht */
export function histogramOf(img) {
	const r = new Uint32Array(256);
	const g = new Uint32Array(256);
	const b = new Uint32Array(256);
	const l = new Uint32Array(256);
	const d = img.data;
	for (let i = 0; i < d.length; i += 4) {
		if (d[i + 3] < 8) continue;
		r[d[i]]++;
		g[d[i + 1]]++;
		b[d[i + 2]]++;
		l[Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])]++;
	}
	return { r, g, b, l };
}

/** Auto-Kontrast: schneidet die äußersten 0,5 % der Helligkeitswerte ab */
export function autoLevels(l, clip = 0.005) {
	let total = 0;
	for (let i = 0; i < 256; i++) total += l[i];
	if (!total) return { black: 0, gamma: 1, white: 255 };
	let black = 0;
	let white = 255;
	let acc = 0;
	for (let i = 0; i < 256; i++) {
		acc += l[i];
		if (acc >= total * clip) {
			black = i;
			break;
		}
	}
	acc = 0;
	for (let i = 255; i >= 0; i--) {
		acc += l[i];
		if (acc >= total * clip) {
			white = i;
			break;
		}
	}
	if (white - black < 8) return { black: 0, gamma: 1, white: 255 };
	return { black, gamma: 1, white };
}
