import { NativeAudio } from '@capgo/capacitor-native-audio';

// configure() is global to the plugin — do it once per app session, and
// before ANY asset is preloaded (the story player and the ambient rain both
// go through here, and either can be first).
let configured: Promise<void> | null = null;

export function configureNative() {
	configured ??= NativeAudio.configure({
		backgroundPlayback: true, // don't auto-pause when the app is backgrounded
		showNotification: true, // lock-screen / notification-shade controls
		// Audio focus is handled per-play by ExoPlayer itself (patched in
		// patches/@capgo__capacitor-native-audio@8.4.28.patch): pauses for
		// Spotify/calls/alarms, resumes after short interruptions, pauses
		// when headphones unplug. The plugin's own focus handling only
		// requested focus once at startup, so leave it off.
		focus: false
		// NOTE: don't pass `background: true` — on Android it switches the
		// audio mode to MODE_IN_COMMUNICATION (phone-call routing).
	}).catch((e) => console.error('[native audio] configure failed', e));
	return configured;
}
