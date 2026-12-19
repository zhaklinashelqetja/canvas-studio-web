// Farb-Helfer: Hex ⇄ RGB ⇄ HSV (für den eigenen Farbwähler)

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isValidHex(value) {
	return HEX_RE.test(String(value).trim());
}

/** "#abc" / "abc" / "#aabbcc" → "#aabbcc" (klein geschrieben) */
export function normalizeHex(value) {
	let h = String(value).trim().replace('#', '').toLowerCase();
	if (h.length === 3) h = [...h].map((c) => c + c).join('');
	return '#' + h;
}

export function hexToRgb(hex) {
	const n = parseInt(normalizeHex(hex).slice(1), 16);
	return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r, g, b) {
	return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function rgbToHsv(r, g, b) {
	r /= 255;
	g /= 255;
	b /= 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const d = max - min;
	let h = 0;
	if (d !== 0) {
		if (max === r) h = ((g - b) / d) % 6;
		else if (max === g) h = (b - r) / d + 2;
		else h = (r - g) / d + 4;
		h *= 60;
		if (h < 0) h += 360;
	}
	return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToRgb(h, s, v) {
	const c = v * s;
	const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
	const m = v - c;
	let r = 0,
		g = 0,
		b = 0;
	if (h < 60) [r, g, b] = [c, x, 0];
	else if (h < 120) [r, g, b] = [x, c, 0];
	else if (h < 180) [r, g, b] = [0, c, x];
	else if (h < 240) [r, g, b] = [0, x, c];
	else if (h < 300) [r, g, b] = [x, 0, c];
	else [r, g, b] = [c, 0, x];
	return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

export function hexToHsv(hex) {
	const { r, g, b } = hexToRgb(hex);
	return rgbToHsv(r, g, b);
}

export function hsvToHex(h, s, v) {
	const { r, g, b } = hsvToRgb(h, s, v);
	return rgbToHex(r, g, b);
}

/** rgba()-String aus Hex + Alpha – praktisch für Canvas-Verläufe */
export function hexToRgba(hex, alpha = 1) {
	const { r, g, b } = hexToRgb(hex);
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
