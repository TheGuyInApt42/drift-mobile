import type { PageLoad } from './$types';
import { PUBLIC_API_URL } from '$env/static/public';

export const ssr = false;

type StoryRow = { id: string; cover_url: string };

// History lives on the phone; the API only adds cover art. Offline is fine:
// the page still works, just without covers.
export const load: PageLoad = async ({ fetch }) => {
	try {
		const res = await fetch(`${PUBLIC_API_URL}/stories`);
		if (!res.ok) return { stories: [] as StoryRow[], online: false };
		return { stories: (await res.json()) as StoryRow[], online: true };
	} catch {
		return { stories: [] as StoryRow[], online: false };
	}
};
