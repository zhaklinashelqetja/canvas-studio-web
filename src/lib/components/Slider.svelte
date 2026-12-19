<script>
	// Beschrifteter Schieberegler mit Zahlenanzeige
	let { label, value = $bindable(), min = 0, max = 100, step = 1, unit = '', factor = 1, oninput, onchange } = $props();
	const pct = $derived(((value - min) / (max - min)) * 100);
	const shown = $derived(Math.round(value * factor * 10) / 10);
</script>

<label class="block">
	<div class="mb-0.5 flex items-center justify-between text-[11px] text-muted">
		<span>{label}</span>
		<span class="font-mono text-text">{shown}{unit}</span>
	</div>
	<input
		type="range"
		class="slider w-full"
		{min}
		{max}
		{step}
		bind:value
		style="--pct:{pct}%"
		oninput={(e) => oninput?.(+e.currentTarget.value)}
		onchange={(e) => onchange?.(+e.currentTarget.value)}
	/>
</label>
