import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { HOME } from '../src/server/content/home';
import { watchErrors } from './checks';

const visibleCursors = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.crew [data-cur]')].filter((e) => Number(getComputedStyle(e).opacity) > 0.5).map((e) => e.dataset.cur));

const toSection = (page: Page, sec: string) =>
  page.evaluate((s) => {
    const el = document.querySelector(`[data-sec="${s}"]`)!;
    window.scrollTo(0, el.getBoundingClientRect().top + scrollY);
  }, sec);

test.describe('homepage · desktop interactions', () => {
  test.skip(({ isMobile, hasTouch }) => isMobile || hasTouch, 'pointer devices');

  test('word box · publish · popovers', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/en');
    const word = page.locator('[data-word]');
    const before = await word.textContent();
    await page.locator('[data-wbox]').click();
    await expect(word).not.toHaveText(before ?? '');
    await expect(page.locator('[data-pubtxt]')).toHaveText('Draft · 1 change');
    await page.locator('[data-pub]').click();
    await expect(page.locator('[data-pubtxt]')).toHaveText(/^Live · v\d+$/);
    await page.locator('[data-pop="design"]').click();
    await expect(page.locator('[data-popv]')).toBeVisible();
    await expect(page.locator('[data-popv] b')).toHaveText('design');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-popv]')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('below the hero there is never more than one team cursor', async ({ page }) => {
    await page.goto('/en');
    await expect.poll(() => visibleCursors(page), { timeout: 5000 }).toHaveLength(3);
    for (const sec of ['mf', 'svc', 'work', 'prc', 'ctc']) {
      await toSection(page, sec);
      await page.waitForTimeout(1200);
      for (let i = 0; i < 6; i++) {
        expect((await visibleCursors(page)).length, sec).toBeLessThanOrEqual(1);
        await page.waitForTimeout(400);
      }
    }
  });

  test('hero: the size label says the real size and never covers a word · in both languages', async ({ page }) => {
    // No scenes: the team does not change the word under the test.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const lang of ['tr', 'en'] as const) {
      for (const width of [1440, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${lang}`);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        const px = await page.locator('.hl').evaluate((h) => Math.round(parseFloat(getComputedStyle(h).fontSize)));
        // The label is placed when the box is selected (the scene does it · here a resize while it shows).
        await page.evaluate(() => {
          document.querySelector('[data-wbox]')!.classList.add('sel');
          window.dispatchEvent(new Event('resize'));
        });
        await expect(page.locator('.wbox .sz')).toHaveText(`${lang === 'tr' ? 'Metin' : 'Text'} · ${px}`);
        // Every word the team types: the label (under or beside the box) touches no other line.
        const hits = await page.evaluate((list) => {
          const box = document.querySelector<HTMLElement>('[data-wbox]')!;
          box.classList.add('sel');
          const out: string[] = [];
          for (const w of list) {
            document.querySelector('[data-word]')!.textContent = w;
            const sz = box.querySelector('.sz')!;
            if (!sz.getClientRects().length) continue;
            const r = sz.getBoundingClientRect();
            const walk = document.createTreeWalker(document.querySelector('[data-sec="hero"]')!, NodeFilter.SHOW_TEXT);
            const range = document.createRange();
            for (let n = walk.nextNode(); n; n = walk.nextNode()) {
              const host = n.parentElement!;
              if (!n.nodeValue?.trim() || box.contains(host) || host.closest('[aria-hidden="true"]')) continue;
              if (!host.checkVisibility({ visibilityProperty: true })) continue;
              range.selectNodeContents(n);
              for (const l of range.getClientRects()) if (r.left < l.right && l.left < r.right && r.top < l.bottom && l.top < r.bottom) out.push(`${w} × ${n.nodeValue.trim().slice(0, 20)}`);
            }
            if (r.right > document.documentElement.clientWidth) out.push(`${w} off screen`);
          }
          return out;
        }, HOME[lang].words);
        expect(hits, `${lang} at ${width}`).toEqual([]);
      }
    }
  });

  test('manifesto: one text · every line fills the page · design pulls the last one there · the corner is the visitor’s', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/tr');
    // Nothing to accept or reject: the section is its name and one text.
    await expect(page.locator('.mf button, .mf a')).toHaveCount(0);
    await expect(page.locator('.mf h2')).toHaveText('(02)Manifesto');
    const big = page.locator('[data-big]');
    const wide = () => big.evaluate((e) => e.querySelector('.mx')!.getBoundingClientRect().width / e.getBoundingClientRect().width);
    // It waits small · in the first line's size.
    expect(await wide()).toBeLessThan(0.4);
    await toSection(page, 'mf');
    await big.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().bottom + scrollY - innerHeight + 60, behavior: 'instant' }));
    await expect(big).toHaveClass(/sel/);
    await expect.poll(wide, { timeout: 12_000 }).toBeGreaterThan(0.98);
    await expect(page.locator('.cur.c-design.say .bub')).toHaveText('biraz büyüttüm');
    // Every line: from one edge of the text to the other (the letters · not their boxes).
    const ends = await page.locator('[data-mtx]').evaluate((t) => {
      const W = t.getBoundingClientRect();
      const r = document.createRange();
      return [...t.querySelectorAll('.ml')].map((l) => {
        r.selectNodeContents(l.querySelector('.mx') ?? l);
        const b = r.getBoundingClientRect();
        const em = parseFloat(getComputedStyle(l).fontSize);
        return Math.max(Math.abs(b.left - W.left), Math.abs(b.right - W.right)) / em;
      });
    });
    expect(ends).toHaveLength(5);
    for (const e of ends) expect(e).toBeLessThan(0.09);
    // Make the big difference small: design does not let it stay so.
    await expect(big).not.toHaveClass(/sel/, { timeout: 8000 });
    const grip = (await page.locator('[data-grip]').boundingBox())!;
    await page.mouse.move(grip.x + 6, grip.y + 6);
    await page.mouse.down();
    await page.mouse.move(grip.x - 500, grip.y - 60, { steps: 8 });
    expect(await wide()).toBeLessThan(0.7);
    await expect(page.locator('[data-mpx]')).toHaveText(/^· \d+$/);
    await page.mouse.up();
    await page.mouse.move(700, 40);
    await expect.poll(wide, { timeout: 9000 }).toBeGreaterThan(0.98);
    await expect(page.locator('.cur.c-design.say .bub')).toHaveText('büyük kalsın');
    expect(errors).toEqual([]);
  });

  test('manifesto: left half way it finishes by itself · nobody finds it small on the way back', async ({ page }) => {
    await page.goto('/en');
    const g = () => page.locator('[data-big]').evaluate((e) => Number(getComputedStyle(e).getPropertyValue('--g')));
    await page.locator('[data-big]').evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight + 120, behavior: 'instant' }));
    await expect.poll(g).toBeLessThan(0.5);
    await page.waitForTimeout(200);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expect.poll(g).toBe(1);
  });

  test('manifesto: a text from the panel fills the page too (measured by the script)', async ({ page }) => {
    // The page as the panel's Metinler would have it: another text · no sizes for it in the CSS.
    await page.route('**/en', async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replace(/<p class="mtx" data-mtx>/, '<p class="mtx" data-mtx data-fit>').replace('We are a small studio.', 'We are three people in Istanbul.').replace('One comma.', 'One period.');
      await route.fulfill({ response: res, body });
    });
    // The letters come late: the first measure sees the stand-in face.
    await page.route('**/*.woff2', async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      await route.continue();
    });
    await page.goto('/en');
    await toSection(page, 'mf');
    await expect.poll(() => page.locator('[data-big]').evaluate((e) => Number(getComputedStyle(e).getPropertyValue('--g'))), { timeout: 14_000 }).toBe(1);
    const lines = await page.locator('[data-mtx]').evaluate((t) => {
      const W = t.getBoundingClientRect();
      const r = document.createRange();
      return [...t.querySelectorAll('.ml')].map((l) => {
        r.selectNodeContents(l.querySelector('.mx') ?? l);
        const b = r.getBoundingClientRect();
        return (b.right - W.right) / parseFloat(getComputedStyle(l).fontSize);
      });
    });
    for (const e of lines) expect(Math.abs(e)).toBeLessThan(0.09);
  });

  test('services: pick a shape · arrows · inspect', async ({ page }) => {
    await page.goto('/en');
    await toSection(page, 'svc');
    await page.getByRole('radio', { name: /Identity/ }).click();
    await expect(page.locator('[data-frm]')).toHaveClass(/v2/);
    await expect(page.locator('[data-frmlab]')).toHaveText('Identity');
    await expect(page.locator('[data-frmsize]')).toHaveText('1080 × 1080');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /Motion/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: /Motion/ })).toBeFocused();
    await page.locator('[data-inspb]').click();
    await expect(page.locator('[data-code]')).toBeVisible();
    await expect(page.locator('[data-code]')).toContainText('width: 1920px');
  });

  test('services: five products · only the one on show plays · automation runs', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/tr');
    await toSection(page, 'svc');
    await expect(page.locator('[data-opt]')).toHaveCount(5);
    await expect(page.locator('.svc .h2')).toHaveText('Beş biçim. Tek stüdyo.');
    await page.locator('[data-opt="4"]').click();
    await expect(page.locator('[data-frm]')).toHaveClass(/v4/);
    await expect(page.locator('[data-frmlab]')).toHaveText('Otomasyon & entegrasyon');
    await expect(page.locator('[data-frmsize]')).toHaveText('1280 × 1200');
    // The mock products are English: upper-case labels keep their dotless i on a Turkish page.
    await expect(page.locator('.fc-auto')).toHaveAttribute('lang', 'en');
    const playing = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-fc]')].map((fc) => document.getAnimations().filter((a) => fc.contains((a.effect as KeyframeEffect | null)?.target as Node)).length),
      );
    await expect.poll(async () => (await playing()).map((n) => n > 0), { timeout: 4000 }).toEqual([false, false, false, false, true]);
    // A booking runs: the first node is done within a second or two.
    await expect.poll(() => page.locator('.fc-auto .n1 .ok').evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 4000 }).toBeGreaterThan(0.9);
    await page.locator('[data-opt="1"]').click();
    await expect.poll(async () => (await playing()).map((n) => n > 0), { timeout: 4000 }).toEqual([false, true, false, false, false]);
    expect(errors).toEqual([]);
  });

  test('services: Lodos works under the pointer · the wheel scrolls it once the pointer rests · a day and a time book a sail', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/en');
    await toSection(page, 'svc');
    await page.locator('[data-opt="0"]').click();
    const fc = page.locator('[data-fc="0"]');
    const box = (await page.locator('[data-frm]').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(fc).toHaveClass(/live/);
    await expect(page.locator('.ftry .tl')).toBeVisible();
    await expect(fc).toHaveClass(/can-scroll/);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => fc.locator('.wv').evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
    // A card's Book takes its boat to the booking widget.
    await fc.locator('article').nth(1).locator('.wbtn').click();
    await expect(fc.locator('.wmon small')).toHaveText('Laser Standard · two hour sail');
    await expect(fc.locator('.wres')).toHaveClass(/off/);
    await fc.locator('.wgrid i', { hasText: /^26$/ }).click();
    await fc.locator('.wslots i', { hasText: '15:00' }).click();
    await expect(fc.locator('.wsum .s1 b')).toHaveText('Thu 26 Nov · 15:00 to 17:00');
    await expect(fc.locator('.wtot')).toHaveText('₺900');
    await fc.locator('.wres').click();
    await expect(fc.locator('.wres')).toHaveClass(/booked/);
    expect(errors).toEqual([]);
  });

  test('services: Pocket sends money · keypad and keyboard · the receipt · the row and the balance', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/en');
    await toSection(page, 'svc');
    await page.locator('[data-opt="1"]').click();
    const ap = page.locator('[data-fc="1"] .ap');
    await ap.locator('.aacts .send').click();
    await expect(ap).toHaveClass(/s-send/);
    await ap.locator('.arec > span', { hasText: 'Mert' }).click();
    await expect(ap).toHaveClass(/s-amt/);
    await expect(ap.locator('.ato b')).toHaveText('Mert Aksoy');
    await expect(ap.locator('.asendb')).not.toHaveClass(/has/);
    for (const k of ['1', '2']) await ap.locator('.akeys i', { hasText: new RegExp(`^${k}$`) }).click();
    await page.keyboard.press('5');
    await page.keyboard.press('0');
    await expect(ap.locator('.aval .v0')).toHaveText('₺1 250');
    await expect(ap.locator('.asendb .l2')).toHaveText('Send ₺1 250');
    await ap.locator('.asendb').click();
    await expect(ap).toHaveClass(/s-ok/);
    await expect(ap.locator('.aokt')).toHaveText('₺1 250 sent');
    await ap.locator('.adone').click();
    // Home slides back in under the sheet as it goes down: it is not left waiting shifted left (-80 px) to jump later.
    const homeX = () => ap.locator('.ahome').evaluate((h) => new DOMMatrixReadOnly(getComputedStyle(h).transform).m41);
    await page.waitForTimeout(250);
    expect(await homeX()).toBeGreaterThan(-60);
    await expect.poll(homeX, { timeout: 2000 }).toBeGreaterThan(-1);
    await expect(ap).toHaveClass(/s-home/);
    await expect(ap.locator('.arow').first()).toContainText('Mert Aksoy');
    await expect(ap.locator('.arow').first()).toContainText('−₺1 250');
    await expect(ap.locator('.abal .bal1')).toHaveText('₺46 960.50');
    expect(errors).toEqual([]);
  });

  test('services: the website · identity · motion and automation frames end where the list on their left ends · in both languages', async ({ page }) => {
    for (const lang of ['tr', 'en']) {
      await page.goto(`/${lang}`);
      await toSection(page, 'svc');
      const gap = () =>
        page.evaluate(() => document.querySelector('[data-frm]')!.getBoundingClientRect().bottom - document.querySelector('.opts')!.getBoundingClientRect().bottom);
      // Measured once the fonts are in (the list's height depends on its letters).
      await page.evaluate(() => document.fonts.ready);
      const stageH = () => page.locator('[data-stage]').evaluate((e) => Math.round(e.getBoundingClientRect().height));
      let stage = 0;
      for (const i of [0, 2, 3, 4]) {
        await page.locator(`[data-opt="${i}"]`).click();
        await expect(page.locator('[data-frm]')).toHaveClass(new RegExp(`v${i}`));
        await expect.poll(async () => Math.abs(await gap()), { timeout: 4000, message: `frame ${i} · ${lang}` }).toBeLessThan(3);
        // The stage keeps one height whichever frame is on show: nothing below moves.
        if (!stage) stage = await stageH();
        expect(await stageH()).toBe(stage);
      }
      // Automation: fifteen steps in groups · a parallel row · a lane for later · the trace.
      await expect(page.locator('.fc-auto .an')).toHaveCount(15);
      await expect(page.locator('.fc-auto .tr')).toHaveCount(10);
      // Motion: a full editor · the bin · the effect controls · a timeline of layers and the sound.
      await expect(page.locator('.fc-mo .mbin')).toHaveCount(11);
      await expect(page.locator('.fc-mo .mrow')).toHaveCount(16);
      // Identity: Clay's board (the photo) with the selection going over it.
      await expect(page.locator('.fc-id.photo img')).toHaveCount(1);
    }
  });

  test('services: Pocket on Android stands beside the iPhone · plays in step · answers on its own', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/tr');
    await toSection(page, 'svc');
    const and = page.locator('[data-fca]');
    await expect(page.locator('.frm2')).toBeHidden();
    await page.locator('[data-opt="1"]').click();
    await expect(page.locator('.frm2')).toBeVisible();
    // The platforms keep their own spelling (iOS · Android) · no upper case.
    expect(await page.locator('.flab3 span').first().innerText()).toBe('Android');
    await expect(and).toHaveClass(/on/);
    await expect.poll(() => and.evaluate((fc) => fc.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
    // The visitor takes Android: the iPhone keeps its story.
    await and.locator('.aacts .send').click();
    await expect(and).toHaveClass(/live/);
    await expect(and.locator('.ap')).toHaveClass(/s-send/);
    await expect(page.locator('[data-fc="1"]')).not.toHaveClass(/live/);
    // Another tab: Android goes away and back to its story.
    await page.locator('[data-opt="2"]').click();
    await expect(page.locator('.frm2')).toBeHidden();
    await expect(and).not.toHaveClass(/live/);
    expect(errors).toEqual([]);
  });

  test('board: drag pans · Enter opens a frame · Escape closes and returns focus', async ({ page }) => {
    await page.goto('/tr');
    await toSection(page, 'work');
    const frame = page.locator('[data-bf="0"]');
    const before = await frame.evaluate((e) => e.style.transform);
    const box = (await page.locator('[data-board]').boundingBox())!;
    await page.mouse.move(box.x + 200, box.y + 300);
    await page.mouse.down();
    await page.mouse.move(box.x + 420, box.y + 360, { steps: 8 });
    await page.mouse.up();
    expect(await frame.evaluate((e) => e.style.transform)).not.toBe(before);
    await page.locator('[data-bf="1"]').focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('h3')).toHaveText('Seramik atölyesi');
    await expect(dialog.locator('[data-ovlink]')).toHaveAttribute('href', '/tr/isler/seramik-atolyesi');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-bf="1"]')).toBeFocused();
  });

  test('board: Tab brings every frame into view · the board itself never scrolls', async ({ page }) => {
    await page.goto('/en');
    await toSection(page, 'work');
    // Keyboard focus (no pointer has touched the page): the first frame then Tab through the rest.
    await page.locator('[data-bf="0"]').focus();
    for (let i = 0; i < 8; i++) {
      if (i) await page.keyboard.press('Tab');
      await expect(page.locator(`[data-bf="${i}"]`)).toBeFocused();
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const f = document.activeElement!.getBoundingClientRect();
              const b = document.querySelector('[data-board]')!.getBoundingClientRect();
              return f.left >= b.left && f.right <= b.right && f.top >= b.top && f.bottom <= b.bottom;
            }),
          { message: `frame ${i} inside the board`, timeout: 3000 },
        )
        .toBe(true);
      expect(await page.locator('[data-board]').evaluate((b) => b.scrollLeft + b.scrollTop)).toBe(0);
    }
  });

  test('board: a project with a cover shows the image from the pipeline · opening it keeps the image', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/en');
    await toSection(page, 'work');
    const img = page.locator('[data-bf="0"] picture img');
    await expect(img).toHaveAttribute('alt', '');
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth)).toBeGreaterThan(0);
    expect(await img.evaluate((e: HTMLImageElement) => e.currentSrc)).toMatch(/\/media\/[0-9a-f]{16}\/\d+\.avif$/);
    await page.locator('[data-bf="0"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-ovart] picture img')).toBeVisible();
    await expect(page.getByRole('dialog').locator('h3')).toHaveText('Sailing club');
    expect(errors).toEqual([]);
  });

  test('process: a step lifts the sheets above it · its note opens · a sheet is a shortcut · launch raises the numbers', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/en');
    await toSection(page, 'prc');
    const box = page.locator('[data-ly]');
    await expect(box).toHaveClass(/\bin\b/);
    await expect(page.locator('[data-lb="0"]')).toHaveAttribute('aria-expanded', 'true');
    await page.locator('[data-lb="2"]').click();
    await expect(box).toHaveClass(/\bs2\b/);
    await expect(page.locator('[data-lp="2"]')).toHaveClass(/\bon\b/);
    await expect(page.locator('[data-lp="1"]')).toHaveClass(/\bdone\b/);
    await expect(page.locator('[data-lp="3"]')).toHaveClass(/\bfut\b/);
    await expect(page.locator('[data-lb="2"]')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('[data-lb="0"]')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#ly-d2')).toBeVisible();
    await expect(page.locator('#ly-d2')).toContainText('Clickable early');
    await expect(page.locator('#ly-d0')).toBeHidden();
    // The sheets above the open one lift away: the next sheet sits far above the open one.
    await page.waitForTimeout(1200);
    const y = (i: number) => page.locator(`[data-lp="${i}"] .ly-f`).evaluate((e) => e.getBoundingClientRect().top);
    expect((await y(2)) - (await y(3))).toBeGreaterThan(150);
    expect((await y(1)) - (await y(2))).toBeLessThan(70);
    // A sheet opens its own step · launch closes the stack and the numbers rise.
    await page.locator('[data-lp="4"] .ly-f').click({ force: true });
    await expect(box).toHaveClass(/\bs4\b/);
    await expect(page.locator('#ly-d4')).toContainText('We ship it');
    await expect(page.locator('.ly-pin.p1 b')).toHaveText('Lighthouse 100');
    await expect.poll(() => page.locator('.ly-pin.p1 > span').evaluate((e) => Number(getComputedStyle(e).opacity))).toBe(1);
    expect(errors).toEqual([]);
  });

  test('process: the build sheet types its code · the preview reloads · the terminal runs the tests', async ({ page }) => {
    await page.goto('/en');
    await toSection(page, 'prc');
    await expect(page.locator('[data-ly]')).toHaveClass(/\bready\b/);
    const cover = (sel: string) => page.locator(sel).evaluate((e) => getComputedStyle(e, '::after').transform);
    const shown = (sel: string) => page.locator(sel).evaluate((e) => Number(getComputedStyle(e).opacity));
    await page.locator('[data-lb="3"]').click();
    // Right after the click the later lines wait under their covers and the preview is not there yet.
    expect(await cover('.f3 .cl.k9')).toBe('none');
    expect(await shown('.pv-live')).toBe(0);
    // The first lines are typed one letter at a time · then everything is there.
    await expect.poll(() => cover('.f3 .cl.k1'), { timeout: 3000 }).not.toBe('none');
    await expect.poll(() => shown('.ide-term .to.o3'), { timeout: 10_000 }).toBe(1);
    expect(await cover('.f3 .cl.k14')).not.toBe('none');
    expect(await shown('.pv-live')).toBe(1);
    await expect(page.locator('.ide-term .to.o3')).toHaveText('→ preview ready · fonra.studio');
  });

  test('process: every note hangs on its sheet: the leader line meets the sheet’s right corner · in both languages', async ({ page }) => {
    for (const [lang, w] of [['en', 1440], ['tr', 1150]] as const) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(`/${lang}`);
      await toSection(page, 'prc');
      // The sheets have risen (the arrival is over).
      await expect(page.locator('[data-ly]')).toHaveClass(/\bready\b/);
      for (const step of [0, 3]) {
        await page.locator(`[data-lb="${step}"]`).click();
        await page.waitForTimeout(1300);
        const off = await page.evaluate(() => {
          const lead = parseFloat(getComputedStyle(document.querySelector('[data-ly]')!).getPropertyValue('--lead'));
          return [...document.querySelectorAll<HTMLElement>('[data-lr]')].map((r, i) => {
            const f = document.querySelector(`[data-lp="${i}"] .ly-f`)!.getBoundingClientRect();
            // The diamond's right corner: its right edge · 121.7 / 316.4 of the way down.
            const vx = f.right;
            const vy = f.top + (f.height * 121.7) / 316.4;
            const line = r.getBoundingClientRect();
            return Math.max(Math.abs(line.left - lead - vx), Math.abs(line.top - vy));
          });
        });
        for (const o of off) expect(o, `${lang} ${w} step ${step}`).toBeLessThan(2);
      }
    }
  });

  test('process: every open note fits its room · in both languages at the edges of the side by side layout', async ({ page }) => {
    for (const lang of ['tr', 'en']) {
      for (const w of [1100, 1240, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(`/${lang}`);
        await page.evaluate(() => document.fonts.ready);
        const over = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('.ly-d')].map((d) => {
            const a = d.firstElementChild!.getBoundingClientRect();
            const b = d.lastElementChild!.getBoundingClientRect();
            return Math.round(b.bottom - a.top - d.clientHeight);
          }),
        );
        for (const o of over) expect(o, `${lang} ${w}`).toBeLessThanOrEqual(1);
      }
    }
  });
});

test.describe('homepage · phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone layout');

  test('hero: the headline keeps its own lines · the size label stays out of the way · the buttons fill the width', async ({ page }) => {
    for (const lang of ['tr', 'en']) {
      await page.goto(`/${lang}`);
      await page.evaluate(() => document.fonts.ready);
      // Three lines of about 34 to 38 px (never the old 50 px that broke them).
      const lines = await page.locator('.hl .ln').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().height)));
      expect(lines).toHaveLength(3);
      const px = await page.locator('.hl').evaluate((h) => parseFloat(getComputedStyle(h).fontSize));
      expect(px, lang).toBeLessThan(42);
      expect(Math.max(...lines), lang).toBeLessThan(px * 1.2);
      await expect(page.locator('.wbox .sz')).toBeHidden();
      const [a, b] = await page.locator('.ctas .btn').evaluateAll((bs) => bs.map((e) => e.getBoundingClientRect()).map((r) => ({ l: Math.round(r.left), r: Math.round(r.right) })));
      const wrap = await page.locator('.ctas').evaluate((e) => Math.round(e.getBoundingClientRect().right));
      // Side by side or one under the other: either way the row ends at the column's edge.
      expect(Math.max(a!.r, b!.r), lang).toBeGreaterThanOrEqual(wrap - 1);
    }
  });

  test('manifesto: every piece has its own line · the last one grows by itself · nothing sticks out', async ({ page }) => {
    const errors = watchErrors(page);
    for (const lang of ['tr', 'en'] as const) {
      await page.goto(`/${lang}`);
      const big = page.locator('[data-big]');
      await big.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight / 2, behavior: 'instant' }));
      await expect.poll(() => big.evaluate((e) => Number(getComputedStyle(e).getPropertyValue('--g'))), { timeout: 8000 }).toBe(1);
      const lines = await page.locator('[data-mtx] .mp').evaluateAll((ps) => ps.map((p) => ({ size: parseFloat(getComputedStyle(p).fontSize), right: p.getBoundingClientRect().right })));
      expect(lines.length).toBeGreaterThan(7);
      expect(lines.map((l) => l.size)).toEqual(lines.map((l) => l.size).sort((a, b) => a - b));
      expect(lines[0]!.size).toBeGreaterThan(22);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    }
    expect(errors).toEqual([]);
  });

  test('manifesto: reduced motion keeps the finished text', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/en');
    await expect(page.locator('[data-big]')).not.toHaveClass(/wait|live/);
    expect(await page.locator('.m4 .mp').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  });

  test('services: chips right over the frame · the frames change by themselves while they show · a tap makes them yours', async ({ page }) => {
    await page.goto('/en');
    const chips = await page.locator('.opts').boundingBox();
    const frame = await page.locator('[data-frm]').boundingBox();
    expect(chips!.y + chips!.height).toBeLessThan(frame!.y);
    // The picked row's words under the frame.
    await expect(page.locator('[data-sd="0"]')).toBeVisible();
    await expect(page.locator('[data-opt="0"] .od')).toBeHidden();
    await page.locator('[data-stage]').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120));
    await expect(page.locator('.opt.act')).toHaveAttribute('data-opt', '1', { timeout: 9000 });
    await expect(page.locator('[data-sd="1"]')).toBeVisible();
    await expect(page.locator('[data-sd="0"]')).toBeHidden();
    await page.locator('[data-opt="3"]').tap();
    await expect(page.locator('[data-frm]')).toHaveClass(/\bv3\b/);
    await page.waitForTimeout(7500);
    await expect(page.locator('.opt.act')).toHaveAttribute('data-opt', '3');
  });

  test('process: the steps open by themselves while the stack shows', async ({ page }) => {
    await page.goto('/en');
    await page.locator('.ly-v').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 40));
    await expect(page.locator('[data-ly]')).toHaveClass(/\bs1\b/, { timeout: 10_000 });
    await expect(page.locator('#ly-d1')).toBeVisible();
  });

  test('board: a phone shows exactly the window the frames wrap in (no empty band · no frame popping in)', async ({ page }) => {
    await page.goto('/en');
    const [h, k] = await page.locator('[data-board]').evaluate((b) => [b.clientHeight, parseFloat(getComputedStyle(b).getPropertyValue('--bk'))]);
    expect(Math.abs(h! - 620 * k!)).toBeLessThan(1);
  });

  test('process: the stack on top · the steps as a list · a tap opens one', async ({ page }) => {
    await page.goto('/en');
    await toSection(page, 'prc');
    await page.locator('[data-lb="3"]').tap();
    await expect(page.locator('[data-ly]')).toHaveClass(/\bs3\b/);
    await expect(page.locator('#ly-d3')).toBeVisible();
    await expect(page.locator('#ly-d0')).toBeHidden();
    // The list flows under the stack (no leader lines).
    const stack = await page.locator('.ly-v').boundingBox();
    const first = await page.locator('[data-lr="0"]').boundingBox();
    expect(first!.y).toBeGreaterThanOrEqual(stack!.y + stack!.height - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });

  test('services: on a phone a tap opens the mock full screen · Lodos is its own mobile site · Pocket works · Close puts it back', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/en');
    await toSection(page, 'svc');
    await expect(page.locator('[data-stage]')).toHaveClass(/nw/);
    await expect(page.locator('[data-fxp]')).toBeVisible();
    const dlg = page.locator('[data-fv]');
    await page.locator('[data-frm]').tap({ position: { x: 40, y: 40 } });
    await expect(dlg).toBeVisible();
    const web = dlg.locator('[data-fc="0"]');
    await expect(web).toHaveClass(/live/);
    // Its own mobile layout: one card per row · the page scrolls under a finger.
    const cards = await web.locator('.wcards article').evaluateAll((a) => a.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(cards).size).toBe(1);
    expect(await web.locator('.wv').evaluate((e) => getComputedStyle(e).overflowY)).toBe('auto');
    await web.locator('.wn-b .wnb').tap();
    await expect.poll(() => web.locator('.wv').evaluate((e) => e.scrollTop)).toBeGreaterThan(1000);
    await web.locator('.wgrid i', { hasText: /^24$/ }).tap();
    await web.locator('.wslots i', { hasText: '08:30' }).tap();
    await web.locator('.wres').tap();
    await expect(web.locator('.wres')).toHaveClass(/booked/);
    await dlg.locator('[data-fvx]').tap();
    await expect(dlg).toBeHidden();
    await expect(page.locator('.clip [data-fc="0"]')).toHaveCount(1);
    // Pocket from the button under the frame.
    await page.locator('[data-opt="1"]').tap();
    await page.locator('[data-fxp]').tap();
    const ap = dlg.locator('[data-fc="1"] .ap');
    await ap.locator('.aacts .send').tap();
    await expect(ap).toHaveClass(/s-send/);
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    // The Android artboard opens too · at its own size.
    await page.locator('.clip2').tap({ position: { x: 30, y: 60 } });
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('[data-fca] .fc-app.and')).toBeVisible();
    await expect(dlg.locator('[data-fvt]')).toContainText('Android');
    await dlg.locator('[data-fvx]').tap();
    await expect(dlg).toBeHidden();
    await expect(page.locator('.clip2 [data-fca]')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.classList.contains('fv-open'))).toBe(false);
    expect(errors).toEqual([]);
  });

});

test.describe('homepage · the first paint (phase 17g · Lighthouse)', () => {
  test('the page writes in the font cuts · the drawings below are linked after the first paint and laid out a screen before their section', async ({ page }) => {
    const fonts: string[] = [];
    page.on('request', (r) => r.resourceType() === 'font' && fonts.push(r.url()));
    await page.goto('/tr');
    await page.evaluate(() => document.fonts.ready);
    // The late sheet (page.lateStyles) is in the head now · its template is gone.
    await expect(page.locator('head link[rel="stylesheet"][href*="/home-art-"]')).toHaveCount(1);
    await expect(page.locator('template[data-late]')).toHaveCount(0);
    // Turkish needs nothing from fontsource's own files.
    expect(fonts.length).toBeGreaterThan(0);
    expect(fonts.filter((u) => !/\/(anybody|geist|martian)-(core|tr)-/.test(u))).toEqual([]);
    // Far down the drawings wait · a screen before the section they are there.
    const prc = page.locator('[data-sec="prc"]');
    await expect(prc).toHaveAttribute('data-far', '');
    expect(await page.locator('.ly-v').evaluate((e) => getComputedStyle(e).visibility)).toBe('hidden');
    await prc.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - innerHeight * 1.5));
    await expect(prc).not.toHaveAttribute('data-far');
    expect(await page.locator('.ly-v').evaluate((e) => getComputedStyle(e).visibility)).toBe('visible');
  });

  test('a frame that is not on show is not laid out · the one picked shows', async ({ page }) => {
    // No team and no autoplay: only the click changes the frame.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/en');
    await page.locator('[data-stage]').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 100));
    const vis = () => page.locator('[data-fc]').evaluateAll((fs) => fs.map((f) => getComputedStyle(f).visibility));
    await expect.poll(vis).toEqual(['visible', 'hidden', 'hidden', 'hidden', 'hidden']);
    await page.locator('[data-opt="2"]').click();
    await expect.poll(vis).toEqual(['hidden', 'hidden', 'visible', 'hidden', 'hidden']);
  });
});

test.describe('homepage · contact sentence', () => {
  test('a blank shrinks to its words from the first letter (smoothly) · and grows at once while typing', async ({ page }) => {
    await page.goto('/tr');
    await toSection(page, 'ctc');
    const mail = page.locator('[data-in="mail"]');
    const width = async () => (await mail.boundingBox())!.width;
    const empty = await width();
    await mail.click();
    await page.keyboard.type('b');
    // Not at once: shrinking glides (a width transition · no .grow) · then it lands on the letter.
    expect(await mail.evaluate((e) => !e.classList.contains('grow') && /width/.test(getComputedStyle(e).transitionProperty) && parseFloat(getComputedStyle(e).transitionDuration.split(',')[1] ?? '0') > 0.2)).toBe(true);
    await expect.poll(width).toBeLessThan(empty * 0.3);
    await page.keyboard.type('@lc.co');
    expect(await mail.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    // Empty again: back to the placeholder's room.
    await mail.fill('');
    await expect.poll(width).toBeGreaterThan(empty * 0.95);
  });

  test('the sentence is the form: blanks grow · needs an email · sends and thanks you by name', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/en');
    await toSection(page, 'ctc');
    const blank = (k: string) => page.locator(`[data-in="${k}"]`);
    const wrap = (k: string) => page.locator(`[data-bw="${k}"]`);
    // The selection invites to the first blank · the topic suggests one of our ideas.
    await expect(wrap('name')).toHaveClass(/\bon\b/);
    await expect(blank('what')).toHaveAttribute('placeholder', /^(a new website|a mobile app|our brand identity|a launch film)$/);
    const w0 = (await blank('name').boundingBox())!.width;
    await blank('name').fill('Batuhan Kaya');
    await expect.poll(async () => (await blank('name').boundingBox())!.width).toBeGreaterThan(w0 * 1.15);
    await blank('what').fill('our new website');
    await expect(wrap('what')).toHaveClass(/\bon\b/);
    await expect(wrap('name')).not.toHaveClass(/\bon\b/);
    // No address: the sentence says so where the address goes.
    await page.locator('[data-go]').click();
    await expect(wrap('mail')).toHaveClass(/\bbad\b/);
    await expect(wrap('mail').locator('[data-btag]')).toHaveText('This address looks incomplete');
    await expect(blank('mail')).toBeFocused();
    const tag = (await wrap('mail').locator('[data-btag]').boundingBox())!;
    expect(tag.x + tag.width, 'the label stays on the page').toBeLessThanOrEqual(page.viewportSize()!.width);
    const mail = `e2e-${Date.now()}@example.com`;
    await blank('mail').fill(mail);
    await expect(wrap('mail')).not.toHaveClass(/\bbad\b/);
    await page.locator('[data-go]').click();
    await expect(page.locator('[data-sdone]')).toBeVisible();
    await expect(page.locator('[data-sf]')).toBeHidden();
    await expect(page.locator('[data-dthanks]')).toHaveText('Thank you Batuhan Kaya.');
    await expect(page.locator('[data-dwill]')).toHaveText(`We’ll write to ${mail} within a day.`);
    // Against a real Postgres (CI) the row is checked too · the in-memory database lives inside the server.
    if (process.env.E2E_DATABASE_URL) {
      const client = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL });
      await client.connect();
      const { rows } = await client.query('select name, message, types, time, budget from briefs where email = $1', [mail]);
      await client.end();
      expect(rows).toEqual([{ name: 'Batuhan Kaya', message: 'our new website', types: [], time: null, budget: null }]);
    }
    await page.locator('[data-again]').click();
    await expect(page.locator('[data-sf]')).toBeVisible();
    await expect(blank('name')).toHaveValue('');
    await expect(blank('name')).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('Turkish reads Turkish · the page never scrolls sideways', async ({ page }) => {
    await page.goto('/tr');
    await toSection(page, 'ctc');
    await page.locator('[data-in="name"]').fill('Ayşe');
    await page.locator('[data-in="mail"]').fill('ayse@');
    await page.locator('[data-go]').click();
    await expect(page.locator('[data-bw="mail"] [data-btag]')).toHaveText('Bu adres eksik gibi');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // The label stays on the page (it hangs from the blank's right edge when it would run off).
    const tag = (await page.locator('[data-bw="mail"] [data-btag]').boundingBox())!;
    expect(tag.x).toBeGreaterThanOrEqual(0);
    expect(tag.x + tag.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    const mail = `tr-${Date.now()}@example.com`;
    await page.locator('[data-in="mail"]').fill(mail);
    await page.locator('[data-go]').click();
    await expect(page.locator('[data-dthanks]')).toHaveText('Teşekkürler Ayşe.');
    await expect(page.locator('[data-dwill]')).toHaveText(`Bir gün içinde ${mail} adresine yazıyoruz.`);
  });

  test('topics take turns in the empty blank without moving the line', async ({ page }) => {
    await page.goto('/tr');
    await toSection(page, 'ctc');
    const what = page.locator('[data-in="what"]');
    const first = await what.getAttribute('placeholder');
    const w = (await what.boundingBox())!.width;
    await expect.poll(() => what.getAttribute('placeholder'), { timeout: 4000 }).not.toBe(first);
    expect(Math.abs((await what.boundingBox())!.width - w)).toBeLessThan(1);
  });

  test('reduced motion: the topic stays put', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/en');
    await toSection(page, 'ctc');
    const what = page.locator('[data-in="what"]');
    await expect(what).toHaveAttribute('placeholder', 'a new website');
    await page.waitForTimeout(3000);
    await expect(what).toHaveAttribute('placeholder', 'a new website');
  });
});

test.describe('homepage · without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the sentence still posts and thanks you', async ({ page }) => {
    await page.goto('/tr');
    await page.locator('[data-in="name"]').fill('Deniz');
    await page.locator('[data-in="what"]').fill('yeni bir web sitesi');
    await page.locator('[data-in="mail"]').fill(`nojs-${Date.now()}@example.com`);
    await page.locator('[data-go]').click();
    await expect(page).toHaveURL(/\/tr\?brief=sent#contact$/);
    await expect(page.locator('[data-sdone]')).toBeVisible();
    await expect(page.locator('[data-dwill]')).toHaveText('İletin bize ulaştı. Bir gün içinde yazıyoruz.');
    await expect(page.locator('[data-sf]')).toBeHidden();
  });

  test('the manifesto is one finished text', async ({ page }) => {
    await page.goto('/en');
    await expect(page.locator('[data-mtx]')).toContainText('We are a small studio. Design and code share one table.');
    // The last line stands as wide as the page.
    expect(await page.locator('[data-big]').evaluate((e) => e.querySelector('.mx')!.getBoundingClientRect().width / e.getBoundingClientRect().width)).toBeGreaterThan(0.98);
  });
});
