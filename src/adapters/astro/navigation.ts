/**
 * The inline declarations of navigation that every page carries in its <head> (ADR 0015), each with the CSP
 * hash that allows it (imperative shell: node:crypto). Their content is the pure model's
 * (src/core/chrome/transition.ts).
 *
 *  - The view-transition opt-in, an inline <style>: it must be known when <body> starts (transition.ts, point
 *    1), which an external stylesheet does not guarantee.
 *  - The speculation rules, an inline <script type="speculationrules">. Inline rules present in the initial
 *    HTML are allowed by a hash-source in script-src — the 'inline-speculation-rules' keyword only covers rules
 *    that a hashed script inserts — the same route the pre-paint preferences script takes (prefs-init.ts).
 *    Without JavaScript the rules still apply: they are data the browser reads, not code.
 */
import { createHash } from 'node:crypto';
import { VIEW_TRANSITION_OPT_IN, speculationRules } from '../../core/chrome/transition.ts';

export interface Inline {
  /** The text of the element, exactly as hashed. */
  readonly text: string;
  /** CSP hash-source of `text`. */
  readonly hash: `sha256-${string}`;
}

const inline = (text: string): Inline => ({
  text,
  hash: `sha256-${createHash('sha256').update(text).digest('base64')}`,
});

/** The <style> with the view-transition opt-in; its hash goes to style-src. */
export const viewTransitionStyle = (): Inline => inline(VIEW_TRANSITION_OPT_IN);

/** The <script type="speculationrules"> of the pages under `base`; its hash goes to script-src. */
export const speculationScript = (base: string): Inline => inline(JSON.stringify(speculationRules(base)));
