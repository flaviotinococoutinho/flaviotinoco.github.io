/**
 * <ft-bridge-plate> — the bridge of the home page turning as it crosses the screen.
 *
 * The four frames are drawn at build time (src/components/chrome/BridgePlate.astro); this element only turns them,
 * by a fraction of BRIDGE_SWING set by the bridge's progress across the viewport (src/core/chrome/depth.ts), and
 * redraws each frame with the same pure function (src/core/chrome/plate.ts). Seeing a projection turn is how the eye
 * recovers depth from a flat drawing (the kinetic depth effect, Wallach and O'Connell, 1953): the three plans turn
 * flat on the ground, the last frame turns as a solid. Scroll-linked and reversible, never on its own: the page
 * does not move unless the reader does.
 *
 * Nothing runs with reduced motion (the system's or the reader's): the drawing stays as it was built. The loop
 * listens to scroll only while the bridge is on screen; the only layout read is on entry and on resize.
 */
import { viewProgress } from '../../core/chrome/depth.ts';
import { bridgeFrame, bridgeTurn, bridgeView, markClass, plate, type Mark } from '../../core/chrome/plate.ts';

const TAG = 'ft-bridge-plate';
const SVG = 'http://www.w3.org/2000/svg';

const motionEnabled = (): boolean =>
  getComputedStyle(document.documentElement).getPropertyValue('--motion').trim() !== '0';

/** Brings a frame's children in line with its marks, reusing the elements that are already there. */
const draw = (group: Element, marks: readonly Mark[]): void => {
  marks.forEach((mark, i) => {
    const tag = mark.kind === 'path' ? 'path' : 'circle';
    let el = group.children[i];
    if (el?.localName !== tag) {
      const fresh = document.createElementNS(SVG, tag);
      if (el === undefined) group.append(fresh);
      else el.replaceWith(fresh);
      el = fresh;
    }
    el.setAttribute('class', markClass(mark));
    if (mark.stratum === null) el.removeAttribute('data-stratum');
    else el.setAttribute('data-stratum', mark.stratum);
    if (mark.kind === 'path') {
      el.setAttribute('d', mark.d);
    } else {
      el.setAttribute('cx', mark.x.toFixed(1));
      el.setAttribute('cy', mark.y.toFixed(1));
      if (!el.hasAttribute('r')) el.setAttribute('r', '5');
    }
  });
  while (group.children.length > marks.length) group.lastElementChild?.remove();
};

class FtBridgePlate extends HTMLElement {
  #frames: readonly Element[] = [];
  #abort: AbortController | null = null;
  #io: IntersectionObserver | null = null;
  #frame = 0;
  #docTop = 0;
  #height = 0;
  #viewport = 1;
  #visible = false;
  #running = false;
  #turn = 0;

  connectedCallback(): void {
    this.#frames = Array.from(this.querySelectorAll('[data-frame]'));
    if (this.#frames.length === 0) return;
    this.#abort = new AbortController();
    const { signal } = this.#abort;

    this.#io = new IntersectionObserver((entries) => {
      for (const entry of entries) this.#visible = entry.isIntersecting;
      this.#update();
    });
    this.#io.observe(this);

    window.addEventListener('resize', () => this.#measure(), { passive: true, signal });
    // The reader's motion preference arrives as data-motion on <html> (the pre-paint script, <ft-preferences>).
    const observer = new MutationObserver(() => this.#update());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    signal.addEventListener('abort', () => observer.disconnect());
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => this.#update(), { signal });

    // Turned to where the page is before the bridge is seen, so it never jumps into place on screen.
    if (motionEnabled()) {
      this.#running = true;
      this.#measure();
      this.#running = false;
    }
  }

  disconnectedCallback(): void {
    this.#stop();
    this.#io?.disconnect();
    this.#io = null;
    this.#abort?.abort();
    this.#abort = null;
  }

  #update(): void {
    if (!motionEnabled()) {
      this.#stop();
      this.#render(0);
      return;
    }
    if (this.#visible) this.#start();
    else this.#stop();
  }

  #start(): void {
    if (this.#running) return;
    this.#running = true;
    window.addEventListener('scroll', this.#onScroll, { passive: true });
    this.#measure();
  }

  #stop(): void {
    if (!this.#running) return;
    this.#running = false;
    window.removeEventListener('scroll', this.#onScroll);
    if (this.#frame !== 0) cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  #measure(): void {
    if (!this.#running) return;
    const rect = this.getBoundingClientRect();
    this.#docTop = rect.top + window.scrollY;
    this.#height = rect.height;
    this.#viewport = window.innerHeight;
    this.#tick();
  }

  #onScroll = (): void => {
    if (this.#frame === 0) this.#frame = requestAnimationFrame(this.#tick);
  };

  #tick = (): void => {
    this.#frame = 0;
    this.#render(bridgeTurn(viewProgress(this.#docTop - window.scrollY, this.#height, this.#viewport)));
  };

  /** Redraws the frames for a turn, unless it is (to a hundredth of a degree) the one already drawn. */
  #render(turn: number): void {
    if (Math.abs(turn - this.#turn) < 2e-4) return;
    this.#turn = turn;
    this.#frames.forEach((group, i) => {
      draw(group, plate(Math.min(3, i) as 0 | 1 | 2 | 3, bridgeView(i, turn), bridgeFrame(i)));
    });
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, FtBridgePlate);
