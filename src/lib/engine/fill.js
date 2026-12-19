// Flood-Fill (Farbeimer) mit Scanline-Algorithmus und Toleranz

/**
 * Ermittelt die zusammenhängende Fläche, die der Startfarbe ähnelt.
 * @param {ImageData} img   Quelle (Ebene oder Gesamtbild)
 * @param {number} sx       Start-X
 * @param {number} sy       Start-Y
 * @param {number} tol      Toleranz 0–255 (pro Kanal)
 * @param {number} grow     Pixel, um die die Fläche vergrößert wird (gegen helle Ränder an geglätteten Linien)
 * @returns {{ mask: Uint8Array, x: number, y: number, w: number, h: number, width: number } | null}
 */
export function floodMask(img, sx, sy, tol, grow = 1) {
	const { width: w, height: h, data } = img;
	const mask = new Uint8Array(w * h);
	const start = (sy * w + sx) * 4;
	const tr = data[start];
	const tg = data[start + 1];
	const tb = data[start + 2];
	const ta = data[start + 3];

	/** Ist Pixel i "ähnlich genug" zur Startfarbe? */
	const match = (i) => {
		const j = i * 4;
		const a = data[j + 3];
		// Zwei völlig transparente Pixel sind immer gleich, egal welche RGB-Werte sie haben
		if (ta === 0 && a === 0) return true;
		return (
			Math.abs(data[j] - tr) <= tol &&
			Math.abs(data[j + 1] - tg) <= tol &&
			Math.abs(data[j + 2] - tb) <= tol &&
			Math.abs(a - ta) <= tol
		);
	};

	let minX = w,
		minY = h,
		maxX = -1,
		maxY = -1;
	const stack = [sx, sy];

	while (stack.length) {
		const y = stack.pop();
		const x = stack.pop();
		if (mask[y * w + x] || !match(y * w + x)) continue;

		// Zeile nach links und rechts ausdehnen
		let xl = x;
		while (xl > 0 && !mask[y * w + xl - 1] && match(y * w + xl - 1)) xl--;
		let xr = x;
		while (xr < w - 1 && !mask[y * w + xr + 1] && match(y * w + xr + 1)) xr++;

		for (let xi = xl; xi <= xr; xi++) mask[y * w + xi] = 1;
		if (xl < minX) minX = xl;
		if (xr > maxX) maxX = xr;
		if (y < minY) minY = y;
		if (y > maxY) maxY = y;

		// Nachbarzeilen oben und unten nach neuen Startpunkten absuchen
		for (const yy of [y - 1, y + 1]) {
			if (yy < 0 || yy >= h) continue;
			let inSpan = false;
			for (let xi = xl; xi <= xr; xi++) {
				const ok = !mask[yy * w + xi] && match(yy * w + xi);
				if (ok && !inSpan) {
					stack.push(xi, yy);
					inSpan = true;
				} else if (!ok) {
					inSpan = false;
				}
			}
		}
	}

	if (maxX < 0) return null;

	// Fläche um `grow` Pixel vergrößern (4er-Nachbarschaft)
	for (let pass = 0; pass < grow; pass++) {
		const x0 = Math.max(0, minX - 1);
		const y0 = Math.max(0, minY - 1);
		const x1 = Math.min(w - 1, maxX + 1);
		const y1 = Math.min(h - 1, maxY + 1);
		const add = [];
		for (let y = y0; y <= y1; y++) {
			for (let x = x0; x <= x1; x++) {
				const i = y * w + x;
				if (mask[i]) continue;
				if (
					(x > 0 && mask[i - 1]) ||
					(x < w - 1 && mask[i + 1]) ||
					(y > 0 && mask[i - w]) ||
					(y < h - 1 && mask[i + w])
				) {
					add.push(i);
				}
			}
		}
		for (const i of add) mask[i] = 1;
		minX = x0;
		minY = y0;
		maxX = x1;
		maxY = y1;
	}

	return { mask, x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, width: w };
}
