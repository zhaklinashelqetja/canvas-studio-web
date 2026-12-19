<script>
	import { studio as s, BLEND_MODES } from '$lib/engine/studio.svelte.js';
	import Icon from './Icon.svelte';
	import LayerThumb from './LayerThumb.svelte';
	import Slider from './Slider.svelte';

	let renaming = $state(null);
	const active = $derived(s.layer);
	const reversed = $derived([...s.layers].reverse()); // oberste Ebene zuerst

	function finishRename(e, id) {
		s.renameLayer(id, e.currentTarget.value);
		renaming = null;
	}
</script>

<div class="space-y-3">
	<div class="flex items-center justify-between">
		<h3 class="text-xs font-semibold uppercase tracking-wide text-muted">Ebenen · {s.layers.length}</h3>
		<button class="btn btn-primary h-7" onclick={() => s.addLayer()} title="Neue Ebene (Alt+N)"><Icon name="plus" size={14} />Neu</button>
	</div>

	<ul class="space-y-1" aria-label="Ebenenliste">
		{#each reversed as L (L.id)}
			<li>
				<div
					class="group flex w-full items-center gap-2 rounded-xl border p-1.5 text-left transition-colors {L.id === s.activeId ? 'border-accent bg-accent/10' : 'border-transparent hover:bg-surface-2'}"
					role="button"
					tabindex="0"
					onclick={() => s.selectLayer(L.id)}
					onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && (e.preventDefault(), s.selectLayer(L.id))}
				>
					<button
						class="icon-btn h-7 w-7 {L.visible ? '' : 'on'}"
						title={L.visible ? 'Ausblenden' : 'Einblenden'}
						aria-label={L.visible ? 'Ebene ausblenden' : 'Ebene einblenden'}
						onclick={(e) => (e.stopPropagation(), s.setLayerProp(L.id, 'visible', !L.visible, L.visible ? 'Ebene ausblenden' : 'Ebene einblenden'))}
					>
						<Icon name={L.visible ? 'eye' : 'eye-off'} size={16} />
					</button>
					<LayerThumb layer={L} />
					<div class="min-w-0 flex-1">
						{#if renaming === L.id}
							<!-- svelte-ignore a11y_autofocus -->
							<input
								class="input h-7"
								value={L.name}
								autofocus
								onclick={(e) => e.stopPropagation()}
								onblur={(e) => finishRename(e, L.id)}
								onkeydown={(e) => {
									e.stopPropagation();
									if (e.key === 'Enter') e.currentTarget.blur();
									if (e.key === 'Escape') renaming = null;
								}}
							/>
						{:else}
							<div class="truncate text-xs font-medium" ondblclick={() => (renaming = L.id)} role="presentation" title="Doppelklick zum Umbenennen">{L.name}</div>
							<div class="text-[10px] text-muted">{Math.round(L.opacity * 100)}% · {BLEND_MODES.find(([v]) => v === L.blend)?.[1]}</div>
						{/if}
					</div>
					<button
						class="icon-btn h-7 w-7 {L.locked ? 'on' : ''}"
						title={L.locked ? 'Entsperren' : 'Sperren'}
						aria-label={L.locked ? 'Ebene entsperren' : 'Ebene sperren'}
						onclick={(e) => (e.stopPropagation(), s.setLayerProp(L.id, 'locked', !L.locked, L.locked ? 'Ebene entsperren' : 'Ebene sperren'))}
					>
						<Icon name={L.locked ? 'lock' : 'unlock'} size={15} />
					</button>
				</div>
			</li>
		{/each}
	</ul>

	{#if active}
		<div class="space-y-2 rounded-xl border border-line bg-surface-2/60 p-3">
			<Slider label="Deckkraft der Ebene" value={active.opacity} min={0} max={1} step={0.01} factor={100} unit="%" oninput={(v) => ((active.opacity = v), s.requestRender())} onchange={() => s.touch()} />
			<label class="block">
				<span class="mb-0.5 block text-[11px] text-muted">Mischmodus</span>
				<select class="input" value={active.blend} onchange={(e) => s.setLayerProp(active.id, 'blend', e.currentTarget.value, 'Mischmodus')}>
					{#each BLEND_MODES as [v, l]}<option value={v}>{l}</option>{/each}
				</select>
			</label>
		</div>

		<div class="grid grid-cols-4 gap-1">
			<button class="btn px-0" title="Nach oben" aria-label="Ebene nach oben" onclick={() => s.moveLayer(active.id, 1)}><Icon name="chevron-up" size={16} /></button>
			<button class="btn px-0" title="Nach unten" aria-label="Ebene nach unten" onclick={() => s.moveLayer(active.id, -1)}><Icon name="chevron-down" size={16} /></button>
			<button class="btn px-0" title="Duplizieren (Strg+J)" aria-label="Ebene duplizieren" onclick={() => s.duplicateLayer()}><Icon name="copy" size={16} /></button>
			<button class="btn px-0" title="Mit darunterliegender vereinen" aria-label="Nach unten vereinen" onclick={() => s.mergeDown()}><Icon name="merge" size={16} /></button>
			<button class="btn px-0" title="Horizontal spiegeln" aria-label="Horizontal spiegeln" onclick={() => s.flipLayer('h')}><Icon name="flip-h" size={16} /></button>
			<button class="btn px-0" title="Vertikal spiegeln" aria-label="Vertikal spiegeln" onclick={() => s.flipLayer('v')}><Icon name="flip-v" size={16} /></button>
			<button class="btn px-0" title="Ebene leeren (Entf)" aria-label="Ebene leeren" onclick={() => s.clearLayer()}><Icon name="eraser" size={16} /></button>
			<button class="btn btn-danger px-0" title="Ebene löschen" aria-label="Ebene löschen" onclick={() => s.deleteLayer()}><Icon name="trash" size={16} /></button>
		</div>
	{/if}
</div>
