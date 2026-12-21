/**
 * Works out how long someone actually listened. No storage, no Svelte — the
 * player reports what happens, and `save` is called with the updated record.
 *
 * The WebView can sleep while audio plays on the lock screen, so counting
 * timer ticks would undercount. Instead each sample counts the smaller of:
 *   - how far the audio position moved, and
 *   - how much real time has passed while playing (`budget`).
 * Skipping ahead moves the position without using up real time, so it isn't
 * counted. Unused budget carries over because, after waking, time can catch up
 * before the position does.
 */

export type Listen = {
	storyId: string;
	/** Kept so history still reads well if the story is later removed. */
	title: string;
	/** Epoch ms. */
	startedAt: number;
	/** Time actually listened, not story length. */
	seconds: number;
	finished: boolean;
};

type Story = { id: string; title: string };

/** Anything shorter is an accidental tap. */
const MIN_SECONDS = 10;
/** Coming back to a story after a longer break than this is a new listen. */
const SESSION_GAP_MS = 30 * 60_000;

export function createListenTracker(
	save: (listen: Listen) => void,
	now: () => number = () => Date.now()
) {
	let listen: Listen | null = null;
	let playing = false;
	let position = 0;
	let sampledAt = 0;
	let budget = 0; // seconds of real playing time not yet matched to audio
	let lastActive = 0;
	let savedSeconds = -1;

	function newListen(story: Story, startedAt: number) {
		listen = { storyId: story.id, title: story.title, startedAt, seconds: 0, finished: false };
		savedSeconds = -1;
	}

	function commit() {
		if (!listen) return;
		const seconds = Math.round(listen.seconds);
		if (seconds < MIN_SECONDS || (seconds === savedSeconds && !listen.finished)) return;
		savedSeconds = seconds;
		save({ ...listen, seconds });
	}

	function sample(at: number) {
		if (!listen || !playing) return;
		const t = now();
		budget += Math.max(0, t - sampledAt) / 1000;
		sampledAt = t;
		const heard = Math.min(Math.max(0, at - position), budget);
		position = at;
		if (heard <= 0) return;
		budget -= heard;
		listen.seconds += heard;
		lastActive = t;
		commit();
	}

	return {
		/** A story was loaded. `alreadyPlaying` when playback carries straight over. */
		open(story: Story, at: number, alreadyPlaying = false) {
			const t = now();
			const resuming =
				listen?.storyId === story.id && !listen.finished && t - lastActive < SESSION_GAP_MS;
			if (!resuming) newListen(story, t);
			playing = alreadyPlaying;
			position = at;
			sampledAt = t;
			budget = 0;
		},

		start(at: number) {
			if (!listen || playing) return;
			const t = now();
			position = at;
			if (listen.finished || (listen.seconds > 0 && t - lastActive >= SESSION_GAP_MS)) {
				// Replaying after the end: the playhead may still read as "at the end".
				if (listen.finished) position = 0;
				budget = 0;
				newListen({ id: listen.storyId, title: listen.title }, t);
			} else if (listen.seconds === 0) {
				listen.startedAt = t; // loaded a while ago, only now played
			}
			playing = true;
			sampledAt = t;
		},

		sample,

		pause(at: number) {
			sample(at);
			playing = false;
		},

		/** The user moved the playhead. */
		seek(from: number, to: number) {
			sample(from);
			position = to;
			budget = 0;
		},

		/** The story played to the end. */
		finish() {
			if (!listen || listen.finished) return;
			playing = false;
			listen.finished = true;
			commit();
		},

		/**
		 * The native player already moved on to `next` by itself. We may hear about
		 * it late, so real time left over from the first story belongs to the next.
		 */
		advance(endOfCurrent: number, next: Story, at: number) {
			const wasPlaying = playing;
			sample(endOfCurrent);
			const leftover = budget;
			this.finish();
			this.open(next, at, wasPlaying);
			budget = leftover;
			if (listen) listen.startedAt = now() - Math.round(leftover * 1000);
		}
	};
}
