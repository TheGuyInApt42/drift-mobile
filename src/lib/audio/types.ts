/** Everything the player needs to play a story — no page data required. */
export type PlayableStory = {
	id: string;
	title: string;
	coverUrl: string;
	audioUrl: string;
	/** Best-known length; the engine replaces it with the real one once loaded. */
	durationSeconds: number;
};

/** Shape of the Worker's GET /stories/:id response (the parts we use). */
type StoryDetail = {
	story: { id: string; title: string; cover_url: string; duration_min: number };
	tracks: { audio_url: string; duration_seconds: number | null }[];
};

export function toPlayable(detail: StoryDetail): PlayableStory | null {
	const track = detail.tracks?.[0];
	if (!detail.story || !track?.audio_url) return null;
	return {
		id: detail.story.id,
		title: detail.story.title,
		coverUrl: detail.story.cover_url,
		audioUrl: track.audio_url,
		durationSeconds: track.duration_seconds || detail.story.duration_min * 60
	};
}
