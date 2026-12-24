import { HOME } from '../../content/home';
import { html, type Safe } from '../../html';
import type { Ctx } from '../../page';

/** The role of a line: the first is m1 · the last two are m4 and m5 · whatever is between is m2 and m3. */
export function role(i: number, n: number): 1 | 2 | 3 | 4 | 5 {
  if (i === n - 1) return 5;
  if (i === 0) return 1;
  if (i === n - 2) return 4;
  return i === 1 ? 2 : 3;
}

/** The pieces of a line: a phone gives each one its own line. */
export const pieces = (line: string): string[] => line.split('/').map((s) => s.trim()).filter(Boolean);

/**
 * 02 · Manifesto. One text that starts small and ends big. Every line fills the page from edge to
 * edge and each one is larger and heavier than the one above it. On the way in they all start in the
 * first line's size and grow with the scroll (home.css). The last line is pulled to its size by the
 * team · the visitor can take the same corner (client/home/manifesto.ts).
 * The server renders the finished text: without scripts · with less motion it simply stands there.
 */
export function manifesto(ctx: Ctx): Safe {
  const { t, lang } = ctx;
  const lines = ctx.texts.home(lang).manifesto;
  // The sizes in home.css are measured for the text in the code. A text from the panel is measured by the script.
  const own = lines.join('\n') === HOME[lang].manifesto.join('\n');
  let k = 0;
  const parts = (line: string, last: boolean): Safe[] => {
    const ps = pieces(line);
    return ps.map((p, j) => {
      const end = last && j === ps.length - 1 ? /[.!?]$/.exec(p) : null;
      // The space between two pieces keeps the text one text (a reader · a copy and paste).
      return html`<span class="mp p${++k}">${end ? html`${p.slice(0, -1)}<i class="mstop">${end[0]}</i>` : p}</span>${j < ps.length - 1 ? ' ' : ''}`;
    });
  };
  const text = lines.map((line, i) => {
    const m = role(i, lines.length);
    if (m !== 5) return html`<span class="ml m${m}">${parts(line, false)}</span> `;
    return html`<span class="ml m5" data-big data-rest="design" data-rest-at="0.9 1" data-rest-at-m="0.8 1.1"><span class="mx" data-mx>${parts(line, true)}</span><span class="mfr" aria-hidden="true"><i class="hh hA"></i><i class="hh hB"></i><i class="hh hC"></i><i class="hh hD" data-grip></i><span class="sz mono">${t('Metin')} <b data-mpx></b></span></span></span>`;
  });
  return html`<section class="mf" data-sec="mf" id="manifesto" data-host="design">
<div class="wrap">
<h2 class="kick mono"><span>(02)</span><span>Manifesto</span></h2>
<p class="mtx" data-mtx${own ? '' : html` data-fit`}>${text}</p>
</div>
</section>`;
}
