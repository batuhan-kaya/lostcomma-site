/**
 * Covers for the seven sample projects on the homepage board (phase 17i). The photos are concept
 * work made for invented clients (the opened frame says "örnek proje") and leave with the sample
 * content: a real project gets its own cover in the panel.
 *
 * They go through the same pipeline as any upload, so the board · Work and the case pages show them.
 * Added once after an empty database was filled with the sample (in the background · app.ts) · any
 * time later with `npm run media -- samples`. A project that already has a cover keeps it.
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db';
import { projects, type Localized } from '../db/schema';
import { ingestImage, type MediaDirs } from './ingest';

export interface SampleCover {
  /** Project number. */
  no: number;
  file: string;
  alt: Required<Localized>;
}

const c = (no: number, file: string, tr: string, en: string): SampleCover => ({ no, file, alt: { tr, en } });

export const SAMPLE_COVERS: SampleCover[] = [
  c(14, '014-lodos.webp', 'Akşam ışığında üzerinde LODOS yazan dev bir balon yelkenle gelen tekne', 'A keelboat under a huge spinnaker that says LODOS in the evening light'),
  c(11, '011-clay.webp', 'Kiremit rengi fonda benekli seramik vazo · kupa · kâse ve clay yazılı kutu', 'A speckled vase · a mug · a bowl and a box that says clay on an oxide red ground'),
  c(9, '009-ses.webp', 'Gece konserinde sahneyi kaplayan yeşil daire ve dev SES yazısı', 'A lime disc and the giant word SES over the stage at a night concert'),
  c(8, '008-pocket.webp', 'Yeşil zeminde Pocket uygulamasını gösteren telefon ve banka kartı', 'A phone showing the Pocket app and a bank card on a lime ground'),
  c(6, '006-no7.webp', 'Sarı fonda No. 7 etiketli mat siyah kahve paketi ve çekirdekler', 'A matte black coffee bag labelled No. 7 with beans on a yellow ground'),
  c(4, '004-light.webp', 'Keskin gölgeler içinde beyaz bir mimari maket ve tek mavi kapısı', 'A white architectural model in crisp shadows with a single blue door'),
  c(2, '002-read-slowly.webp', 'Pembe fonda kitaplar · üstlerinde bir salyangoz ve Read slowly yazan bir kapak', 'Books on a pink ground with a snail on top and a cover that says Read slowly'),
];

/** `dist/covers` next to the bundled server · `src/covers` when run from the sources. */
export function coversDir(): string | null {
  return [resolve(import.meta.dirname, '../covers'), join(process.cwd(), 'src/covers')].find((d) => existsSync(d)) ?? null;
}

/** Returns the numbers of the projects that got a cover. */
export async function addSampleCovers(db: Db, dirs: MediaDirs, { dir = coversDir(), signal }: { dir?: string | null; signal?: AbortSignal } = {}): Promise<number[]> {
  if (!dir) return [];
  const done: number[] = [];
  for (const cover of SAMPLE_COVERS) {
    if (signal?.aborted) break;
    const file = join(dir, cover.file);
    if (!existsSync(file)) continue;
    const [target] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.no, cover.no), isNull(projects.coverId))).limit(1);
    if (!target) continue;
    const image = await ingestImage(db, dirs, await readFile(file), { alt: cover.alt, source: cover.file });
    await db.update(projects).set({ coverId: image.id }).where(eq(projects.id, target.id));
    done.push(cover.no);
  }
  return done;
}
