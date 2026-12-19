// Canvas braucht den Browser (document, Pointer-Events) → reine Client-App.
// Prerender erzeugt trotzdem statische HTML-Hüllen für alle Routen.
export const ssr = false;
export const prerender = true;
export const trailingSlash = 'never';
