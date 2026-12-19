// Lehrinhalte für die "Code"-Ansicht: zeigt, welche Canvas-API hinter jedem Werkzeug steckt.
// Praktisch für die Präsentation (Theorie + Praxis) und das Mini-Tutorial.

export const SNIPPETS = {
	brush: {
		title: 'Weicher Pinsel',
		text: 'Der Pinsel stempelt ein Bild mit weichem Rand (Radial-Verlauf) in engen Abständen entlang der Mausbahn. Weil jeder Stempel nur wenig Deckkraft hat, entsteht ein weicher, durchgehender Strich.',
		code: `const g = ctx.createRadialGradient(c, c, r * hardness, c, c, r);
g.addColorStop(0, 'rgba(124,108,255,1)');
g.addColorStop(1, 'rgba(124,108,255,0)');
tipCtx.fillStyle = g;
tipCtx.fillRect(0, 0, d, d);

// entlang der Bahn stempeln
ctx.drawImage(tip, x - d / 2, y - d / 2);`
	},
	pencil: {
		title: 'Harter Stift',
		text: 'Wie der Pinsel, aber mit Härte 100 %: Der Stempel ist ein voller Kreis ohne weichen Rand.',
		code: `ctx.beginPath();
ctx.arc(x, y, size / 2, 0, Math.PI * 2);
ctx.fillStyle = color;
ctx.fill();`
	},
	marker: {
		title: 'Marker',
		text: 'Der Strich wird mit dem Mischmodus "multiply" auf die Ebene gelegt – überlappende Striche werden dunkler, wie bei einem echten Textmarker.',
		code: `ctx.globalCompositeOperation = 'multiply';
ctx.globalAlpha = 0.5;
ctx.drawImage(strokeBuffer, 0, 0);`
	},
	spray: {
		title: 'Spraydose',
		text: 'Ein Timer streut alle 16 ms zufällige Punkte in einen Kreis. Die Wurzel im Radius sorgt für gleichmäßige Verteilung (sonst wäre die Mitte zu dicht).',
		code: `const a = Math.random() * Math.PI * 2;
const d = r * Math.sqrt(Math.random());
ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1, 0, Math.PI * 2);
ctx.fill();`
	},
	eraser: {
		title: 'Radierer',
		text: 'Mit "destination-out" werden bestehende Pixel transparent, anstatt mit Farbe überdeckt zu werden.',
		code: `ctx.globalCompositeOperation = 'destination-out';
ctx.drawImage(strokeBuffer, 0, 0);`
	},
	'select-rect': {
		title: 'Rechteck-Auswahl',
		text: 'Eine Auswahl ist ein zweites Canvas in Dokumentgröße (die Maske). Alles, was dort deckend ist, ist ausgewählt. Beim Malen wird der Strich mit "destination-in" auf diese Maske begrenzt.',
		code: `mask.fillRect(x, y, w, h);          // Form in die Maske zeichnen

// Strich auf die Auswahl begrenzen:
tmp.drawImage(strokeBuffer, 0, 0);
tmp.globalCompositeOperation = 'destination-in';
tmp.drawImage(mask, 0, 0);          // nur Pixel in der Maske bleiben
layer.drawImage(tmp.canvas, 0, 0);`
	},
	'select-ellipse': {
		title: 'Ellipsen-Auswahl',
		text: 'Wie das Rechteck, aber die Form kommt aus ellipse(). Mit globalCompositeOperation lassen sich Auswahlen addieren (source-over), abziehen (destination-out) oder schneiden (destination-in).',
		code: `mask.beginPath();
mask.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
mask.fill();

// Auswahl abziehen:
result.globalCompositeOperation = 'destination-out';
result.drawImage(newShape, 0, 0);`
	},
	lasso: {
		title: 'Lasso',
		text: 'Die Mausbewegung wird als Liste von Punkten gespeichert. Beim Loslassen wird daraus ein geschlossener Pfad, der in die Maske gefüllt wird.',
		code: `mask.beginPath();
points.forEach(([x, y], i) => (i ? mask.lineTo(x, y) : mask.moveTo(x, y)));
mask.closePath();
mask.fill();`
	},
	wand: {
		title: 'Zauberstab',
		text: 'Der Flood-Fill-Algorithmus (wie beim Farbeimer) findet alle ähnlichen, zusammenhängenden Pixel. Daraus entsteht die Maske. Der Umriss (Marching Ants) wird aus den Kanten zwischen ausgewählten und nicht ausgewählten Pixeln als Path2D gebaut.',
		code: `const res = floodMask(imageData, x, y, tolerance);
// Kanten sammeln und als Linien zeichnen:
const path = new Path2D();
path.moveTo(x, y);
path.lineTo(x + 5, y);
ctx.setLineDash([4, 4]);
ctx.lineDashOffset = -phase;   // animiert die "Ameisen"
ctx.stroke(path);`
	},
	line: {
		title: 'Linie',
		text: 'Eine Linie besteht aus einem Pfad mit Start- und Endpunkt. Runde Enden (lineCap) und Strichmuster (setLineDash) geben ihr Charakter.',
		code: `ctx.lineWidth = 4;
ctx.lineCap = 'round';
ctx.setLineDash([12, 8]);
ctx.beginPath();
ctx.moveTo(x0, y0);
ctx.lineTo(x1, y1);
ctx.stroke();`
	},
	arrow: {
		title: 'Pfeil',
		text: 'Schaft als Linie, Spitze als gefülltes Dreieck. Die Richtung kommt aus atan2, die Spitzenpunkte werden mit Sinus/Kosinus berechnet.',
		code: `const ang = Math.atan2(y1 - y0, x1 - x0);
ctx.moveTo(x1, y1);
ctx.lineTo(x1 - h * Math.cos(ang - 0.45), y1 - h * Math.sin(ang - 0.45));
ctx.lineTo(x1 - h * Math.cos(ang + 0.45), y1 - h * Math.sin(ang + 0.45));
ctx.closePath();
ctx.fill();`
	},
	rect: {
		title: 'Rechteck',
		text: 'rect() und roundRect() zeichnen Rechtecke als Pfad. Mit fill() und stroke() entstehen Füllung und Kontur.',
		code: `ctx.beginPath();
ctx.roundRect(x, y, w, h, radius);
ctx.fill();
ctx.stroke();`
	},
	ellipse: {
		title: 'Ellipse',
		text: 'ellipse() braucht Mittelpunkt, zwei Radien und eine Drehung. Mit gleichen Radien (Shift) entsteht ein Kreis.',
		code: `ctx.beginPath();
ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();`
	},
	polygon: {
		title: 'Vieleck / Stern',
		text: 'Die Eckpunkte liegen auf einem Kreis. Für Sterne wechselt der Radius zwischen außen und innen (45 %).',
		code: `for (let i = 0; i < count; i++) {
  const rad = star && i % 2 ? r * 0.45 : r;
  const a = rot + (i * Math.PI * 2) / count;
  ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
}
ctx.closePath();`
	},
	text: {
		title: 'Text',
		text: 'fillText() zeichnet Text mit der in ctx.font angegebenen Schrift. Mit textBaseline = "top" liegt die Position links oben.',
		code: `ctx.font = '700 48px Inter, sans-serif';
ctx.textBaseline = 'top';
ctx.fillText('Hallo Canvas', x, y);
const width = ctx.measureText('Hallo Canvas').width;`
	},
	fill: {
		title: 'Farbeimer (Flood Fill)',
		text: 'getImageData() liefert alle Pixel als Zahlenfeld (RGBA). Ein Scanline-Algorithmus sucht die zusammenhängende Fläche mit ähnlicher Farbe (Toleranz) und füllt sie.',
		code: `const img = ctx.getImageData(0, 0, w, h);
const i = (y * w + x) * 4;      // Index des Pixels
const [r, g, b, a] = img.data.slice(i, i + 4);
// … Nachbarn prüfen, Maske füllen …
ctx.putImageData(result, 0, 0);`
	},
	gradient: {
		title: 'Farbverlauf',
		text: 'Das Canvas kennt lineare, radiale und konische Verläufe. Mit addColorStop() legst du Farben an Positionen von 0 bis 1 fest.',
		code: `const g = ctx.createLinearGradient(x0, y0, x1, y1);
g.addColorStop(0, '#7c6cff');
g.addColorStop(1, '#35d0ba');
ctx.fillStyle = g;
ctx.fillRect(0, 0, w, h);`
	},
	picker: {
		title: 'Pipette',
		text: 'Das Bild wird in ein 1×1-Canvas gezeichnet, das um den gewünschten Punkt verschoben ist. Dann liest getImageData genau dieses eine Pixel.',
		code: `ctx.drawImage(source, -x, -y);   // Pixel (x, y) landet bei (0, 0)
const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;`
	},
	move: {
		title: 'Ebene verschieben',
		text: 'Die Ebene (oder nur der Auswahlinhalt) wird versetzt neu gezeichnet. Beim Ziehen zeigt das Programm nur eine Vorschau, beim Loslassen wird der Inhalt übernommen. Pfeiltasten verschieben um 1 px (Shift: 10 px).',
		code: `ctx.clearRect(0, 0, w, h);
ctx.drawImage(backup, dx, dy);`
	},
	hand: {
		title: 'Ansicht verschieben',
		text: 'Zoom und Verschiebung sind eine Transformationsmatrix: translate() und scale() vor dem Zeichnen. Das Dokument selbst bleibt unverändert.',
		code: `ctx.translate(view.x, view.y);
ctx.scale(view.zoom, view.zoom);
ctx.drawImage(layer, 0, 0);`
	}
};

export const BASICS = [
	{ t: 'Koordinaten', c: `// Ursprung (0, 0) links oben, y wächst nach unten\nctx.fillRect(10, 20, 100, 50);` },
	{ t: 'Pfade', c: `ctx.beginPath();\nctx.moveTo(10, 10);\nctx.lineTo(100, 50);\nctx.stroke();` },
	{ t: 'Zustand speichern', c: `ctx.save();\nctx.globalAlpha = 0.5;\n// … zeichnen …\nctx.restore(); // alles zurück` },
	{ t: 'Mischmodi', c: `ctx.globalCompositeOperation = 'multiply';` },
	{ t: 'Pixel lesen/schreiben', c: `const img = ctx.getImageData(0, 0, w, h);\nimg.data[0] = 255; // rot des ersten Pixels\nctx.putImageData(img, 0, 0);` },
	{ t: 'Transformation', c: `ctx.translate(cx, cy);\nctx.rotate(angle);\nctx.scale(sx, sy);\nctx.drawImage(img, -cx, -cy);` },
	{ t: 'Schatten', c: `ctx.shadowColor = 'rgba(0,0,0,.5)';\nctx.shadowBlur = 12;\nctx.shadowOffsetY = 6;\nctx.drawImage(layer, 0, 0);` },
	{ t: 'Export', c: `canvas.toBlob((blob) => download(blob), 'image/png');` }
];
