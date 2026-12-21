<!--
	The Up Next list: play an item now, reorder with up/down, remove, clear.
	Buttons instead of drag-to-reorder — reliable with touch and screen readers.
-->
<script lang="ts">
	import { queue } from '$lib/audio/queue.svelte';
	import { player } from '$lib/audio/player.svelte';
	import type { PlayableStory } from '$lib/audio/types';

	function playNow(item: PlayableStory) {
		player.load(item, { autoplay: true, seekTo: player.resumePositionFor(item.id) });
	}

	const btn =
		'flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-200 disabled:opacity-30 disabled:hover:bg-transparent';
</script>

{#if queue.items.length}
	<section class="mt-6 rounded-2xl border border-slate-800/80 bg-slate-900/30 p-5 backdrop-blur-sm">
		<div class="mb-3 flex items-center justify-between">
			<h3 class="text-xs font-bold tracking-wider text-slate-400 uppercase">
				Up Next · {queue.items.length}
			</h3>
			<button
				type="button"
				onclick={() => queue.clear()}
				class="text-xs text-slate-500 transition hover:text-slate-300">Clear</button
			>
		</div>
		<ol class="space-y-1">
			{#each queue.items as item, i (item.id)}
				<li class="flex items-center gap-3 rounded-xl px-2 py-1.5">
					<button
						type="button"
						onclick={() => playNow(item)}
						class="flex min-w-0 flex-1 items-center gap-3 text-left"
						aria-label={`Play ${item.title} now`}
					>
						<img src={item.coverUrl} alt="" class="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-white/10" />
						<span class="min-w-0">
							<span class="block truncate text-sm text-slate-200">{item.title}</span>
							<span class="block text-xs text-slate-500">{Math.ceil(item.durationSeconds / 60)} min</span>
						</span>
					</button>
					<button type="button" class={btn} disabled={i === 0} onclick={() => queue.move(item.id, -1)} aria-label={`Move ${item.title} up`}>
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 15 6-6 6 6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" /></svg>
					</button>
					<button type="button" class={btn} disabled={i === queue.items.length - 1} onclick={() => queue.move(item.id, 1)} aria-label={`Move ${item.title} down`}>
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" /></svg>
					</button>
					<button type="button" class={btn} onclick={() => queue.remove(item.id)} aria-label={`Remove ${item.title} from Up Next`}>
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" /></svg>
					</button>
				</li>
			{/each}
		</ol>
	</section>
{/if}
