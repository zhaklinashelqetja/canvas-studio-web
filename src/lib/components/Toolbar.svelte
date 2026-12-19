<script>
	import { studio as s } from '$lib/engine/studio.svelte.js';
	import { TOOL_GROUPS, TOOL_MAP } from '$lib/engine/tools.js';
	import Icon from './Icon.svelte';
</script>

<nav class="flex h-full w-14 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-line bg-surface py-2" aria-label="Werkzeuge">
	{#each TOOL_GROUPS as group, gi}
		{#if gi > 0}<div class="my-0.5 h-px w-7 shrink-0 bg-line"></div>{/if}
		{#each group as id}
			{@const t = TOOL_MAP[id]}
			<button
				class="icon-btn h-8 w-8 shrink-0 {s.tool === id ? 'on' : ''}"
				title="{t.label} ({t.key})"
				aria-label={t.label}
				aria-pressed={s.tool === id}
				onclick={() => s.setTool(id)}
			>
				<Icon name={t.icon} size={18} />
			</button>
		{/each}
	{/each}

	<!-- Farbfelder: Farbe 1 vorne, Farbe 2 hinten -->
	<div class="mt-auto flex flex-col items-center gap-1 pt-3">
		<div class="relative h-11 w-11">
			<button class="absolute bottom-0 right-0 h-7 w-7 rounded-md border-2 border-line" style="background:{s.color2}" title="Farbe 2" aria-label="Farbe 2 wählen" onclick={() => s.swapColors()}></button>
			<button class="absolute left-0 top-0 h-7 w-7 rounded-md border-2 border-text/70 shadow" style="background:{s.color}" title="Farbe 1" aria-label="Farbe 1"></button>
		</div>
		<button class="text-[10px] text-muted hover:text-text" onclick={() => s.swapColors()} title="Tauschen (X)">⇄ X</button>
	</div>
</nav>
