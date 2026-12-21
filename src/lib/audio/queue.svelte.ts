import { Preferences } from '@capacitor/preferences';
import { PUBLIC_API_URL } from '$env/static/public';
import { toPlayable, type PlayableStory } from './types';

/**
 * Up Next — an ordered list of stories to play after the current one.
 *
 * Items carry their audio URL (fetched when added, while the app is in the
 * foreground) so the player can move to the next story with the screen
 * locked without having to hit the API.
 */

const STORAGE_KEY = 'up_next';

let items: PlayableStory[] = $state([]);
let initialized = $state(false);
let adding: string[] = $state([]); // ids currently being fetched

async function persist() {
	try {
		await Preferences.set({ key: STORAGE_KEY, value: JSON.stringify(items) });
	} catch (e) {
		console.error('[queue] persist failed', e);
	}
}

export const queue = {
	get items() {
		return items;
	},
	get initialized() {
		return initialized;
	},
	get next(): PlayableStory | null {
		return items[0] ?? null;
	},

	async load() {
		try {
			const { value } = await Preferences.get({ key: STORAGE_KEY });
			items = value ? JSON.parse(value) : [];
		} catch {
			items = [];
		} finally {
			initialized = true;
		}
	},

	has(id: string) {
		return items.some((i) => i.id === id);
	},

	isAdding(id: string) {
		return adding.includes(id);
	},

	/** Add a story you already have the details for (e.g. on its own page). */
	add(story: PlayableStory) {
		if (this.has(story.id)) return;
		items.push(story);
		persist();
	},

	/** Add from a card that only knows the id — fetches the audio URL first. */
	async addById(id: string): Promise<boolean> {
		if (this.has(id) || adding.includes(id)) return true;
		adding.push(id);
		try {
			const res = await fetch(`${PUBLIC_API_URL}/stories/${id}`);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const playable = toPlayable(await res.json());
			if (!playable) throw new Error('story has no audio');
			this.add(playable);
			return true;
		} catch (e) {
			console.error('[queue] could not add', id, e);
			return false;
		} finally {
			adding = adding.filter((a) => a !== id);
		}
	},

	remove(id: string) {
		const before = items.length;
		items = items.filter((i) => i.id !== id);
		if (items.length !== before) persist();
	},

	/** Move an item one place up (-1) or down (+1). */
	move(id: string, dir: -1 | 1) {
		const from = items.findIndex((i) => i.id === id);
		const to = from + dir;
		if (from < 0 || to < 0 || to >= items.length) return;
		const copy = [...items];
		[copy[from], copy[to]] = [copy[to], copy[from]];
		items = copy;
		persist();
	},

	clear() {
		items = [];
		persist();
	},

	/** Take the next story off the front of the queue. */
	shift(): PlayableStory | null {
		const [first, ...rest] = items;
		if (!first) return null;
		items = rest;
		persist();
		return first;
	}
};
