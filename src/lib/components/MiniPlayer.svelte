<!--
	Now-playing bar shown everywhere except the current story's own page,
	since leaving the story page no longer stops the audio.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { player } from '$lib/audio/player.svelte';
	import { queue } from '$lib/audio/queue.svelte';

	let { aboveDock = false }: { aboveDock?: boolean } = $props();

	const story = $derived(player.current);
	const visible = $derived(!!story && page.url.pathname !== resolve('/stories/[id]', { id: story.id }));
	const pct = $derived(
		player.duration > 0 ? Math.min(100, (player.currentTime / player.duration) * 100) : 0
	);
</script>

{#if visible && story}
	<div
		class="fixed inset-x-3 z-40 mx-auto max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-slate-900/85 shadow-2xl shadow-black/40 backdrop-blur-xl
		{aboveDock
			? 'bottom-[calc(max(20px,var(--safe-area-bottom))+84px)]'
			: 'bottom-[calc(var(--safe-area-bottom)+12px)]'}"
	>
		<div class="flex items-center gap-3 p-2.5">
			<a href={resolve('/stories/[id]', { id: story.id })} class="flex min-w-0 flex-1 items-center gap-3">
				<img src={story.coverUrl} alt="" class="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-white/10" />
				<span class="min-w-0">
					<span class="block truncate text-sm font-medium text-slate-100">{story.title}</span>
					<span class="block truncate text-xs text-slate-400">
						{#if player.loadError}
							Couldn't load — open to retry
						{:else if queue.next}
							Up next: {queue.next.title}
						{:else}
							Tellah
						{/if}
					</span>
				</span>
			</a>
			<button
				type="button"
				onclick={() => player.togglePlay()}
				disabled={player.isLoading}
				aria-label={player.isPlaying ? 'Pause' : 'Play'}
				class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-300 text-slate-900 transition disabled:opacity-60"
			>
				{#if player.isLoading}
					<svg class="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" opacity="0.3" /><path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
				{:else if player.isPlaying}
					<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" /><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" /></svg>
				{:else}
					<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
				{/if}
			</button>
			{#if queue.next}
				<button
					type="button"
					onclick={() => player.skipToNext()}
					aria-label={`Skip to ${queue.next.title}`}
					class="flex h-11 w-9 shrink-0 items-center justify-center text-slate-300 transition hover:text-white"
				>
					<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14l10-7zM17 5h2v14h-2z" fill="currentColor" /></svg>
				</button>
			{/if}
		</div>
		<div class="h-0.5 bg-slate-700/60">
			<div class="h-full bg-amber-300 transition-[width] duration-300" style="width: {pct}%"></div>
		</div>
	</div>
{/if}
