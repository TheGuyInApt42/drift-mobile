<script lang="ts">
	import { resolve } from '$app/paths';
	import { afterNavigate, goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';

	import StoryPlayer from '$lib/components/StoryPlayer.svelte';
	import AmbientToggle from '$lib/components/AmbientToggle.svelte';
	import AmbientAnimations from '$lib/components/AmbientAnimations.svelte';
	import NotificationToast from '$lib/components/NotificationToast.svelte';
	import QueueButton from '$lib/components/QueueButton.svelte';
	import UpNext from '$lib/components/UpNext.svelte';
	import { ambient } from '$lib/state/ambient.svelte';
	import { progressStore } from '$lib/stores/progress.svelte';
	import { player } from '$lib/audio/player.svelte';
	import { toPlayable, type PlayableStory } from '$lib/audio/types';

	interface Story {
		id: string;
		title: string;
		subtitle: string | null;
		duration_min: number;
		cover_url: string;
	}

	// Single row — the whole story is one file.
	interface Track {
		id: number;
		story_id: string;
		track_order: number;
		title: string;
		audio_url: string;
		duration_seconds: number;
	}

	// Timestamp offsets within the single audio file.
	interface Chapter {
		id: number;
		story_id: string;
		chapter_order: number;
		title: string;
		start_seconds: number;
	}

	let { data } = $props();
	let story: Story = $derived(data.story);
	let tracks: Track[] = $derived(data.tracks);
	// Titles are stored as "Scene 1: …"; the list already numbers them.
	let chapters: Chapter[] = $derived(
		(data.chapters ?? []).map((c: Chapter) => ({
			...c,
			title: c.title.replace(/^scene\s+\d+\s*[:.–-]\s*/i, '')
		}))
	);
	let tags: string[] = $derived(data.tags);

	// What the global player needs to play this story.
	let playable: PlayableStory | null = $derived(toPlayable(data));

	// Playback (and progress saving) lives in $lib/audio/player — this page
	// only shows it. "Current" = the player is on this story right now.
	const isCurrent = $derived(player.current?.id === story?.id);
	const isPlaying = $derived(isCurrent && player.isPlaying);

	// Saved position, used until this story becomes the current one.
	const resumeAt = $derived.by(() => {
		if (!progressStore.initialized || !story) return null;
		const saved = progressStore.get(story.id);
		return saved && saved.positionSeconds >= 5 ? saved.positionSeconds : null;
	});

	const shownTime = $derived(isCurrent ? player.currentTime : (resumeAt ?? 0));

	let totalStoryMinutes = $derived(
		tracks[0]?.duration_seconds ? Math.ceil(tracks[0].duration_seconds / 60) : story.duration_min
	);

	// Which chapter is "active" is a lookup against playback time.
	let activeChapterIndex = $derived.by(() => {
		if (!chapters.length) return -1;
		let idx = 0;
		for (let i = 0; i < chapters.length; i++) {
			if (shownTime >= chapters[i].start_seconds) idx = i;
		}
		return idx;
	});

	$effect(() => {
		if (!story) goto(resolve('/'));
	});

	// Back returns to wherever you came from (Library, Listening, Home), like
	// the phone's own back button. Opened cold, there's nothing to go back to.
	// Story → story moves don't count: Up Next replaces the history entry.
	let cameFromApp = false;
	afterNavigate(({ from }) => {
		// On a cold start `from` exists but has no route.
		if (from?.route.id && from.route.id !== '/stories/[id]') cameFromApp = true;
	});
	function goBack() {
		if (cameFromApp) history.back();
		else goto(resolve('/'));
	}

	type Notification = {
		id: number;
		message: string;
		type: 'success' | 'info' | 'warning' | 'error';
	};

	let notifications: Notification[] = $state([]);
	let notificationId = 0;

	// Chapter tap = seek within the loaded file; if another story is playing
	// (or nothing is), this story takes over starting at that chapter.
	function selectChapter(idx: number) {
		const chapter = chapters[idx];
		if (!chapter || !playable) return;
		if (isCurrent) {
			player.seekTo(chapter.start_seconds);
			if (!player.isPlaying) player.play();
		} else {
			player.load(playable, { autoplay: true, seekTo: chapter.start_seconds });
		}
		addNotification(`Playing: ${chapter.title}`, 'info');
	}

	function addNotification(message: string, type: Notification['type']) {
		const id = ++notificationId;
		notifications.push({ id, message, type });
	}

	function removeNotification(id: number) {
		notifications = notifications.filter((n) => n.id !== id);
	}

	// "Resume" and "Start Listening" link here with ?autoplay=1 — the tap
	// already said "play", so start straight away from the saved position.
	// Story cards link without it: those are for browsing.
	async function autoplayFromLink() {
		if (page.url.searchParams.get('autoplay') !== '1' || !playable) return;
		// Drop the flag so a refresh or Back doesn't start playback again.
		try {
			replaceState(resolve('/stories/[id]', { id: playable.id }), page.state);
		} catch {
			// Router not ready yet (link opened cold) — harmless, just keep going.
		}
		if (!progressStore.initialized) await progressStore.load();
		player.load(playable, { autoplay: true, seekTo: player.resumePositionFor(playable.id) });
	}

	onMount(() => {
		if (!progressStore.initialized) progressStore.load();
		autoplayFromLink();

		// When Up Next moves on from this story, follow it to the next story's
		// page — straight away if the app is on screen, otherwise when it's
		// opened again (no point loading a page behind a locked screen).
		let followTo: string | null = null;
		const follow = () => {
			if (followTo && document.visibilityState === 'visible') {
				const to = followTo;
				followTo = null;
				goto(resolve('/stories/[id]', { id: to }), { replaceState: true });
			}
		};
		document.addEventListener('visibilitychange', follow);

		const offFinished = player.on('finished', (id) => {
			if (id === story?.id) addNotification('Story completed', 'success');
		});
		const offAdvanced = player.on('advanced', (fromId, toId) => {
			if (fromId !== story?.id) return;
			followTo = toId;
			follow();
		});

		return () => {
			document.removeEventListener('visibilitychange', follow);
			offFinished();
			offAdvanced();
		};
	});
</script>

{#if story}
	<div
		class="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100"
	>
		<header class="flex items-center px-6 py-4 sm:px-10">
			<button
				onclick={goBack}
				class="inline-flex items-center gap-2 text-slate-300 transition hover:text-white"
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path
						d="M19 12H5M12 19l-7-7 7-7"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				Back
			</button>
		</header>

		<main class="relative px-6 pb-8 sm:px-10">
			<AmbientAnimations
				animationType={ambient.enabled ? 'rain' : 'none'}
				isActive={ambient.enabled}
			/>

			<div class="mx-auto max-w-4xl">
				<section class="mb-6">
					<div
						class="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900/40 backdrop-blur-md"
					>
						<img
							src={story.cover_url}
							alt={story.title}
							class="h-64 w-full object-cover opacity-90 sm:h-80"
						/>
						<div
							class="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent"
						></div>

						<div class="absolute inset-x-0 bottom-0 p-5 sm:p-6">
							<h1 class="text-2xl font-semibold sm:text-3xl">{story.title}</h1>
							{#if story.subtitle}
								<p class="mt-1 text-sm text-slate-300">{story.subtitle}</p>
							{/if}

							<div class="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-300/80">
								<span class="inline-flex items-center gap-1">
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
										<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.5" />
										<path
											d="M12 8v5l3 2"
											stroke="currentColor"
											stroke-width="1.5"
											stroke-linecap="round"
										/>
									</svg>
									{totalStoryMinutes} min
								</span>
								{#each tags as tag (tag)}
									<span class="inline-flex items-center gap-1">
										<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
											<circle cx="12" cy="12" r="3" fill="currentColor" />
										</svg>
										{tag}
									</span>
								{/each}
							</div>
						</div>
					</div>
				</section>

				<div class="mb-6 flex items-center gap-2">
					<AmbientToggle />
					<QueueButton storyId={story.id} story={playable ?? undefined} title={story.title} />
				</div>

				{#if playable}
					<StoryPlayer story={playable} {resumeAt} />
				{/if}

				{#if chapters.length > 1}
					<div
						class="mt-6 rounded-2xl border border-slate-800/80 bg-slate-900/30 p-5 backdrop-blur-sm"
					>
						<h3 class="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">
							Chapters
						</h3>
						<ol class="space-y-2">
							{#each chapters as chapter, idx (chapter.id)}
								<li>
									<button
										onclick={() => selectChapter(idx)}
										class="flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm transition-all
										{idx === activeChapterIndex
											? 'border border-amber-400/20 bg-amber-400/10 font-medium text-amber-300'
											: 'text-slate-400 hover:bg-slate-800/30 hover:text-slate-200'}"
										aria-current={idx === activeChapterIndex ? 'true' : undefined}
									>
										<span class="truncate">{idx + 1}. {chapter.title}</span>
										{#if idx === activeChapterIndex && isPlaying}
											<span class="flex h-2 w-2 animate-ping rounded-full bg-amber-400"></span>
										{/if}
									</button>
								</li>
							{/each}
						</ol>
					</div>
				{/if}

				<UpNext />
			</div>
		</main>

		{#each notifications as notification (notification.id)}
			<NotificationToast
				message={notification.message}
				type={notification.type}
				onClose={() => removeNotification(notification.id)}
			/>
		{/each}
	</div>
{:else}
	<div
		class="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100"
	>
		<div class="text-center">
			<h1 class="mb-2 text-2xl font-semibold">Story not found</h1>
			<p class="mb-4 text-slate-300">The story you're looking for doesn't exist.</p>
			<button
				onclick={() => goto(resolve('/'))}
				class="inline-flex items-center gap-2 rounded-xl bg-amber-300 px-4 py-2 font-medium text-slate-900"
			>
				Go Home
			</button>
		</div>
	</div>
{/if}