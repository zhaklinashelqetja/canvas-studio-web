import adapter from '@sveltejs/adapter-static';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		// Statischer Export: läuft auf Vercel, Netlify, GitHub Pages usw.
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: '404.html',
			precompress: false,
			strict: false
		}),
		// Service Worker (Offline-Betrieb) nur in der gebauten Version – im Dev-Server würde er nur stören
		serviceWorker: { register: process.env.NODE_ENV === 'production' },
		// Für GitHub Pages: BASE_PATH=/repo-name npm run build
		paths: {
			base: process.env.BASE_PATH ?? ''
		}
	}
};

export default config;
