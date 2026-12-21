<!--
	Your listening — stats and history from the on-device listen log
	($lib/listens). Nothing here comes from a server except cover art.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { PageData } from './$types';
	import { getAllListens, type Listen } from '$lib/listens/log';
	import {
		summarize,
		formatListened,
		periodLabel,
		dayLabel,
		type Period
	} from '$lib/listens/stats';

	let { data }: { data: PageData } = $props();

	let listens: Listen[] = $state([]);
	let loaded = $state(false);
	let period: Period = $state('month');

	const now = new Date();
	const periods: Period[] = ['month', 'year', 'all'];

	const covers = $derived(new Map(data.stories.map((s) => [s.id, s.cover_url])));
	const summary = $derived(summarize(listens, period, now));
	const top = $derived(summary.top.slice(0, 5));

	// Newest 20 listens, grouped by day.
	const recent = $derived.by(() => {
		const groups: { label: string; items: Listen[] }[] = [];
		for (const l of listens.slice(-20).reverse()) {
			const label = dayLabel(l.startedAt, now);
			const last = groups.at(-1);
			if (last?.label === label) last.items.push(l);
			else groups.push({ label, items: [l] });
		}
		return groups;
	});

	/** Offline we can't tell if a story still exists, so link anyway. */
	function canOpen(id: string) {
		return !data.online || covers.has(id);
	}

	function times(n: number) {
		return n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
	}

	onMount(() => {
		getAllListens()
			.then((l) => (listens = l))
			.catch((e) => console.error('[listening] could not read history', e))
			.finally(() => (loaded = true));
	});
</script>

<div
	class="relative min-h-[100svh] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100"
>
	<header class="px-6 pt-6 pb-4 sm:px-10">
		<h1 class="text-2xl font-semibold tracking-wide">Your listening</h1>
	</header>

	<main class="space-y-8 px-6 pb-8 sm:px-10">
		{#if !loaded}
			<div class="h-32 animate-pulse rounded-2xl bg-slate-900/50"></div>
		{:else if listens.length === 0}
			<div class="rounded-2xl bg-slate-900/50 p-8 text-center ring-1 ring-white/5">
				<p class="font-medium">Nothing here yet</p>
				<p class="mt-1 text-sm text-slate-400">
					Stories you listen to will show up here, along with how much you've listened.
				</p>
				<a
					href={resolve('/library')}
					class="mt-5 inline-block rounded-full bg-amber-300 px-5 py-2 text-sm font-semibold text-slate-900"
				>
					Find a story
				</a>
			</div>
		{:else}
			<!-- Period switch -->
			<div class="flex gap-1 rounded-2xl bg-slate-900/60 p-1 ring-1 ring-white/10" role="group">
				{#each periods as p (p)}
					<button
						type="button"
						onclick={() => (period = p)}
						aria-pressed={period === p}
						class="flex-1 rounded-xl px-3 py-2 text-sm font-medium transition {period === p
							? 'bg-amber-300 text-slate-900'
							: 'text-slate-300'}"
					>
						{periodLabel(p, now)}
					</button>
				{/each}
			</div>

			{#if summary.stories === 0}
				<p class="py-8 text-center text-sm text-slate-400">
					No listening in {periodLabel(period, now)} yet.
				</p>
			{:else}
				<!-- Totals -->
				<section class="rounded-2xl bg-slate-900/50 p-5 ring-1 ring-white/5">
					<p class="text-sm text-slate-400">Time listened</p>
					<p class="mt-1 text-4xl font-semibold tracking-tight text-amber-300">
						{formatListened(summary.seconds)}
					</p>
					<div class="mt-5 grid grid-cols-2 gap-4 border-t border-white/5 pt-4">
						<div>
							<p class="text-2xl font-semibold">{summary.stories}</p>
							<p class="text-sm text-slate-400">
								{summary.stories === 1 ? 'story' : 'different stories'}
							</p>
						</div>
						<div>
							<p class="text-2xl font-semibold">{summary.finished}</p>
							<p class="text-sm text-slate-400">listened to the end</p>
						</div>
					</div>
				</section>

				<!-- Most listened to -->
				<section>
					<h2 class="mb-3 text-lg font-semibold">Most listened to</h2>
					<ol class="space-y-2">
						{#each top as s, i (s.storyId)}
							{@const cover = covers.get(s.storyId)}
							<li>
								<svelte:element
									this={canOpen(s.storyId) ? 'a' : 'div'}
									href={canOpen(s.storyId)
										? resolve('/stories/[id]', { id: s.storyId })
										: undefined}
									class="flex items-center gap-4 rounded-2xl bg-slate-900/40 p-3 ring-1 ring-white/5"
								>
									<span class="w-5 text-center text-sm font-semibold text-slate-500">{i + 1}</span>
									{#if cover}
										<img src={cover} alt="" class="h-12 w-12 rounded-xl object-cover" />
									{:else}
										<div class="h-12 w-12 rounded-xl bg-slate-800"></div>
									{/if}
									<div class="min-w-0 flex-1">
										<p class="truncate font-medium">{s.title}</p>
										<p class="text-sm text-slate-400">
											{times(s.listens)} · {formatListened(s.seconds)}
										</p>
									</div>
								</svelte:element>
							</li>
						{/each}
					</ol>
				</section>
			{/if}

			<!-- Recent history (not filtered by period) -->
			<section>
				<h2 class="mb-3 text-lg font-semibold">Recently listened</h2>
				<div class="space-y-5">
					{#each recent as group (group.label)}
						<div>
							<h3 class="mb-2 text-xs font-medium tracking-wider text-slate-500 uppercase">
								{group.label}
							</h3>
							<ul class="divide-y divide-white/5 rounded-2xl bg-slate-900/40 ring-1 ring-white/5">
								{#each group.items as l (l.startedAt + l.storyId)}
									<li>
										<svelte:element
											this={canOpen(l.storyId) ? 'a' : 'div'}
											href={canOpen(l.storyId)
												? resolve('/stories/[id]', { id: l.storyId })
												: undefined}
											class="flex items-center justify-between gap-4 px-4 py-3"
										>
											<span class="min-w-0 truncate">{l.title}</span>
											<span class="shrink-0 text-sm text-slate-400">
												{l.finished ? 'Finished' : formatListened(l.seconds)}
											</span>
										</svelte:element>
									</li>
								{/each}
							</ul>
						</div>
					{/each}
				</div>
			</section>

			<p class="text-center text-xs text-slate-500">
				Your listening history is kept on this phone only.
			</p>
		{/if}
	</main>
</div>
