/**
 * 02 · Manifesto: one text that starts small and ends big. The lines grow with the scroll (home.css ·
 * no script). The last one waits in the first line's size: design takes it by the corner and pulls it
 * as wide as the page. Where the team does not come below the hero (touch screens) it is pulled by
 * itself. After that the corner is the visitor's: make it small and design puts it back.
 * Without scripts · with less motion · on a still page the finished text simply stands there.
 */
import type { Crew } from '../lib/crew';
import { reducedMotion } from '../lib/motion';
import { t } from '../lib/t';
import { $, $$, doing, whenNear } from './shared';

/** A hand's pull: it sets off gently · is fastest a little before half way · lands softly. */
const pullEase = (x: number): number => {
  const u = x ** 0.86;
  return u * u * u * (10 - 15 * u + 6 * u * u);
};
/** Let go: it springs back a touch past its size. */
const backEase = (x: number): number => 1 + 1.9 * (x - 1) ** 3 + 0.9 * (x - 1) ** 2;

const PHONE = '(max-width: 640px)';

export class Manifesto {
  private readonly text = $('[data-mtx]');
  private readonly big = $('[data-big]');
  private readonly grip = $('[data-grip]');
  private readonly px = $('[data-mpx]');
  /** How big the last line stands · 1 is as wide as the page. */
  private g = 1;
  /** Its size at first: the first line's. */
  private small = 0.2;
  private played = false;
  private raf = 0;
  /** Every new pull or grab takes the line over: the one before it stops where it is. */
  private turn = 0;
  private ctrl: AbortController | null = null;
  private seen = false;
  private onSeen: (() => void)[] = [];

  constructor(private readonly crew: Crew | null) {
    const { text, big } = this;
    if (!text || !big) return;
    if (text.hasAttribute('data-fit')) {
      whenNear(text, () => this.fit());
      matchMedia(PHONE).addEventListener('change', () => this.fit());
      // Measured before the display face arrived (a slow connection): the stand-in's widths are wrong · measure again.
      document.fonts?.addEventListener('loadingdone', () => this.fit());
    }
    if (reducedMotion() || document.documentElement.classList.contains('still')) {
      this.played = true;
      return;
    }
    big.classList.add('wait', 'live');
    this.watch();
    this.handle();
  }

  /** The rest of the page asks for less motion later on (Studio · Display): the line stands finished. */
  private get still(): boolean {
    return reducedMotion() || document.documentElement.classList.contains('still');
  }

  /* ---------------- sizes ---------------- */

  /** A text from the panel: measure every line and give it the size that fills the page. */
  private fit(): void {
    const { text, big } = this;
    if (!text || !big) return;
    const phone = matchMedia(PHONE).matches;
    for (const el of [text, ...$$<HTMLElement>('.ml, .mp', text)]) for (const p of ['--fs', '--lsb', '--f1']) el.style.removeProperty(p);
    const rows = $$<HTMLElement>(phone ? '.mp' : '.ml', text);
    const W = text.clientWidth;
    const range = document.createRange();
    text.classList.add('fitting');
    for (const el of rows) {
      el.style.setProperty('--fs', '10');
      el.style.setProperty('--lsb', '.035');
    }
    const sizes = rows.map((el) => {
      range.selectNodeContents(el.querySelector('.mx') ?? el);
      // The first and the last letter's own margins hang out (about .045 em together · --fs 10 is a tenth of the width).
      return (10 * W) / Math.max(1, range.getBoundingClientRect().width - 0.0045 * W);
    });
    rows.forEach((el, i) => el.style.setProperty('--fs', sizes[i]!.toFixed(3)));
    text.style.setProperty('--f1', sizes[0]!.toFixed(3));
    if (phone) big.style.setProperty('--fs', sizes[sizes.length - 1]!.toFixed(3));
    text.classList.remove('fitting');
    this.measure();
  }

  private measure(): void {
    const { text, big } = this;
    if (!text || !big) return;
    const first = matchMedia(PHONE).matches ? $('.mp', text) : $('.ml', text);
    if (first) this.small = parseFloat(getComputedStyle(first).fontSize) / parseFloat(getComputedStyle(big).fontSize);
  }

  private set(g: number): void {
    const { big, px } = this;
    if (!big) return;
    this.g = g;
    big.classList.remove('wait');
    big.style.setProperty('--g', g.toFixed(4));
    if (px) px.textContent = `· ${Math.round(parseFloat(getComputedStyle(big).fontSize) * g)}`;
  }

  /* ---------------- pulling ---------------- */

  /** Bring the line to a size over `ms` · `each` runs on every frame. Resolves false when someone else took it over. */
  private pull(to: number, ms: number, ease: (x: number) => number, each?: () => void): Promise<boolean> {
    cancelAnimationFrame(this.raf);
    const mine = ++this.turn;
    const from = this.g;
    return new Promise((done) => {
      let t0 = 0;
      const step = (now: number) => {
        if (mine !== this.turn) return done(false);
        t0 ||= now;
        const x = Math.min(1, (now - t0) / ms);
        this.set(from + (to - from) * ease(x));
        each?.();
        if (x < 1) this.raf = requestAnimationFrame(step);
        else done(true);
      };
      this.raf = requestAnimationFrame(step);
    });
  }

  private select(on: boolean): void {
    this.big?.classList.toggle('sel', on);
  }

  /** Nobody is there to pull it (a touch screen · the visitor scrolled on): it goes by itself. */
  private async alone(ms = 1300): Promise<void> {
    this.played = true;
    if (this.still) return this.set(1);
    this.select(true);
    if (await this.pull(1, ms, pullEase)) window.setTimeout(() => !this.held && this.select(false), 1400);
  }

  /** The big line is on the screen (most of it). */
  private watch(): void {
    const big = this.big!;
    whenNear(big, () => {
      this.measure();
      if (!this.played) {
        this.set(this.small);
        this.select(true);
      }
    });
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        const above = e.boundingClientRect.top < 0;
        this.seen = e.intersectionRatio >= 0.6 || (e.isIntersecting && e.intersectionRect.height > innerHeight * 0.3);
        if (this.seen) for (const f of this.onSeen.splice(0)) f();
        if (this.played) return io.disconnect();
        const team = !!this.crew?.animates('mf');
        if (this.seen && !team) window.setTimeout(() => !this.played && void this.alone(), 420);
        // Scrolled past before anyone got to it: it is finished when the visitor comes back.
        if (above && !e.isIntersecting) {
          this.played = true;
          this.turn++;
          this.set(1);
          this.select(false);
        }
      },
      { threshold: [0, 0.3, 0.6, 1] },
    );
    io.observe(big);
  }

  private untilSeen(signal: AbortSignal): Promise<void> {
    if (this.seen) return Promise.resolve();
    return new Promise((ok, no) => {
      this.onSeen.push(ok);
      signal.addEventListener('abort', () => no(signal.reason), { once: true });
    });
  }

  /** Design takes the corner and pulls the line as wide as the page. */
  private async byHand(c: Crew, signal: AbortSignal, says: string): Promise<void> {
    const at = { el: this.grip, fx: 0.5, fy: 0.5 };
    this.select(true);
    await c.go('design', at, signal, 1800);
    if (this.held) return;
    c.press('design');
    await c.sleep(180, signal);
    const far = 1 - this.g;
    const done = await this.pull(1, 620 + 900 * Math.sqrt(far), pullEase, () => c.hold('design', at));
    if (!done) return c.home('design');
    c.aim('design', at);
    this.played = true;
    await c.sleep(260, signal);
    c.say('design', says, 2400);
    await c.sleep(2300, signal);
    if (!this.held) this.select(false);
    c.home('design');
  }

  scene = async (c: Crew, signal: AbortSignal): Promise<void> => {
    if (this.played) return;
    await this.untilSeen(signal);
    await c.sleep(620, signal);
    if (this.played || this.held) return;
    doing.design = t('Manifestoyu büyütüyor');
    try {
      await this.byHand(c, signal, t('biraz büyüttüm'));
    } finally {
      // The section changed half way: it finishes by itself.
      if (!this.held && this.g < 1) void this.alone(700);
    }
  };

  /* ---------------- the visitor's corner ---------------- */

  private held = false;

  private handle(): void {
    const { grip, big } = this;
    if (!grip || !big) return;
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      this.ctrl?.abort(new DOMException('the visitor has it', 'AbortError'));
      this.measure();
      this.held = true;
      this.played = true;
      this.turn++;
      this.select(true);
      grip.setPointerCapture(e.pointerId);
      const box = big.getBoundingClientRect();
      // Where on the corner it was taken: the line never jumps under the pointer.
      const off = box.left + box.width * this.g - e.clientX;
      const move = (m: PointerEvent) => this.set(Math.min(1, Math.max(this.small, (m.clientX + off - box.left) / box.width)));
      const up = () => {
        grip.removeEventListener('pointermove', move);
        this.held = false;
        void this.back();
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('lostpointercapture', up, { once: true });
    });
  }

  /** The visitor let go. A small "big difference" does not stay: the team (or a spring) brings it back. */
  private async back(): Promise<void> {
    if (this.g > 0.985 || this.still) {
      this.set(1);
      return this.select(false);
    }
    const c = this.crew;
    if (!c?.animates('mf') || c.current !== 'mf' || !c.visible('design')) {
      if (await this.pull(1, 760, backEase)) this.select(false);
      return;
    }
    const ctrl = (this.ctrl = new AbortController());
    try {
      await c.sleep(420, ctrl.signal);
      await this.byHand(c, ctrl.signal, t('büyük kalsın'));
    } catch {
      /* the visitor took it again */
    }
  }
}
