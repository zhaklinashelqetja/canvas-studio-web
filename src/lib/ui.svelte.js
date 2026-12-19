// Gemeinsamer UI-Zustand (Dialoge, Panels) und kleine Helfer

export const ui = $state({
	dialog: null, // 'new' | 'export' | 'resize' | 'timelapse' | 'keys' | null
	tab: 'paint', // 'paint' | 'layers' | 'filter' | 'history' | 'code'
	panelOpen: false, // schmale Bildschirme: Panel als Overlay
	hideUi: false, // Tab-Taste: Panels ausblenden
	installPrompt: null // beforeinstallprompt-Ereignis (PWA-Installation)
});

/** Öffnet den Dateiwähler und ruft cb mit den gewählten Dateien auf */
export function pickFile(accept, cb) {
	const input = document.createElement('input');
	input.type = 'file';
	input.accept = accept;
	input.onchange = () => {
		if (input.files?.length) cb([...input.files]);
	};
	input.click();
}
