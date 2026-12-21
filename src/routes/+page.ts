import type { PageLoad } from './$types';
import { PUBLIC_API_URL } from '$env/static/public';

// Home is the launch screen, so it never throws: an offline launch or an API
// hiccup renders an inline "can't reach stories" state with Try again,
// instead of an empty page (or the bare framework error page).

/** Changes at local midnight, so the featured story is a new one each day. */
function localDayNumber() {
	const now = new Date();
	return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
}

export const load: PageLoad = async ({ fetch }) => {
	try {
		const res = await fetch(`${PUBLIC_API_URL}/stories`);
		if (!res.ok) return { stories: [], featured: null, loadFailed: true };
		const stories = await res.json();
		const featured = stories.length ? stories[localDayNumber() % stories.length] : null;
		return { stories, featured, loadFailed: false };
	} catch {
		return { stories: [], featured: null, loadFailed: true };
	}
};
