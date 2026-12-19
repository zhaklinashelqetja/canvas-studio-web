/// <reference types="@sveltejs/kit" />
// Service Worker: lädt beim ersten Besuch alle Dateien in den Cache,
// danach läuft Canvas Studio auch ohne Internet (Offline-App).

import { build, files, prerendered, version } from '$service-worker';

const CACHE = `canvas-studio-${version}`;
const ASSETS = [...build, ...files, ...prerendered];
// Im Dev-Server ist `build` leer – dort soll der Service Worker nichts tun
const DEV = build.length === 0;

self.addEventListener('install', (event) => {
	if (DEV) return;
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(ASSETS))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	if (DEV) return;
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	if (DEV || event.request.method !== 'GET') return;
	const url = new URL(event.request.url);
	if (url.origin !== self.location.origin) return;

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			const hit = await cache.match(event.request, { ignoreSearch: true });
			if (hit) return hit;
			try {
				return await fetch(event.request);
			} catch (err) {
				// offline: Seitenaufrufe auf die gecachte Startseite umleiten
				if (event.request.mode === 'navigate') {
					const page = await cache.match(prerendered[0] ?? '/');
					if (page) return page;
				}
				throw err;
			}
		})()
	);
});
