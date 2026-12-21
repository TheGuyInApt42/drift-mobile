import { Howl } from 'howler';
import { Capacitor } from '@capacitor/core';
import { NativeAudio } from '@capgo/capacitor-native-audio';
import { configureNative } from '$lib/audio/native';

/**
 * Ambient rain — a background layer that plays *under* the story.
 *
 * Native (Android/iOS): played through the native-audio plugin as a local
 * asset. On Android that's a plain MediaPlayer, which never requests audio
 * focus, so it keeps going when the story's ExoPlayer takes focus. (When it
 * lived in the WebView, ExoPlayer's focus request paused it every time a
 * story started, and Android froze it after the screen locked.) It's
 * preloaded WITHOUT notificationMetadata, which the patched plugin reads as
 * "don't touch the lock-screen controls" — those stay with the story.
 *
 * Web/dev server: Howler, as before.
 */

const isNative = Capacitor.isNativePlatform();
const ASSET_ID = 'ambient';
const STORY_ASSET_ID = 'story';
const SRC = 'audio/ambience/rain.mp3'; // under static/ → public/ in the native bundle
const VOLUME = 0.25;
const FADE_S = 0.6;

let ambientEnabled = $state(false);

export const ambient = {
	get enabled() {
		return ambientEnabled;
	},
	set enabled(value) {
		ambientEnabled = value;
	}
};

// ── Native engine ───────────────────────────────────────────────────
let nativeReady: Promise<boolean> | null = null;
let nativeStarted = false; // loop() has been called once; after that pause/resume
let pausedForFocus = false;

function loadNative() {
	nativeReady ??= (async () => {
		await configureNative();
		try {
			await NativeAudio.preload({
				assetId: ASSET_ID,
				assetPath: SRC,
				isUrl: false,
				volume: VOLUME
			});
		} catch (e) {
			// "already loaded" after a hot reload is fine
			if (!String(e).toLowerCase().includes('already')) {
				console.error('[ambient] preload failed', e);
				nativeReady = null;
				return false;
			}
		}
		// The rain has no audio focus of its own, so follow the story's focus
		// events: a call or another app taking over pauses the rain too, and
		// it comes back when the story does.
		NativeAudio.addListener('playbackState', (e) => {
			if (e.assetId !== STORY_ASSET_ID || !ambientEnabled) return;
			if (e.reason === 'audioFocusLoss' || e.reason === 'audioFocusLossTransient') {
				pausedForFocus = true;
				NativeAudio.pause({ assetId: ASSET_ID }).catch(() => {});
			} else if (e.reason === 'audioFocusGain' && pausedForFocus) {
				pausedForFocus = false;
				NativeAudio.resume({ assetId: ASSET_ID }).catch(() => {});
			}
		});
		return true;
	})();
	return nativeReady;
}

async function startNative() {
	if (!(await loadNative())) return;
	pausedForFocus = false;
	try {
		if (nativeStarted) {
			await NativeAudio.resume({ assetId: ASSET_ID, fadeIn: true, fadeInDuration: FADE_S });
		} else {
			await NativeAudio.loop({ assetId: ASSET_ID });
			nativeStarted = true;
		}
	} catch (e) {
		console.error('[ambient] play failed', e);
	}
}

async function pauseNative() {
	if (!nativeReady || !(await nativeReady)) return;
	pausedForFocus = false;
	await NativeAudio.pause({ assetId: ASSET_ID, fadeOut: true, fadeOutDuration: FADE_S }).catch(
		() => {}
	);
}

// ── Web engine (Howler) ─────────────────────────────────────────────
let howl: Howl | undefined;

function webHowl() {
	howl ??= new Howl({ src: ['/' + SRC], loop: true, volume: VOLUME, preload: true, html5: true });
	return howl;
}

/** Preloads the rain so the first toggle starts quickly. */
export function initAmbient() {
	if (isNative) loadNative();
	else webHowl();
}

/**
 * Toggles the ambient rain on/off with a short fade.
 * @param markGesture - Optional callback to mark user gesture for audio
 */
export function toggleAmbient(markGesture?: () => void) {
	markGesture?.();
	ambient.enabled = !ambient.enabled;

	if (isNative) {
		if (ambient.enabled) startNative();
		else pauseNative();
		return;
	}

	const h = webHowl();
	if (ambient.enabled) {
		h.play();
		h.fade(0, VOLUME, FADE_S * 1000);
	} else {
		h.fade(h.volume(), 0, FADE_S * 1000);
		setTimeout(() => h.pause(), FADE_S * 1000 + 50);
	}
}

/** Immediately stops the rain and resets state. */
export function stopAmbient() {
	ambient.enabled = false;
	pausedForFocus = false;
	if (isNative) {
		if (nativeStarted) NativeAudio.stop({ assetId: ASSET_ID }).catch(() => {});
		nativeStarted = false;
	} else {
		howl?.stop();
	}
}
