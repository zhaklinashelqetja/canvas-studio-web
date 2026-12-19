<script>
	// "Hinter den Kulissen": zeigt die Canvas-API des aktiven Werkzeugs
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import { BASICS, SNIPPETS } from '$lib/engine/docs.js';
	import Icon from './Icon.svelte';

	const sn = $derived(SNIPPETS[s.tool]);
	let copied = $state('');

	async function copy(text) {
		try {
			await navigator.clipboard.writeText(text);
			copied = text;
			setTimeout(() => (copied = ''), 1400);
		} catch {
			/* ignorieren */
		}
	}
</script>

{#snippet block(code)}
	<div class="relative">
		<pre class="overflow-x-auto rounded-xl border border-line bg-stage p-3 pr-10 font-mono text-[11px] leading-relaxed text-text">{code}</pre>
		<button class="icon-btn absolute right-1 top-1 h-7 w-7 bg-surface/80" onclick={() => copy(code)} aria-label="Code kopieren" title="Kopieren">
			<Icon name={copied === code ? 'check' : 'copy'} size={14} />
		</button>
	</div>
{/snippet}

<div class="space-y-4">
	<section class="space-y-2">
		<h3 class="text-xs font-semibold uppercase tracking-wide text-muted">So funktioniert „{sn?.title}“</h3>
		<p class="text-xs leading-relaxed">{sn?.text}</p>
		{@render block(sn?.code ?? '')}
		<p class="text-[11px] text-muted">Wähle ein anderes Werkzeug, um dessen Code zu sehen.</p>
	</section>
	<section class="space-y-2 border-t border-line pt-4">
		<h3 class="text-xs font-semibold uppercase tracking-wide text-muted">Canvas-Grundlagen</h3>
		{#each BASICS as b}
			<div>
				<div class="mb-1 text-xs font-medium">{b.t}</div>
				{@render block(b.c)}
			</div>
		{/each}
	</section>
</div>
