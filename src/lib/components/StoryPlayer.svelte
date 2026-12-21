<script lang="ts">
	// View only — the engine is $lib/audio/player.svelte.ts, so playback keeps
	// going when you leave this page and can move on through Up Next.
	import { player } from '$lib/audio/player.svelte';
	import type { PlayableStory } from '$lib/audio/types';

	interface Props {
		story: PlayableStory;
		/** Saved position to start from if this story isn't the one loaded. */
		resumeAt?: number | null;
	}

	let { story, resumeAt = null }: Props = $props();

	// Is the global player on THIS story? If not (nothing loaded, or another
	// story is playing), we show this story's saved position and the first tap
	// on play takes over.
	const isCurrent = $derived(player.current?.id === story.id);
	const isPlaying = $derived(isCurrent && player.isPlaying);
	const isLoading = $derived(isCurrent && player.isLoading);
	const currentTime = $derived(isCurrent ? player.currentTime : (resumeAt ?? 0));
	const duration = $derived(
		isCurrent && player.duration > 0 ? player.duration : story.durationSeconds
	);
	const loadError = $derived(isCurrent ? player.loadError : null);
	const stalled = $derived(isCurrent && player.stalled);

	function togglePlay() {
		if (isCurrent) player.togglePlay();
		else player.load(story, { autoplay: true, seekTo: resumeAt });
	}

	function seekTo(seconds: number) {
		if (isCurrent) player.seekTo(seconds);
		else player.load(story, { autoplay: true, seekTo: seconds });
	}

	const SKIP_SECONDS = 15;

	// While a finger is on the progress bar we show where it is, and only
	// seek once it lifts — not on every pixel of the drag.
	let scrubTime = $state<number | null>(null);
	const shownTime = $derived(scrubTime ?? currentTime);
	const pct = $derived(duration > 0 ? Math.min(100, (shownTime / duration) * 100) : 0);

	// Called from both pointerup and change: a drag that ends where it began
	// fires no change event, and a quick tap can fire change after pointerup.
	function commitScrub() {
		if (scrubTime === null) return;
		const target = scrubTime;
		scrubTime = null;
		seekTo(target);
	}

	function retry() {
		player.retry();
	}

	function formatTime(seconds: number): string {
		const mins = Math.floor(seconds / 60);
		const secs = Math.floor(seconds % 60);
		return `${mins}:${secs.toString().padStart(2, '0')}`;
	}
</script>

{#snippet skipButton(delta: number)}
	<button
		type="button"
		onclick={() => player.seekTo(player.currentTime + delta)}
		disabled={!isCurrent || isLoading}
		aria-label={`Skip ${delta < 0 ? 'back' : 'forward'} ${Math.abs(delta)} seconds`}
		class="relative flex h-12 w-12 items-center justify-center rounded-full text-slate-200 transition active:scale-95 disabled:opacity-40"
	>
		<svg
			class="h-10 w-10 {delta > 0 ? '-scale-x-100' : ''}"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.5"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M12 4a8.5 8.5 0 1 1-8 5.6" />
			<path d="M14.5 1.5 12 4l2.5 2.5" />
		</svg>
		<span class="absolute text-[10px] font-semibold tabular-nums">{Math.abs(delta)}</span>
	</button>
{/snippet}

<div class="rounded-2xl border border-white/10 bg-slate-900/40 p-6 backdrop-blur-md">
	<div class="mb-8 flex items-center justify-center gap-8">
		{@render skipButton(-SKIP_SECONDS)}
		<button
			type="button"
			onclick={togglePlay}
			aria-label={isLoading ? 'Loading' : isPlaying ? 'Pause' : 'Play'}
			disabled={isLoading}
			class="group relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-tr from-amber-300 to-amber-400 text-slate-900 transition-all duration-300 hover:scale-105 hover:shadow-lg hover:shadow-amber-500/25 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
		>
			{#if isLoading}
				<svg class="h-8 w-8 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" opacity="0.3" />
					<path
						d="M12 2a10 10 0 0 1 10 10"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
					/>
				</svg>
			{:else if isPlaying}
				<svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<rect x="6" y="4" width="4" height="16" fill="currentColor" rx="1" />
					<rect x="14" y="4" width="4" height="16" fill="currentColor" rx="1" />
				</svg>
			{:else}
				<svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path d="M8 5v14l11-7z" fill="currentColor" />
				</svg>
			{/if}
		</button>
		{@render skipButton(SKIP_SECONDS)}
	</div>

	<div>
		<div class="mb-1 flex justify-between text-sm text-slate-300 tabular-nums">
			<span>{formatTime(shownTime)}</span>
			<span>{formatTime(duration)}</span>
		</div>
		<!-- Native range input: drag, tap, arrow keys and TalkBack all come free. -->
		<input
			type="range"
			class="scrubber"
			min="0"
			max={duration}
			step="1"
			value={shownTime}
			disabled={duration === 0}
			aria-label="Position in story"
			aria-valuetext={`${formatTime(shownTime)} of ${formatTime(duration)}`}
			style:--pct="{pct}%"
			oninput={(e) => (scrubTime = e.currentTarget.valueAsNumber)}
			onchange={commitScrub}
			onpointerup={commitScrub}
			onpointercancel={() => (scrubTime = null)}
		/>
	</div>
	{#if loadError || stalled}
		<div
			role="alert"
			class="mt-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm {loadError
				? 'border-red-500/30 bg-red-500/10 text-red-200'
				: 'border-amber-400/30 bg-amber-400/10 text-amber-100'}"
		>
			<span>{loadError ?? 'Still loading… your connection may be slow.'}</span>
			<button
				onclick={retry}
				class="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 font-medium text-white transition hover:bg-white/20"
			>
				Retry
			</button>
		</div>
	{/if}
</div>

<style>
	/* 32px tall touch area around a slim 8px track. */
	.scrubber {
		display: block;
		width: 100%;
		height: 32px;
		margin: 0;
		appearance: none;
		background: transparent;
		cursor: pointer;
		touch-action: pan-y;
	}
	.scrubber:focus-visible {
		outline: 2px solid #fcd34d;
		outline-offset: 2px;
		border-radius: 8px;
	}
	.scrubber::-webkit-slider-runnable-track {
		height: 8px;
		border-radius: 999px;
		background: linear-gradient(to right, #fcd34d var(--pct), rgb(51 65 85 / 0.6) var(--pct));
	}
	.scrubber::-webkit-slider-thumb {
		appearance: none;
		width: 18px;
		height: 18px;
		margin-top: -5px;
		border: 0;
		border-radius: 999px;
		background: #fcd34d;
	}
	.scrubber::-moz-range-track {
		height: 8px;
		border-radius: 999px;
		background: linear-gradient(to right, #fcd34d var(--pct), rgb(51 65 85 / 0.6) var(--pct));
	}
	.scrubber::-moz-range-thumb {
		width: 18px;
		height: 18px;
		border: 0;
		border-radius: 999px;
		background: #fcd34d;
	}
</style>
