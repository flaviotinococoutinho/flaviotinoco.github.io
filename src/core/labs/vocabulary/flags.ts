/**
 * The words of the flags lab (model in src/core/labs/flags.ts): the events a video player receives, one letter
 * per event, and the longest history. The parameter table every lab loads (src/core/labs/widgets.ts) reads them,
 * and the bundler puts each module in a single chunk with every export any page uses; defined in flags.ts, they
 * would carry the automaton into the chunk all eight labs share.
 */
export const PLAYER_EVENTS = ['play', 'pause', 'stop', 'rewind'] as const;
export type PlayerEvent = (typeof PLAYER_EVENTS)[number];

/** One letter per event: the lab's state string, permalink and scrolly steps are words over this alphabet. */
export const EVENT_CODE: Readonly<Record<PlayerEvent, string>> = { play: 'p', pause: 'a', stop: 's', rewind: 'r' };
export const EVENT_ALPHABET = PLAYER_EVENTS.map((e) => EVENT_CODE[e]).join('');
/** Longest history the lab keeps (the oldest events stay; further ones are not appended). */
export const MAX_EVENTS = 24;
