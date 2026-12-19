<script>
	// Verlaufsliste: Klick springt zu einem früheren Zustand
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import Icon from './Icon.svelte';
</script>

<div class="space-y-3">
	<div class="flex items-center justify-between">
		<h3 class="text-xs font-semibold uppercase tracking-wide text-muted">Verlauf</h3>
		<div class="flex gap-1">
			<button class="icon-btn" disabled={!s.canUndo} onclick={() => s.undo()} title="Rückgängig (Strg+Z)" aria-label="Rückgängig"><Icon name="undo" size={16} /></button>
			<button class="icon-btn" disabled={!s.canRedo} onclick={() => s.redo()} title="Wiederholen (Strg+Y)" aria-label="Wiederholen"><Icon name="redo" size={16} /></button>
		</div>
	</div>
	<ol class="space-y-0.5 text-xs">
		<li>
			<button class="w-full rounded-lg px-2 py-1.5 text-left {s.hist.pos === 0 ? 'bg-accent/15 text-text' : 'text-muted hover:bg-surface-2'}" onclick={() => s.jumpTo(0)}>Anfang</button>
		</li>
		{#each s.hist.labels as label, i}
			<li>
				<button
					class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left {s.hist.pos === i + 1 ? 'bg-accent/15 text-text' : i + 1 > s.hist.pos ? 'text-muted/50 hover:bg-surface-2' : 'text-muted hover:bg-surface-2'}"
					onclick={() => s.jumpTo(i + 1)}
				>
					<span class="w-5 font-mono text-[10px] opacity-60">{i + 1}</span>{label}
				</button>
			</li>
		{/each}
	</ol>
	<p class="text-[11px] text-muted">Es werden die letzten 100 Schritte gespeichert.</p>
</div>
