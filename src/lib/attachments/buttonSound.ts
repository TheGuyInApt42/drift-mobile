import { wireUp, type SoundName, type WireUpOptions } from 'button-sounds';
import type { Attachment } from 'svelte/attachments';

/**
 * Press/release click sounds for a button or link.
 *
 *   <button {@attach buttonSound()}>Play</button>
 *   <a href={...} {@attach buttonSound('sd-resonant', { volume: 0.25 })}>Resume</a>
 *
 * An attachment runs only in the browser, once the element exists, and the
 * cleanup wireUp() returns runs when the element goes away.
 */
export function buttonSound(
	name: SoundName = 'sd-resonant',
	options: WireUpOptions = { volume: 0.35, pitchVariation: 0.05 }
): Attachment<HTMLElement> {
	return (element) => wireUp(element, name, options);
}
