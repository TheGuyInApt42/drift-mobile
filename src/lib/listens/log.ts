import { Preferences } from '@capacitor/preferences';
import { createListenTracker, type Listen } from './tracker';

export type { Listen };

/**
 * On-device listening history, for stats and recaps. Nothing leaves the phone.
 *
 * One Preferences key per month (`listens_2026-12`) keeps each write small.
 * A listen belongs to the month it started in, in the user's own time zone.
 */

const PREFIX = 'listens_';

function keyFor(startedAt: number) {
	const d = new Date(startedAt);
	return `${PREFIX}${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

async function read(key: string): Promise<Listen[]> {
	const { value } = await Preferences.get({ key });
	return value ? JSON.parse(value) : [];
}

// Writes run one at a time: each reads the month, then adds or updates one listen.
let writes: Promise<void> = Promise.resolve();

function save(listen: Listen) {
	writes = writes
		.then(async () => {
			const key = keyFor(listen.startedAt);
			const month = await read(key);
			const i = month.findIndex(
				(l) => l.startedAt === listen.startedAt && l.storyId === listen.storyId
			);
			if (i >= 0) month[i] = listen;
			else month.push(listen);
			await Preferences.set({ key, value: JSON.stringify(month) });
		})
		// Never let history get in the way of playback; the next save tries again.
		.catch((e) => console.error('[listens] save failed', e));
}

/** Fed by the player. */
export const listenTracker = createListenTracker(save);

/** Every saved listen, oldest first. */
export async function getAllListens(): Promise<Listen[]> {
	const { keys } = await Preferences.keys();
	const months = await Promise.all(keys.filter((k) => k.startsWith(PREFIX)).map(read));
	return months.flat().sort((a, b) => a.startedAt - b.startedAt);
}
