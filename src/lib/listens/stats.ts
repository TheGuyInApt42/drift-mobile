import type { Listen } from './tracker';

/** Pure stats over saved listens, so the page stays simple and this stays testable. */

export type Period = 'month' | 'year' | 'all';

export type StoryStat = {
	storyId: string;
	title: string;
	/** How many separate times it was listened to. */
	listens: number;
	seconds: number;
	finished: number;
	lastAt: number;
};

export type Summary = {
	seconds: number;
	finished: number;
	stories: number;
	/** Most listened to first: by listens, then by time. */
	top: StoryStat[];
};

export function inPeriod(startedAt: number, period: Period, now: Date) {
	if (period === 'all') return true;
	const d = new Date(startedAt);
	if (d.getFullYear() !== now.getFullYear()) return false;
	return period === 'year' || d.getMonth() === now.getMonth();
}

export function summarize(listens: Listen[], period: Period, now: Date): Summary {
	const byStory = new Map<string, StoryStat>();
	let seconds = 0;
	let finished = 0;
	for (const l of listens) {
		if (!inPeriod(l.startedAt, period, now)) continue;
		seconds += l.seconds;
		if (l.finished) finished++;
		const s = byStory.get(l.storyId) ?? {
			storyId: l.storyId,
			title: l.title,
			listens: 0,
			seconds: 0,
			finished: 0,
			lastAt: 0
		};
		s.listens++;
		s.seconds += l.seconds;
		if (l.finished) s.finished++;
		if (l.startedAt >= s.lastAt) {
			s.lastAt = l.startedAt;
			s.title = l.title; // newest title wins if a story was renamed
		}
		byStory.set(l.storyId, s);
	}
	const top = [...byStory.values()].sort(
		(a, b) => b.listens - a.listens || b.seconds - a.seconds || b.lastAt - a.lastAt
	);
	return { seconds, finished, stories: byStory.size, top };
}

/** "2h 15m", "45m", "Under a minute". */
export function formatListened(seconds: number) {
	const mins = Math.floor(seconds / 60);
	if (mins < 1) return 'Under a minute';
	const h = Math.floor(mins / 60);
	const m = mins % 60;
	if (!h) return `${m}m`;
	return m ? `${h}h ${m}m` : `${h}h`;
}

export function periodLabel(period: Period, now: Date) {
	if (period === 'month') return now.toLocaleDateString(undefined, { month: 'long' });
	if (period === 'year') return String(now.getFullYear());
	return 'All time';
}

/** "Today", "Yesterday", or a short date (with the year if it isn't this year). */
export function dayLabel(at: number, now: Date) {
	const day = new Date(at);
	const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const diff = Math.round((start(now) - start(day)) / 86_400_000);
	if (diff === 0) return 'Today';
	if (diff === 1) return 'Yesterday';
	return day.toLocaleDateString(undefined, {
		weekday: diff < 7 ? 'long' : undefined,
		month: diff < 7 ? undefined : 'short',
		day: diff < 7 ? undefined : 'numeric',
		year: day.getFullYear() === now.getFullYear() ? undefined : 'numeric'
	});
}
