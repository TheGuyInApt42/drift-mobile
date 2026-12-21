<!--
	Settings — ambient default, plus About (privacy, feedback, version).
	Sleep timer default, playback speed, etc. slot in as they're built.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Capacitor } from '@capacitor/core';
	import { App } from '@capacitor/app';
	import { ambient, toggleAmbient } from '$lib/state/ambient.svelte';

	const CONTACT = 'jarrod@gorhamwebconsulting.com';
	const feedbackHref = `mailto:${CONTACT}?subject=${encodeURIComponent('Tellah feedback')}`;

	// Version from the installed build (versionName / versionCode) on a phone.
	let version = $state<string | null>(null);
	onMount(() => {
		if (!Capacitor.isNativePlatform()) return;
		App.getInfo()
			.then((info) => (version = `${info.version} (${info.build})`))
			.catch(() => {});
	});

	const row = 'flex items-center justify-between gap-4 p-4 sm:p-5';
	const chevron = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 6 6 6-6 6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
</script>

<div
	class="relative min-h-[100svh] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100"
>
	<header class="px-6 pt-6 pb-4 sm:px-10">
		<h1 class="text-2xl font-semibold tracking-wide">Settings</h1>
	</header>

	<main class="space-y-8 px-6 sm:px-10">
		<div class="rounded-2xl bg-slate-900/50 ring-1 ring-white/5">
			<div class={row}>
				<div>
					<p class="font-medium">Ambient rain sound</p>
					<p class="mt-0.5 text-sm text-slate-400">Plays softly while you browse the library.</p>
				</div>
				<button
					class="relative flex h-6 w-11 shrink-0 items-center rounded-full bg-slate-700 transition"
					onclick={() => toggleAmbient()}
					aria-pressed={ambient.enabled}
					aria-label={`Ambient rain sound ${ambient.enabled ? 'on' : 'off'}`}
				>
					<span
						class="absolute h-5 w-5 rounded-full bg-amber-300 transition-transform"
						style:transform={ambient.enabled ? 'translateX(22px)' : 'translateX(2px)'}
					></span>
				</button>
			</div>
		</div>

		<section>
			<h2 class="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">About</h2>
			<div class="divide-y divide-white/5 rounded-2xl bg-slate-900/50 ring-1 ring-white/5">
				<a href={feedbackHref} class={row}>
					<div>
						<p class="font-medium">Send feedback</p>
						<p class="mt-0.5 text-sm text-slate-400">Ideas, problems, or a story you'd like to hear.</p>
					</div>
					<span class="text-slate-500">{@html chevron}</span>
				</a>
				<a href={resolve('/privacy')} class={row}>
					<p class="font-medium">Privacy policy</p>
					<span class="text-slate-500">{@html chevron}</span>
				</a>
				{#if version}
					<div class={row}>
						<p class="font-medium">Version</p>
						<p class="text-sm text-slate-400 tabular-nums">{version}</p>
					</div>
				{/if}
			</div>
		</section>
	</main>
</div>
