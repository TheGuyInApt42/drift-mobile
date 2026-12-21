<!--
	Add / remove a story from Up Next.
	Pass `story` when you already have the details (story page), or just
	`storyId` from a card — the queue fetches the audio URL itself.
	`compact` = for overlaying on cover cards: icon only on phones, pill from `sm` up.
-->
<script lang="ts">
	import { queue } from '$lib/audio/queue.svelte';
	import { player } from '$lib/audio/player.svelte';
	import type { PlayableStory } from '$lib/audio/types';

	interface Props {
		storyId: string;
		story?: PlayableStory;
		title?: string;
		compact?: boolean;
	}

	let { storyId, story, title = '', compact = false }: Props = $props();

	const inQueue = $derived(queue.has(storyId));
	const busy = $derived(queue.isAdding(storyId));
	const isCurrent = $derived(player.current?.id === storyId);
	let failed = $state(false);

	async function toggle(e: MouseEvent) {
		// Lives on top of card links — never let the tap fall through.
		e.preventDefault();
		e.stopPropagation();
		failed = false;
		if (inQueue) return queue.remove(storyId);
		if (story) return queue.add(story);
		failed = !(await queue.addById(storyId));
	}
</script>

{#if !isCurrent}
	<button
		type="button"
		onclick={toggle}
		disabled={busy}
		aria-pressed={inQueue}
		aria-label={inQueue ? `Remove ${title} from Up Next` : `Add ${title} to Up Next`}
		class={compact
			? `inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-3 text-xs ring-1 ring-white/10 transition disabled:opacity-60 ${
					inQueue ? 'bg-amber-300 text-slate-900' : 'bg-slate-900/70 hover:bg-slate-900/90'
				}`
			: `inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm ring-1 backdrop-blur-md transition disabled:opacity-60 ${
					inQueue
						? 'bg-amber-500/20 text-amber-300 ring-amber-500/30'
						: 'bg-slate-800/60 text-slate-300 ring-white/10 hover:bg-slate-800/80'
				}`}
	>
		<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" class={busy ? 'animate-pulse' : ''}>
			{#if inQueue}
				<path d="M5 12.5 10 17l9-10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
			{:else}
				<path d="M4 6h11M4 12h11M4 18h7M18 14v8M14 18h8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
			{/if}
		</svg>
		{#if failed && !busy}
			{compact ? 'Retry' : 'Try again'}
		{:else}
			<span class={compact ? 'max-sm:hidden' : ''}>
				{#if busy}Adding…{:else if inQueue}{compact ? 'Queued' : 'In Up Next'}{:else}{compact ? 'Queue' : 'Up Next'}{/if}
			</span>
		{/if}
	</button>
{/if}
