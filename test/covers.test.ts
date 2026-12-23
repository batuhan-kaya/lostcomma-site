import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server/app';
import { loadConfig } from '../src/server/config';
import { boardProjects } from '../src/server/data/content';
import { SAMPLE_PROJECTS } from '../src/server/db/sample';
import { projects } from '../src/server/db/schema';
import { mediaDirs } from '../src/server/media/ingest';
import { coverSizes } from '../src/server/pages/home/board';
import { addSampleCovers, coversDir, SAMPLE_COVERS } from '../src/server/media/sample-covers';

const dataDir = mkdtempSync(join(tmpdir(), 'lc-covers-'));
const app = await buildApp({ config: loadConfig({ NODE_ENV: 'test', SITE_URL: 'https://lostcomma.co', DATA_DIR: dataDir }) });
afterAll(async () => {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('sample covers', () => {
  it('one for every project on the homepage board · with alt text in both languages and no commas', () => {
    const onBoard = SAMPLE_PROJECTS.filter((p) => p.boardSlot !== undefined).map((p) => p.no);
    expect(SAMPLE_COVERS.map((c) => c.no).sort()).toEqual(onBoard.sort());
    for (const { alt, file } of SAMPLE_COVERS) for (const text of [alt.tr, alt.en]) {
      expect(text.length, file).toBeGreaterThan(20);
      expect(text, file).not.toContain(',');
    }
  });

  it('every file is there and sharp enough for a retina board frame', async () => {
    for (const { file } of SAMPLE_COVERS) {
      const m = await sharp(join(coversDir()!, file)).metadata();
      expect(m.width, file).toBeGreaterThanOrEqual(1600);
      expect(m.height, file).toBeGreaterThanOrEqual(900);
    }
  });

  it('the browser is told how wide a cover is drawn after the crop · not how wide its frame is', () => {
    // 16:9 in the 340 × 440 frame is drawn 782 px wide · a square cover never needs more than the opened frame.
    expect(coverSizes({ width: 1600, height: 900 })).toBe('(max-width: 760px) 109vw, 782px');
    expect(coverSizes({ width: 1000, height: 1000 })).toBe('(max-width: 760px) 92vw, 600px');
    expect(coverSizes({ width: 800, height: 1200 })).toBe('(max-width: 760px) 92vw, 600px');
  });

  it('unit tests start with the drawings · the photos replace them · a cover that is there stays', async () => {
    // Small copies: the real ones take a minute to encode in every width.
    const dir = join(dataDir, 'small');
    mkdirSync(dir);
    for (const { file } of SAMPLE_COVERS) await sharp(join(coversDir()!, file)).resize(200).toFile(join(dir, file));
    expect((await boardProjects(app.db, 'tr')).every((p) => !p.cover)).toBe(true);
    const dirs = mediaDirs(dataDir);
    expect(await addSampleCovers(app.db, dirs, { dir, signal: AbortSignal.abort() })).toEqual([]);
    expect(await addSampleCovers(app.db, dirs, { dir })).toHaveLength(7);
    expect((await boardProjects(app.db, 'tr')).every((p) => p.cover)).toBe(true);
    const doc = (await app.inject('/tr')).body;
    expect(doc).not.toMatch(/class="ar ar-(sail|clay|fest|fin|roast|arch|book)"/);
    expect(doc).toContain('class="ar ar-lab"');
    const before = await app.db.query.projects.findFirst({ where: eq(projects.no, 14) });
    expect(await addSampleCovers(app.db, dirs, { dir })).toEqual([]);
    expect((await app.db.query.projects.findFirst({ where: eq(projects.no, 14) }))?.coverId).toBe(before?.coverId);
  });
});
