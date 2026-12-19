<script>
	// Dropdown-Menü für die Kopfleiste
	let { label, items, icon } = $props();
	let open = $state(false);
	let root = $state();
</script>

<svelte:window
	onpointerdown={(e) => open && root && !root.contains(e.target) && (open = false)}
	onkeydown={(e) => e.key === 'Escape' && (open = false)}
/>

<div class="relative" bind:this={root}>
	<button class="btn {open ? 'border-accent' : ''}" aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}>{label}</button>
	{#if open}
		<div class="pop-in absolute left-0 top-full z-40 mt-1 w-64 rounded-xl border border-line bg-surface p-1 shadow-2xl" role="menu">
			{#each items as it}
				{#if it.sep}
					<div class="my-1 h-px bg-line"></div>
				{:else}
					<button
						role="menuitem"
						class="flex min-h-8 w-full items-center justify-between rounded-lg px-3 py-1 text-left text-xs hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
						disabled={it.disabled}
						onclick={() => ((open = false), it.run())}
					>
						<span>{it.label}</span>
						{#if it.keys}<kbd>{it.keys}</kbd>{/if}
					</button>
				{/if}
			{/each}
		</div>
	{/if}
</div>
