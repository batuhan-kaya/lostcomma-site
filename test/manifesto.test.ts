import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOME } from '../src/server/content/home';
import { fontsFor } from '../src/server/og';
import { manifesto, pieces, role } from '../src/server/pages/home/manifesto';
import { leafError, homeLeaves } from '../src/server/data/texts';
import type { Ctx } from '../src/server/page';

/**
 * Every line of the manifesto fills the page from its first letter's edge to its last one's. The sizes
 * stand in home.css (the first paint and a visitor without scripts have them) and belong to the text in
 * content/home.ts: here each line is measured in the site's own font. Changed the text? The failing
 * message says the numbers to write.
 */
const css = readFileSync('src/styles/pages/home.css', 'utf8');
const phoneAt = css.indexOf('02 on a phone');
const wide = css.slice(css.indexOf('02 manifesto'), phoneAt);
const phone = css.slice(phoneAt, css.indexOf('03 services', phoneAt));

/** The last value a selector's rules give a property (later rules win: the sheet is written that way). */
function value(sheet: string, sel: string, prop: string): number | undefined {
  let out: number | undefined;
  for (const m of sheet.matchAll(/^\s*([^{}\n]+?) \{ ([^{}]*) \}$/gm)) {
    if (m[1] !== sel) continue;
    const v = new RegExp(`${prop}: (-?[.\\d]+)`).exec(m[2]!)?.[1];
    if (v !== undefined) out = Number(v);
  }
  return out;
}

interface Glyphish { bbox: { minX: number; maxX: number } }

/** How wide the letters are at one em (from ink to ink) and the first letter's own margin. */
async function ink(text: string, wdth: number, wght: number, ls: number): Promise<{ em: number; lsb: number }> {
  const fonts = await fontsFor('display', { built: () => null }, { wdth, wght });
  const runs: { font: (typeof fonts)[number]; text: string }[] = [];
  for (const ch of text) {
    const font = fonts.find((f) => f.hasGlyphForCodePoint(ch.codePointAt(0)!)) ?? fonts[0]!;
    const last = runs[runs.length - 1];
    if (last && last.font === font) last.text += ch;
    else runs.push({ font, text: ch });
  }
  let x = 0;
  let first: number | null = null;
  let end = 0;
  for (const r of runs) {
    const s = 1 / r.font.unitsPerEm;
    const laid = r.font.layout(r.text);
    laid.glyphs.forEach((g, i) => {
      const box = (g as unknown as Glyphish).bbox;
      const adv = laid.positions[i]!.xAdvance * s;
      first ??= box.minX * s;
      end = adv - box.maxX * s;
      x += adv + ls;
    });
  }
  return { em: x - ls - (first ?? 0) - end, lsb: first ?? 0 };
}

for (const lang of ['tr', 'en'] as const) {
  const lines = HOME[lang].manifesto;
  const look = (m: number, prop: string): number => value(wide, `:lang(${lang}) .mtx .m${m}`, prop) ?? value(wide, `.mtx .m${m}`, prop) ?? value(wide, '.mtx', prop)!;

  describe(`the manifesto's lines (${lang})`, () => {
    it('fill the page · each one larger and heavier than the one above', async () => {
      const say: string[] = [];
      const sizes: number[] = [];
      for (const [i, line] of lines.entries()) {
        const m = role(i, lines.length);
        const { em, lsb } = await ink(pieces(line).join(' '), look(m, '--wd'), look(m, '--wg'), look(m, '--ls'));
        const fs = value(wide, `:lang(${lang}) .mtx .m${m}`, '--fs') ?? 0;
        if (Math.abs(fs - 100 / em) > 0.02 || Math.abs((value(wide, `:lang(${lang}) .mtx .m${m}`, '--lsb') ?? 0) - lsb) > 0.002) say.push(`:lang(${lang}) .mtx .m${m} { --fs: ${(100 / em).toFixed(3)}; --lsb: ${lsb.toFixed(4)}; }`);
        sizes.push(fs);
      }
      expect(say).toEqual([]);
      expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
      expect(value(wide, `:lang(${lang}) .mtx`, '--f1')).toBe(sizes[0]);
      const weights = [1, 2, 3, 4, 5].map((m) => look(m, '--wg'));
      expect(weights).toEqual([...weights].sort((a, b) => a - b));
    });

    it('do the same on a phone · piece by piece', async () => {
      const say: string[] = [];
      const sizes: number[] = [];
      let k = 0;
      for (const [i, line] of lines.entries()) {
        const m = role(i, lines.length);
        for (const p of pieces(line)) {
          const sel = `:lang(${lang}) .mtx .p${++k}`;
          const wd = value(phone, sel, '--wd') ?? 0;
          expect(wd, `${sel} --wd (${p})`).toBeGreaterThanOrEqual(50);
          const { em, lsb } = await ink(p, wd, look(m, '--wg'), look(m, '--ls'));
          const fs = value(phone, sel, '--fs') ?? 0;
          if (Math.abs(fs - 100 / em) > 0.04 || Math.abs((value(phone, sel, '--lsb') ?? 0) - lsb) > 0.002) say.push(`${sel} { --wd: ${wd}; --fs: ${(100 / em).toFixed(3)}; --lsb: ${lsb.toFixed(4)}; }`);
          sizes.push(fs);
        }
      }
      expect(say).toEqual([]);
      expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
      expect(value(phone, `:lang(${lang}) .mtx`, '--f1')).toBe(sizes[0]);
      // The smallest line is still a size people read at 320 px (284 px of text).
      expect(sizes[0]! * 2.84).toBeGreaterThan(22);
      // The frame's line is the last piece's.
      expect(value(phone, `:lang(${lang}) .mtx .m5`, '--fs') ?? look(5, '--fs')).toBe(sizes[sizes.length - 1]);
    });
  });
}

describe('the manifesto on the page', () => {
  const ctx = (lines: string[]): Ctx => ({ lang: 'tr', t: (s: string) => s, texts: { home: () => ({ ...HOME.tr, manifesto: lines }) } }) as unknown as Ctx;
  const words = (s: string): string => s.replace(/<h2[\s\S]*?<\/h2>|<span class="mfr[\s\S]*?<\/b><\/span><\/span>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

  it('is one text a reader hears in one go · nothing to accept or reject', () => {
    const out = String(manifesto(ctx(HOME.tr.manifesto)));
    expect(words(out)).toBe('Küçük bir stüdyoyuz. Tasarım ve kod aynı masada oturur. Hızlı açılan ve yavaş unutulan işler yaparız. Fazlasını siler kalanı parlatırız. Bir virgül. Koca fark.');
    expect(out).toContain('<i class="mstop">.</i>');
    expect(out).not.toMatch(/<button|<del|<ins|data-fit/);
  });

  it('a text from the panel is measured by the script · any three to six lines have a place', () => {
    const out = String(manifesto(ctx(['Az konuşuruz.', 'Çok çizeriz.', 'Bitince belli olur'])));
    expect(out).toContain('data-fit');
    expect(out).not.toContain('mstop');
    for (const n of [3, 4, 5, 6]) {
      const roles = Array.from({ length: n }, (_, i) => role(i, n));
      expect(roles[0]).toBe(1);
      expect(roles.slice(-2)).toEqual([4, 5]);
    }
    const leaf = homeLeaves().find((l) => l.path === 'manifesto')!;
    expect(leafError(leaf, 'Bir satır.\nİki satır.')).toMatch(/Üç ile altı/);
    expect(leafError(leaf, `${'uzun '.repeat(20)}\nb\nc`)).toMatch(/90 karakter/);
    expect(leafError(leaf, HOME.tr.manifesto.join('\n'))).toBeNull();
  });
});
