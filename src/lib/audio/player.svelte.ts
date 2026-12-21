import { untrack } from 'svelte';
import { Howl } from 'howler';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { NativeAudio } from '@capgo/capacitor-native-audio';
import { configureNative } from './native';
import { queue } from './queue.svelte';
import { progressStore } from '$lib/stores/progress.svelte';
import { listenTracker } from '$lib/listens/log';
import type { PlayableStory } from './types';

/**
 * The one story player for the whole app.
 *
 * It used to live inside StoryPlayer.svelte, so leaving the story page
 * stopped the audio. Up Next needs playback to outlive the page and to move
 * on to the next story by itself (screen locked included), so the engine
 * lives here as a module singleton and StoryPlayer / MiniPlayer are only views.
 *
 * Native (Android/iOS): @capgo/capacitor-native-audio (ExoPlayer/AVPlayer).
 * Web/dev: Howler.
 */

const isNative = Capacitor.isNativePlatform();
const isAndroid = Capacitor.getPlatform() === 'android';
const ASSET_ID = 'story'; // ambient.svelte.ts listens for this id too

// Methods added by our plugin patch (patches/@capgo__capacitor-native-audio…).
// Android only: on iOS the JS handoff in finish() is still used.
type UpNextNative = {
	setNextTrack(options: {
		assetId: string;
		id?: string;
		url?: string;
		title?: string;
		artist?: string;
		artworkUrl?: string;
		startSeconds?: number;
	}): Promise<void>;
	addListener(
		event: 'trackAdvanced',
		cb: (e: { assetId: string; id: string }) => void
	): Promise<{ remove: () => Promise<void> }>;
};
const NativeUpNext = NativeAudio as unknown as UpNextNative;
const STALL_MS = 20_000;
const SAVE_EVERY_MS = 5_000;

// ── Reactive state (read through `player`) ────────────────────────────
let current = $state.raw<PlayableStory | null>(null);
let isPlaying = $state(false);
let isLoading = $state(false);
let currentTime = $state(0);
let duration = $state(0);
let loadError = $state<string | null>(null);
let stalled = $state(false);

// ── Events for pages (toast on finish, follow the queue) ──────────────
type Events = {
	finished: (storyId: string) => void;
	advanced: (fromId: string, toId: string) => void;
};
const listeners: { [K in keyof Events]: Set<Events[K]> } = {
	finished: new Set(),
	advanced: new Set()
};
function emit<K extends keyof Events>(name: K, ...args: Parameters<Events[K]>) {
	for (const cb of listeners[name]) (cb as (...a: unknown[]) => void)(...args);
}

// ── Foreground service (Android) ──────────────────────────────────────
// Keeps the process alive while the screen is locked. It must be STARTED
// while the app is in the foreground (Android 12+ refuses otherwise), which
// is why it stays up between queued stories instead of stopping/starting.
const ForegroundAudioService = registerPlugin<{ start(): Promise<void>; stop(): Promise<void> }>(
	'ForegroundAudioService'
);
let serviceRunning = false;

async function startService() {
	if (!isAndroid || serviceRunning) return;
	try {
		await ForegroundAudioService.start();
		serviceRunning = true;
	} catch (e) {
		console.error('[player] Could not start foreground service', e);
	}
}

async function stopService() {
	if (!isAndroid || !serviceRunning) return;
	serviceRunning = false;
	try {
		await ForegroundAudioService.stop();
	} catch {
		// already stopped
	}
}

// ── Shared helpers ────────────────────────────────────────────────────
let lastProgressAt = 0;
let advancing = false; // true while handing off to the next queued story

function markProgress() {
	lastProgressAt = Date.now();
	if (stalled) stalled = false;
}

function setPlaying(playing: boolean) {
	if (isPlaying === playing) return;
	isPlaying = playing;
	if (playing) listenTracker.start(currentTime);
	else listenTracker.pause(currentTime);
	if (!isNative) setMediaSessionPlaybackState(playing ? 'playing' : 'paused');
	if (!playing) saveProgress();
}

function handleLoadError(detail?: unknown) {
	if (detail) console.error('[player] Playback error:', detail);
	isLoading = false;
	stalled = false;
	advancing = false;
	setPlaying(false);
	loadError =
		typeof navigator !== 'undefined' && navigator.onLine === false
			? "You're offline. Reconnect and tap Retry."
			: "Couldn't load this story. Check your connection and tap Retry.";
}

function saveProgress() {
	const story = current;
	if (!story || currentTime < 1) return;
	progressStore.save({
		storyId: story.id,
		title: story.title,
		coverUrl: story.coverUrl,
		positionSeconds: currentTime,
		durationSeconds: duration || story.durationSeconds,
		lastListened: Date.now()
	});
}

function resumePositionFor(id: string): number | null {
	const saved = progressStore.get(id);
	return saved && saved.positionSeconds >= 5 ? saved.positionSeconds : null;
}

/** The current story ended: clear its progress, then play the next one in Up Next. */
function finish() {
	const done = current;
	setPlaying(false);
	nativeStarted = false;
	listenTracker.finish();
	if (done) {
		progressStore.clear(done.id);
		emit('finished', done.id);
	}

	const next = queue.shift();
	if (!next) {
		stopService();
		return;
	}
	// Service stays up: we may be locked/backgrounded and couldn't restart it.
	advancing = true;
	load(next, { autoplay: true, seekTo: resumePositionFor(next.id) });
	if (done) emit('advanced', done.id, next.id);
}

// ── MediaSession (web only — native gets this from the plugin) ────────
function hasMediaSession() {
	return !isNative && typeof navigator !== 'undefined' && 'mediaSession' in navigator;
}

function updateMediaSessionMetadata() {
	if (!hasMediaSession() || !current) return;
	navigator.mediaSession.metadata = new MediaMetadata({
		title: current.title || 'Story',
		artist: 'Tellah',
		artwork: current.coverUrl ? [{ src: current.coverUrl, sizes: '512x512', type: 'image/png' }] : []
	});
}

function updatePositionState() {
	if (!hasMediaSession() || typeof navigator.mediaSession.setPositionState !== 'function') return;
	if (duration <= 0) return;
	try {
		navigator.mediaSession.setPositionState({
			duration,
			playbackRate: 1,
			position: Math.min(currentTime, duration)
		});
	} catch {
		// harmless
	}
}

function setMediaSessionPlaybackState(state: MediaSessionPlaybackState) {
	if (!hasMediaSession()) return;
	navigator.mediaSession.playbackState = state;
}

function registerMediaSessionHandlers() {
	if (!hasMediaSession()) return;
	navigator.mediaSession.setActionHandler('play', () => play());
	navigator.mediaSession.setActionHandler('pause', () => pause());
	navigator.mediaSession.setActionHandler('seekbackward', (d) => seekTo(currentTime - (d.seekOffset ?? 10)));
	navigator.mediaSession.setActionHandler('seekforward', (d) => seekTo(currentTime + (d.seekOffset ?? 10)));
	navigator.mediaSession.setActionHandler('seekto', (d) => {
		if (d.seekTime != null) seekTo(d.seekTime);
	});
	navigator.mediaSession.setActionHandler('nexttrack', () => skipToNext());
}

// ── Native engine ─────────────────────────────────────────────────────
let nativeLoaded = false;
// Story id whose audio is loaded in ExoPlayer — reactive so the Up Next sync
// effect re-runs after every load / native advance.
let nativeLoadedId = $state<string | null>(null);
// The story we last handed ExoPlayer as "next" (to rebuild state on advance).
let handedOff: PlayableStory | null = null;
let lastSyncKey = '';
let nativeStarted = false; // play() has been called at least once for this asset
let pendingSeek: number | null = null;

async function addNativeListeners() {
	await NativeAudio.addListener('currentTime', (e) => {
		if (e.assetId !== ASSET_ID || !nativeLoaded) return;
		currentTime = duration > 0 ? Math.min(e.currentTime, duration) : e.currentTime;
		markProgress();
	});
	await NativeAudio.addListener('complete', async (e) => {
		if (e.assetId !== ASSET_ID || advancing) return;
		// Belt-and-braces: older plugin builds fired a bogus `complete`
		// after a seek. If audio is still going, it isn't finished.
		const still = await NativeAudio.isPlaying({ assetId: ASSET_ID }).catch(() => ({
			isPlaying: false
		}));
		if (still.isPlaying) return;
		currentTime = duration;
		finish();
	});
	if (isAndroid) {
		await NativeUpNext.addListener('trackAdvanced', (e) => {
			if (e.assetId === ASSET_ID) handleNativeAdvance(e.id);
		});
	}
	// Fires after lock-screen / notification actions (and focus loss),
	// so the in-app button stays in sync with what's actually playing.
	await NativeAudio.addListener('playbackState', (e) => {
		if (e.assetId !== ASSET_ID || e.reason === 'complete' || advancing) return;
		if (e.reason?.startsWith('error')) {
			handleLoadError(e.reason);
			return;
		}
		if (e.duration && e.duration > 0) duration = e.duration;
		if (e.currentTime != null) currentTime = e.currentTime;
		setPlaying(e.isPlaying);
		if (e.state === 'stopped') stopService();
	});
}

/** Tell ExoPlayer which story follows the current one (or none). */
function syncNativeNext(loadedId: string, next: PlayableStory | null) {
	if (next && next.id === loadedId) next = null;
	handedOff = next;
	NativeUpNext.setNextTrack(
		next
			? {
					assetId: ASSET_ID,
					id: next.id,
					url: next.audioUrl,
					title: next.title,
					artist: 'Tellah',
					artworkUrl: next.coverUrl || undefined,
					startSeconds: resumePositionFor(next.id) ?? 0
				}
			: { assetId: ASSET_ID }
	).catch((e) => console.error('[player] setNextTrack failed', e));
}

/**
 * ExoPlayer finished a story and started the queued one by itself (this is
 * what makes Up Next work on the lock screen). This event may arrive late —
 * whenever the WebView gets to run again — so just catch the UI up.
 */
function handleNativeAdvance(nextId: string) {
	const done = current;
	const next =
		handedOff?.id === nextId ? handedOff : (queue.items.find((i) => i.id === nextId) ?? null);
	handedOff = null;
	if (done) {
		progressStore.clear(done.id);
		emit('finished', done.id);
	}
	if (!next) {
		listenTracker.sample(duration);
		listenTracker.finish();
		return;
	}
	listenTracker.advance(duration, next, resumePositionFor(next.id) ?? 0);
	queue.remove(next.id);
	current = next;
	nativeStarted = true;
	loadError = null;
	stalled = false;
	duration = next.durationSeconds;
	currentTime = 0;
	NativeAudio.getDuration({ assetId: ASSET_ID })
		.then((d) => {
			if (d.duration > 0 && current?.id === next.id) duration = d.duration;
		})
		.catch(() => {});
	nativeLoadedId = next.id; // re-runs the sync effect → hands over the following story
	if (done) emit('advanced', done.id, next.id);
}

async function unloadNative() {
	if (!nativeLoaded) return;
	nativeLoaded = false;
	nativeLoadedId = null;
	handedOff = null;
	lastSyncKey = '';
	nativeStarted = false;
	try {
		await NativeAudio.unload({ assetId: ASSET_ID });
	} catch {
		// not loaded
	}
}

async function initNative(story: PlayableStory, autoplay: boolean, seekPosition: number | null) {
	await configureNative();
	await unloadNative();
	try {
		await NativeAudio.preload({
			assetId: ASSET_ID,
			assetPath: story.audioUrl,
			isUrl: true,
			notificationMetadata: {
				title: story.title || 'Story',
				artist: 'Tellah',
				artworkUrl: story.coverUrl || undefined
			}
		});
		if (current?.id !== story.id) return; // something else was loaded meanwhile
		nativeLoaded = true;
		nativeLoadedId = story.id;
		const d = await NativeAudio.getDuration({ assetId: ASSET_ID }).catch(() => ({ duration: 0 }));
		duration = d.duration > 0 ? d.duration : story.durationSeconds;
		if (seekPosition !== null && seekPosition > 0) {
			const clamped = duration > 0 ? Math.min(seekPosition, Math.max(duration - 0.5, 0)) : seekPosition;
			pendingSeek = clamped;
			currentTime = clamped;
		}
		isLoading = false;
		if (autoplay) await play();
	} catch (e) {
		handleLoadError(e);
	} finally {
		advancing = false;
	}
}

// ── Web engine (Howler) ───────────────────────────────────────────────
let storyHowl: Howl | null = null;

function initWeb(story: PlayableStory, autoplay: boolean, seekPosition: number | null) {
	if (storyHowl) {
		storyHowl.off();
		storyHowl.stop();
		storyHowl.unload();
	}
	const howl = new Howl({
		src: [story.audioUrl],
		html5: true,
		onload: () => {
			duration = howl.duration() || story.durationSeconds;
			isLoading = false;
			advancing = false;
			updateMediaSessionMetadata();
			updatePositionState();
			if (seekPosition !== null && seekPosition > 0) {
				const clamped = duration > 0 ? Math.min(seekPosition, Math.max(duration - 0.5, 0)) : 0;
				howl.seek(clamped);
				currentTime = clamped;
			}
			if (autoplay) howl.play();
		},
		onplay: () => {
			setPlaying(true);
			updateTime();
		},
		onpause: () => setPlaying(false),
		onstop: () => setPlaying(false),
		onend: () => finish(),
		onloaderror: (_id, err) => handleLoadError(err ?? story.audioUrl),
		onplayerror: (_id, err) => handleLoadError(err ?? story.audioUrl)
	});
	storyHowl = howl;
}

function updateTime() {
	if (storyHowl && isPlaying) {
		const raw = (storyHowl.seek() as number) || 0;
		currentTime = duration > 0 ? Math.min(raw, duration) : raw;
		markProgress();
		updatePositionState();
		requestAnimationFrame(updateTime);
	}
}

// ── One-time setup ────────────────────────────────────────────────────
let setupDone = false;
function setup() {
	if (setupDone || typeof window === 'undefined') return;
	setupDone = true;
	if (isNative) addNativeListeners();
	else registerMediaSessionHandlers();
	if (isAndroid) {
		// Keep ExoPlayer's "next" in step with Up Next: on every load, native
		// advance, add/remove/reorder. Reads state, writes none (no loops).
		$effect.root(() => {
			$effect(() => {
				const loadedId = nativeLoadedId;
				const next = queue.next;
				const key = `${loadedId}>${next?.id ?? ''}`;
				if (!loadedId || key === lastSyncKey) return;
				lastSyncKey = key;
				// untrack: the resume-position lookup reads progress, which saves
				// every 5s — that must not re-send "next" to ExoPlayer each time.
				untrack(() => syncNativeNext(loadedId, next));
			});
		});
	}
	setInterval(() => {
		if (!isPlaying || loadError) return;
		saveProgress();
		listenTracker.sample(currentTime);
		if (Date.now() - lastProgressAt > STALL_MS) stalled = true;
	}, SAVE_EVERY_MS);
}

// ── Controls ──────────────────────────────────────────────────────────
type LoadOptions = { autoplay?: boolean; seekTo?: number | null };

/** Make `story` the current story. Replaces whatever was loaded. */
function load(story: PlayableStory, { autoplay = false, seekTo: seekPosition = null }: LoadOptions = {}) {
	setup();
	if (current?.id === story.id && !loadError) {
		if (seekPosition != null) seekTo(seekPosition);
		if (autoplay && !untrack(() => isPlaying)) play();
		return;
	}
	if (current && !advancing) saveProgress(); // remember where the old one was
	listenTracker.sample(currentTime); // count the old story up to here
	listenTracker.open(
		story,
		seekPosition ?? 0,
		untrack(() => isPlaying)
	);
	queue.remove(story.id); // playing it now, so it isn't "up next" any more
	current = story;
	loadError = null;
	stalled = false;
	isLoading = true;
	currentTime = seekPosition ?? 0;
	duration = story.durationSeconds;
	if (isNative) initNative(story, autoplay, seekPosition);
	else initWeb(story, autoplay, seekPosition);
}

async function play() {
	if (!isNative) {
		storyHowl?.play();
		return;
	}
	if (!nativeLoaded) return;
	markProgress(); // start the stall watchdog's clock
	// Start the foreground service BEFORE audio, while we're still in the
	// foreground — Android 12+ refuses to start one from the background.
	await startService();
	try {
		if (nativeStarted) {
			await NativeAudio.resume({ assetId: ASSET_ID });
		} else {
			await NativeAudio.play({ assetId: ASSET_ID, time: pendingSeek ?? 0 });
			pendingSeek = null;
			nativeStarted = true;
		}
		setPlaying(true);
	} catch (e) {
		handleLoadError(e);
	}
}

async function pause() {
	if (!isNative) {
		storyHowl?.pause();
		return;
	}
	try {
		await NativeAudio.pause({ assetId: ASSET_ID });
	} catch {
		// not playing
	}
	// Service stays up while paused so the lock-screen play button keeps working.
	setPlaying(false);
}

function togglePlay() {
	if (loadError) return retry();
	if (!current || isLoading) return;
	if (isPlaying) pause();
	else play();
}

function seekTo(seconds: number) {
	const clamped = duration > 0 ? Math.min(Math.max(seconds, 0), duration) : Math.max(seconds, 0);
	listenTracker.seek(currentTime, clamped);
	currentTime = clamped;
	if (!isNative) {
		storyHowl?.seek(clamped);
		updatePositionState();
		return;
	}
	if (!nativeLoaded) {
		pendingSeek = clamped;
		return;
	}
	if (nativeStarted) {
		NativeAudio.setCurrentTime({ assetId: ASSET_ID, time: clamped }).catch(() => {});
	} else {
		pendingSeek = clamped;
	}
}

function retry() {
	const story = current;
	if (!story) return;
	const resumeAt = currentTime;
	current = null; // force a fresh load
	load(story, { autoplay: true, seekTo: resumeAt });
}

/** Skip the rest of the current story and play the next one in Up Next. */
function skipToNext() {
	const done = current;
	const next = queue.shift();
	if (!next) return;
	saveProgress();
	advancing = true;
	load(next, { autoplay: true, seekTo: resumePositionFor(next.id) });
	if (done) emit('advanced', done.id, next.id);
}

export const player = {
	get current() {
		return current;
	},
	get isPlaying() {
		return isPlaying;
	},
	get isLoading() {
		return isLoading;
	},
	get currentTime() {
		return currentTime;
	},
	get duration() {
		return duration;
	},
	get loadError() {
		return loadError;
	},
	get stalled() {
		return stalled;
	},
	load,
	play,
	pause,
	togglePlay,
	seekTo,
	retry,
	skipToNext,
	resumePositionFor,
	/** Subscribe to player events. Returns an unsubscribe function. */
	on<K extends keyof Events>(name: K, cb: Events[K]) {
		listeners[name].add(cb);
		return () => listeners[name].delete(cb);
	}
};
