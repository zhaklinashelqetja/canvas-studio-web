<script>
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>Canvas Studio – Zeichnen mit dem HTML Canvas</title>
</svelte:head>

{@render children()}
