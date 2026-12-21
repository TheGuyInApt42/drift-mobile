<!--
	Privacy policy, in the app so it opens offline. Keep it in step with
	legal/privacy.html, the public copy linked from the Play listing.
-->
<script lang="ts">
	import { resolve } from '$app/paths';

	const EFFECTIVE = 'December 21, 2026';
	const CONTACT = 'jarrod@gorhamwebconsulting.com';
</script>

<div
	class="relative min-h-[100svh] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100"
>
	<header class="px-6 pt-6 pb-2 sm:px-10">
		<a
			href={resolve('/settings')}
			class="mb-4 inline-flex items-center gap-2 text-slate-300 transition hover:text-white"
		>
			<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
				<path d="M19 12H5M12 19l-7-7 7-7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
			Settings
		</a>
		<h1 class="text-2xl font-semibold tracking-wide">Privacy policy</h1>
		<p class="mt-1 text-sm text-slate-400">Effective {EFFECTIVE}</p>
	</header>

	<main class="policy mx-auto max-w-2xl px-6 pb-10 sm:px-10">
		<p>
			Tellah is made by Gorham Web Consulting. In short: Tellah has no accounts, no ads and no
			analytics. We don't collect, sell or share personal information about you.
		</p>

		<h2>What stays on your phone</h2>
		<p>
			Tellah saves a few things on your device so it works the way you expect: where you stopped
			in each story, your Up Next list, your listening history and your settings. This information
			is never sent to us. Uninstalling Tellah or clearing its storage deletes it. If you use
			Android's device backup, Android may include it in your own backup.
		</p>

		<h2>What happens when you play a story</h2>
		<p>
			Stories, audio and cover images are downloaded from servers we run on Cloudflare. Like any
			web server, Cloudflare receives your IP address and basic technical details, such as your
			device type, in order to deliver them. We don't use this to identify you, build a profile or
			track you. Cloudflare handles it under the
			<a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">Cloudflare privacy policy</a>.
		</p>

		<h2>Notifications</h2>
		<p>
			While a story plays, Tellah shows a notification with playback controls. It's created on
			your phone and sends nothing to us.
		</p>

		<h2>Children</h2>
		<p>
			Tellah is for listeners of all ages. Because it collects no personal information, it
			collects none from children under 13 either.
		</p>

		<h2>Changes</h2>
		<p>
			If this policy changes, we'll update it here and change the effective date above.
		</p>

		<h2>Contact</h2>
		<p>
			Questions about privacy or anything else: <a href="mailto:{CONTACT}">{CONTACT}</a>
		</p>
	</main>
</div>

<style>
	.policy :global(p) {
		margin-top: 0.75rem;
		line-height: 1.65;
		color: rgb(203 213 225);
	}
	.policy :global(h2) {
		margin-top: 1.75rem;
		font-size: 1.05rem;
		font-weight: 600;
		color: rgb(241 245 249);
	}
	.policy :global(a) {
		color: #fcd34d;
		text-decoration: underline;
		text-underline-offset: 2px;
	}
</style>
