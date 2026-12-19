// Speicher- und Datei-Helfer: IndexedDB (Autosave), Blobs, Download

const DB_NAME = 'canvas-studio';
const STORE = 'kv';

function openDb() {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, 1);
		req.onupgradeneeded = () => req.result.createObjectStore(STORE);
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

async function withStore(mode, fn) {
	const db = await openDb();
	try {
		return await new Promise((resolve, reject) => {
			const tx = db.transaction(STORE, mode);
			const req = fn(tx.objectStore(STORE));
			tx.oncomplete = () => resolve(req?.result);
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
}

export const idbGet = (key) => withStore('readonly', (s) => s.get(key));
export const idbSet = (key, value) => withStore('readwrite', (s) => s.put(value, key));
export const idbDelete = (key) => withStore('readwrite', (s) => s.delete(key));

/** canvas.toBlob als Promise */
export function canvasToBlob(canvas, type = 'image/png', quality) {
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Bild konnte nicht erzeugt werden'))), type, quality);
	});
}

/** Löst den Browser-Download für einen Blob aus */
export function downloadBlob(blob, filename) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Dateinamen säubern (nur Buchstaben, Ziffern, Leerzeichen, . _ -) */
export function sanitizeFilename(name) {
	const clean = String(name ?? '')
		.replace(/[^\p{L}\p{N} ._-]/gu, '')
		.trim()
		.slice(0, 80);
	return clean || 'canvas-studio';
}

/** Blob oder data:-URL → Bitmap, das sich mit drawImage zeichnen lässt */
export async function toBitmap(src) {
	if (src instanceof Blob) return createImageBitmap(src);
	const img = new Image();
	img.src = src;
	await img.decode();
	return img;
}
