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

	function retry() {
		player.retry();
	}

	function formatTime(seconds: number): string {
		const mins = Math.floor(seconds / 60);
		const secs = Math.floor(seconds % 60);
		return `${mins}:${secs.toString().padStart(2, '0')}`;
	}
</script>

<div class="rounded-2xl border border-white/10 bg-slate-900/40 p-6 backdrop-blur-md">
	<div class="mb-8 flex items-center justify-center">
		<button
			onclick={togglePlay}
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
	</div>

	<div>
		<div class="mb-3 flex justify-between text-sm text-slate-300">
			<span>{formatTime(currentTime)}</span>
			<span>{formatTime(duration)}</span>
		</div>
		<div
			class="group h-3 w-full cursor-pointer rounded-full bg-slate-700/50 transition-all hover:h-4"
			role="slider"
			tabindex="0"
			aria-label="Audio progress bar"
			aria-valuemin="0"
			aria-valuemax={duration}
			aria-valuenow={currentTime}
			onclick={(e) => {
				if (duration === 0) return;
				const rect = e.currentTarget.getBoundingClientRect();
				const x = e.clientX - rect.left;
				const percentage = x / rect.width;
				seekTo(percentage * duration);
			}}
			onkeydown={(e) => {
				if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
					e.preventDefault();
					const step = duration * 0.05;
					const newTime =
						e.key === 'ArrowLeft'
							? Math.max(0, currentTime - step)
							: Math.min(duration, currentTime + step);
					seekTo(newTime);
				}
			}}
		>
			<div
				class="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-400 transition-all duration-300 group-hover:shadow-lg group-hover:shadow-amber-500/25"
				style="width: {duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%"
			></div>
		</div>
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