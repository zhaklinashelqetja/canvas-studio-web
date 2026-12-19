# Canvas Studio

Ein modernes Zeichenprogramm im Browser – gebaut mit dem **HTML-Canvas-API**, **SvelteKit (Svelte 5)** und **Tailwind CSS 4**. Schulprojekt zum Thema *HTML Canvas*.

## Funktionen

**Zeichnen**
- **20 Werkzeuge:** Pinsel (weich, Stiftdruck, Glättung, Dynamik mit Abstand/Streuung/Größen-Zufall), Stift, Marker, Spraydose, Radierer, Linie, Pfeil, Rechteck (Eckenradius), Ellipse, Vieleck/Stern, Text, Farbeimer (Flood Fill), Farbverlauf (linear/radial/konisch), Pipette, Verschieben, Hand
- **Symmetrie-Zeichnen** (horizontal, vertikal, vierfach), Raster, Zoom/Pan, Pinch-Zoom auf Touch-Geräten
- **Farbwähler** mit eigener Farbfläche, Hex, Palette, zuletzt verwendet, Pipette

**Auswahl**
- **Rechteck, Ellipse, Lasso, Zauberstab** – hinzufügen (Shift), abziehen (Alt), umkehren, erweitern/verkleinern, weiche Kante
- Alle Werkzeuge, Filter und Effekte wirken nur innerhalb der Auswahl (animierte Auswahllinie)
- Kopieren, Ausschneiden, Einfügen, Löschen, Füllen, Umranden, **Auf Auswahl zuschneiden**
- Verschieben des Auswahlinhalts mit Maus oder Pfeiltasten

**Ebenen & Anpassungen**
- Ebenen: hinzufügen, löschen, duplizieren, vereinen, sortieren, umbenennen, sperren, ausblenden, Deckkraft, 16 Mischmodi, spiegeln
- **Transformieren** mit Live-Vorschau: Skalieren, Drehen, Spiegeln, Versatz (Ebene oder Auswahl); Arbeitsfläche drehen
- **Tonwertkorrektur** mit Histogramm, Auto-Kontrast und Live-Vorschau
- **Filter** mit Live-Vorschau und Presets; **Pixel-Effekte** (Verpixeln, Posterisieren, Schwellwert, Filmkorn, Schärfen, Kantenerkennung, Vignette)
- **Ebeneneffekte:** Schlagschatten, Leuchten, Kontur

**Projekt**
- **Undo/Redo** (100 Schritte, speichert nur geänderte Bildausschnitte) mit klickbarer Verlaufsliste
- **Export:** PNG, JPG, WebP (0.5×–3×), Zwischenablage, **Zeitraffer-Video (WebM)** aus dem Verlauf
- Bilder per Drag & Drop oder Strg+V einfügen, eigenes Projektformat `.canvasstudio`
- **Autosave** (IndexedDB), **installierbare Offline-App (PWA)**, Hell-/Dunkel-Design
- **Code-Ansicht:** zeigt zu jedem Werkzeug die verwendete Canvas-API – ideal für Präsentation und Tutorial

## Starten

```bash
npm install
npm run dev        # Entwicklungsserver
npm run build      # statische Seite nach /build
npm run preview    # Build lokal testen
npm run check      # svelte-check
```

Benötigt Node.js ≥ 20.19.

## Online stellen (Online-Preview)

Das Projekt ist eine statische Seite (`adapter-static`) und läuft überall:

- **Vercel / Netlify / Cloudflare Pages:** Repository verbinden, Build-Befehl `npm run build`, Ausgabeordner `build`.
- **GitHub Pages:** mit Unterpfad bauen, z. B. `BASE_PATH=/mein-repo npm run build`, dann den Ordner `build` veröffentlichen (eine leere Datei `.nojekyll` hineinlegen).

## Projektstruktur

```
src/
├─ app.css                      Design-Variablen, Tailwind, wiederverwendbare Klassen
├─ service-worker.js            Offline-Cache (PWA)
├─ routes/+page.svelte          Layout, Tastenkürzel, Einfügen/Drag & Drop
└─ lib/
   ├─ engine/
   │  ├─ studio.svelte.js       Zustand + Engine (Ebenen, Verlauf, Rendering, Export, Autosave)
   │  ├─ tools.js               Werkzeuge (Metadaten + Zeichen-Handler)
   │  ├─ selection.js           Auswahl: Maske, Umriss, Kopieren, Verschieben, Clipping
   │  ├─ adjust.js              Tonwert, Ebeneneffekte, Transformieren, Zeitraffer
   │  ├─ fill.js                Flood-Fill (Scanline-Algorithmus)
   │  ├─ filters.js             Filter, Pixel-Effekte, Tonwert-LUT, Histogramm
   │  ├─ storage.js             IndexedDB, Download-Helfer
   │  └─ docs.js                Texte der Code-Ansicht
   ├─ components/               UI (Stage, Toolbar, Panels, Dialoge …)
   ├─ color.js                  Farb-Umrechnung (Hex/RGB/HSV)
   └─ icons.js, ui.svelte.js
```

## Wie es funktioniert (Kurzfassung)

1. **Ebenen = Offscreen-Canvas.** Das sichtbare Bild entsteht, indem alle Ebenen mit `globalAlpha` und `globalCompositeOperation` auf das Anzeige-Canvas gezeichnet werden.
2. **Striche gehen zuerst in einen Zwischenpuffer** und werden beim Loslassen mit der gewünschten Deckkraft übernommen – so bleibt die Deckkraft gleichmäßig.
3. **Undo/Redo** merkt sich nur den geänderten Rechteckbereich (`getImageData` / `putImageData`).
4. **Zoom und Verschieben** sind eine Transformationsmatrix (`translate`, `scale`); das Dokument bleibt unverändert.
5. **Auswahl = Maske.** Eine Auswahl ist ein Alpha-Canvas in Dokumentgröße. Striche, Füllungen, Filter und Effekte werden mit `destination-in` auf diese Maske begrenzt; die Auswahllinie („Marching Ants“) entsteht aus den Pixelkanten der Maske als `Path2D`.
6. **Zeitraffer:** Der Verlauf wird zurückgespult und Schritt für Schritt abgespielt, dabei nimmt `MediaRecorder` ein verstecktes Canvas (`captureStream`) als WebM auf.
7. **Reaktivität:** Svelte-5-Runes (`$state`) steuern die Oberfläche, das Zeichnen läuft imperativ über `requestAnimationFrame`.

## Tastenkürzel (Auszug)

`B` Pinsel · `E` Radierer · `R` Rechteck · `T` Text · `G` Füllen · `I` Pipette · `M` `C` `A` `F` Auswahl-Werkzeuge · `[` `]` Größe · `1…0` Deckkraft · `X` Farben tauschen · `Leertaste` Hand · `Strg+Z/Y` Undo/Redo · `Strg+A/D/I` Auswahl · `Strg+C/X/V` Kopieren/Ausschneiden/Einfügen · `Strg+T` Transformieren · `Strg+S` speichern · `Strg+E` exportieren · `?` alle Kürzel

## Hinweise

- Maximale Bildgröße: 4096 × 4096 px (16 Megapixel).
- Der Autosave liegt nur im Browser; für eine Sicherung „Projekt speichern“ verwenden.
- Mit `?debug` an der Adresse (z. B. `http://localhost:5173/?debug`) ist die Engine in der Browser-Konsole als `studio` erreichbar – nützlich für Live-Demos, z. B. `studio.layers` oder `studio.selectAll()`.
- Der Zeitraffer-Export braucht einen Browser mit `MediaRecorder` (Chrome, Edge, Firefox). Er nutzt die letzten 100 Verlaufsschritte.
- Die Offline-Funktion (Service Worker) ist nur in der gebauten Version aktiv (`npm run build` + `npm run preview` bzw. online), nicht im Dev-Server.
# canvas-studio-web
