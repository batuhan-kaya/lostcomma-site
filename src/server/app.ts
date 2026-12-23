import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { constants as zlib } from 'node:zlib';
import compress from '@fastify/compress';
import formbody from '@fastify/formbody';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { sql } from 'drizzle-orm';
import { registerBooking } from './api/booking';
import { registerBrief } from './api/brief';
import { registerStats } from './api/stats';
import { RateLimit } from './api/rate';
import { Assets } from './assets';
import type { Config } from './config';
import { SERVICE_KEYS, SERVICE_SLUGS } from './content/services';
import { caseSlugs, noteSlugs, notesIn } from './data/content';
import { findRedirect } from './data/redirects';
import { pruneRecords } from './data/retention';
import { SettingsStore } from './data/settings';
import { TextStore } from './data/texts';
import { openDatabase, safeUrl, type Database, type Db } from './db';
import { seedIfEmpty } from './db/seed';
import { isLang, LANGS, negotiate, translator, type Lang } from './i18n';
import { documentHtml } from './layout/document';
import { addDemoCover, addDemoLoop } from './media/demo';
import { addSampleCovers } from './media/sample-covers';
import { mediaDirs } from './media/ingest';
import { createMailer, Postman, type Mailer } from './mail';
import { getUser, setPassword } from './panel/auth';
import { arrivesFromOutside } from './layout/intro';
import { registerPanel } from './panel';
import { rssXml } from './notes/rss';
import { OgImages } from './og';
import { ogSpec } from './og/spec';
import type { AnyPage, Ctx } from './page';
import { homePage, notFound, PARAM_PAGES, STATIC_PAGES } from './pages';
import { href, ROUTES, type RouteId } from './routes';
import { readCookie } from './cookies';
import { securityHeaders } from './security';
import { robotsTxt, sitemapXml } from './seo';
import { Stats } from './stats';
import { openGeo } from './stats/geo';

export interface AppOptions {
  config: Config;
  /** Injected clock for tests. */
  now?: () => Date;
  /** An open database (tests share one). Defaults to opening config.DATABASE_URL · closed with the app. */
  database?: Database;
  /** Where mail goes (tests pass a MemoryMailer). Defaults to MAIL_URL · null sends nothing. */
  mailer?: Mailer | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
    postman: Postman;
    settings: SettingsStore;
    stats: Stats;
  }
}

/**
 * Brings the database up to date and fills an empty one (SEED). Runs on every boot:
 * migrations that already ran are skipped · seeding never touches existing content.
 */
export async function prepareDatabase(database: Database, config: Config): Promise<{ fresh: boolean }> {
  await database.migrate();
  if (config.PANEL_PASSWORD && !(await getUser(database.db))) await setPassword(database.db, config.PANEL_PASSWORD);
  if (config.SEED === 'none') return { fresh: false };
  const fresh = await seedIfEmpty(database.db);
  if (config.SEED === 'demo') {
    await addDemoCover(database.db, mediaDirs(config.DATA_DIR));
    await addDemoLoop(database.db, mediaDirs(config.DATA_DIR));
  }
  return { fresh };
}

export const LANG_COOKIE = 'lang';

export { readCookie } from './cookies';

export async function buildApp({ config, now = () => new Date(), database, mailer }: AppOptions) {
  const app = Fastify({
    logger: config.NODE_ENV === 'test' ? false : { level: config.NODE_ENV === 'production' ? 'info' : 'debug' },
    trustProxy: true,
  });
  const publicDir = resolve(config.PUBLIC_DIR);
  const assets = new Assets(publicDir, config.NODE_ENV === 'development');

  const owned = !database;
  const dbh = database ?? (await openDatabase(config.DATABASE_URL));
  if (owned) {
    app.log.info({ db: safeUrl(config.DATABASE_URL) }, 'database');
    app.addHook('onClose', () => dbh.close());
    const { fresh } = await prepareDatabase(dbh, config);
    // The sample projects' cover photos. Seven photos in every width take a small machine about a
    // minute, so the site opens first with the drawings and the photos replace them one by one.
    if (fresh && config.SEED === 'sample' && config.SAMPLE_COVERS === 'on' && config.NODE_ENV !== 'test') {
      const stop = new AbortController();
      let work: Promise<unknown> = Promise.resolve();
      app.addHook('onListen', async () => {
        work = addSampleCovers(dbh.db, mediaDirs(config.DATA_DIR), { signal: stop.signal })
          .then((done) => app.log.info({ projects: done }, 'sample covers'))
          .catch((err: unknown) => app.log.error({ err }, 'sample covers'));
      });
      app.addHook('preClose', async () => {
        stop.abort();
        await work;
      });
    }
  }
  const db = dbh.db;
  app.decorate('db', db);
  const settings = new SettingsStore(db);
  await settings.load();
  app.decorate('settings', settings);
  // Copy rewritten in the panel (Metinler): lines through t() and the homepage's content.
  const texts = new TextStore(db);
  await texts.load();

  // Pages · feeds · the sitemap leave compressed (brotli at a quick level · gzip else). The assets
  // were compressed by the build (preCompressed below) · images and fonts are compressed already.
  await app.register(compress, {
    global: true,
    threshold: 1024,
    encodings: ['br', 'gzip'],
    brotliOptions: { params: { [zlib.BROTLI_PARAM_QUALITY]: 5 } },
  });

  // One canonical form per URL: no trailing slash (except the root).
  app.addHook('onRequest', async (req, reply) => {
    const [path = '/', query] = req.url.split('?');
    if (path.length > 1 && path.endsWith('/')) {
      const clean = path.replace(/\/+$/, '') || '/';
      return reply.redirect(clean + (query ? '?' + query : ''), 301);
    }
  });

  app.addHook('onSend', async (_req, reply, payload) => {
    securityHeaders(reply, config.SITE_URL.startsWith('https://'));
    return payload;
  });

  // Mail: briefs and bookings go into the outbox · the postman sends them when MAIL_URL is set.
  const postman = new Postman(db, mailer !== undefined ? mailer : createMailer(config.MAIL_URL, (m) => app.log.info(m)), config.MAIL_FROM, now);
  app.decorate('postman', postman);
  if (config.NODE_ENV !== 'test') postman.start();
  app.addHook('onClose', async () => {
    postman.stop();
    await postman.drain();
  });

  // Statistics (docs/ISTATISTIK.md): no cookies · a daily salted hash · old visits pruned twice a day.
  const stats = new Stats({
    db,
    host: new URL(config.SITE_URL).host,
    now,
    geo: await openGeo(config.GEOIP_DB, (m) => app.log.warn(m)),
    days: config.STATS_DAYS,
  });
  app.decorate('stats', stats);
  if (config.NODE_ENV !== 'test') {
    // Old visits · and the briefs · calls and logs the privacy page promises to delete.
    const prune = () =>
      void stats
        .prune()
        .then(() => pruneRecords(db, now(), config.RECORD_DAYS))
        .catch((err) => app.log.error(err, 'prune'));
    prune();
    const timer = setInterval(prune, 12 * 3600_000);
    timer.unref();
    app.addHook('onClose', async () => clearInterval(timer));
  }

  await app.register(formbody, { bodyLimit: 16_384 });
  registerStats(app, { stats, siteUrl: config.SITE_URL, extraOrigins: config.EXTRA_ORIGINS });
  registerBrief(app, {
    stats,
    db,
    siteUrl: config.SITE_URL,
    extraOrigins: config.EXTRA_ORIGINS,
    now,
    limit: new RateLimit(config.BRIEF_LIMIT, 10 * 60_000),
    postman,
    studio: config.MAIL_TO,
  });
  registerBooking(app, {
    stats,
    db,
    siteUrl: config.SITE_URL,
    extraOrigins: config.EXTRA_ORIGINS,
    now,
    limit: new RateLimit(config.BOOK_LIMIT, 60 * 60_000),
    postman,
    studio: config.MAIL_TO,
    meet: config.MEET_URL,
  });

  await app.register(fastifyStatic, {
    root: resolve(publicDir, 'assets'),
    prefix: '/assets/',
    index: false,
    immutable: true,
    maxAge: '365d',
    // The build writes brotli and gzip copies of the text assets (scripts/build.ts · precompress).
    preCompressed: true,
  });

  // Image variants and loops from the pipeline. Content-hashed names · cached for a year · range requests
  // for video · originals are never served.
  const media = mediaDirs(config.DATA_DIR);
  mkdirSync(media.public, { recursive: true });
  await app.register(fastifyStatic, {
    root: resolve(media.public),
    prefix: '/media/',
    decorateReply: false,
    index: false,
    list: false,
    dotfiles: 'deny',
    immutable: true,
    maxAge: '365d',
    allowedPath: (path) => /^\/[0-9a-f]{16}\/(\d{2,4}\.(avif|webp)|loop\.(mp4|webm))$/.test(path),
  });

  // The favicon and the icons drawn from the mark (npm run icons · public/).
  for (const [file, type] of [
    ['favicon.svg', 'image/svg+xml'],
    ['favicon.ico', 'image/vnd.microsoft.icon'],
    ['apple-touch-icon.png', 'image/png'],
    ['icon-192.png', 'image/png'],
    ['icon-512.png', 'image/png'],
    ['icon-maskable.png', 'image/png'],
    ['icon-144.png', 'image/png'],
    ['site.webmanifest', 'application/manifest+json'],
  ] as const) {
    app.get(`/${file}`, (_req, reply) => {
      // A day: they change only with the mark (the hashed assets are the ones kept for a year).
      reply.type(type);
      return reply.sendFile(file, publicDir, { maxAge: 86_400_000, immutable: false });
    });
  }

  function ctxFor(lang: Lang, path: string, alt: Ctx['alt'], query: unknown = {}): Ctx {
    const q = Object.fromEntries(Object.entries((query ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
    return {
      query: q,
      lang,
      t: translator(lang, undefined, texts.over(lang)),
      tAlt: translator(lang === 'tr' ? 'en' : 'tr', undefined, texts.over(lang === 'tr' ? 'en' : 'tr')),
      site: config.SITE_URL,
      path,
      alt,
      assets,
      now: now(),
      db,
      settings,
      texts,
    };
  }

  /** Renders a page. `loaded` skips load() when the route already fetched the data. */
  async function send(reply: FastifyReply, page: AnyPage, ctx: Ctx, status = 200, loaded?: { data: unknown }) {
    const data = loaded ? loaded.data : page.load ? await page.load(ctx, {}) : undefined;
    // The preloader greets visitors who arrive from outside (layout/intro.ts) · the answer depends on it.
    ctx.intro = status === 200 && config.PRELOADER === 'on' && arrivesFromOutside(reply.request);
    return reply
      .status(status)
      .type('text/html; charset=utf-8')
      .header('cache-control', 'no-cache')
      .header('vary', 'Sec-Fetch-Site')
      .send(documentHtml(page, ctx, data).value);
  }

  for (const [id, page] of Object.entries(STATIC_PAGES) as [RouteId, AnyPage][]) {
    const alt = { tr: href('tr', id), en: href('en', id) };
    for (const lang of LANGS) {
      app.get(alt[lang], (req, reply) => {
        // The homepage shows the brief result after a post without JS.
        const state = id === 'home' ? (req.query as Record<string, string>).brief : undefined;
        const p = state === 'sent' || state === 'error' ? homePage({ sent: state === 'sent', error: state === 'error' }) : page;
        return send(reply, p, ctxFor(lang, alt[lang], alt, req.query));
      });
    }
  }

  // Pages on a route with params (a case study · a note): load() finds the content or it is a 404.
  for (const [id, page] of Object.entries(PARAM_PAGES) as [RouteId, AnyPage][]) {
    for (const lang of LANGS) {
      app.get(ROUTES[id][lang], async (req, reply) => {
        const ctx = ctxFor(lang, req.url.split('?')[0] ?? '/', { tr: null, en: null });
        const data = await page.load?.(ctx, req.params as Record<string, string>);
        if (data == null) return notFoundPage(req, reply);
        ctx.alt = page.paths?.(data) ?? ctx.alt;
        ctx.path = ctx.alt[lang] ?? ctx.path;
        return send(reply, page, ctx, 200, { data });
      });
    }
  }

  app.get('/', (req: FastifyRequest, reply) => {
    const lang = negotiate(readCookie(req.headers.cookie, LANG_COOKIE), req.headers['accept-language']);
    reply.header('vary', 'Accept-Language, Cookie').header('cache-control', 'no-store');
    return reply.redirect(href(lang, 'home'), 302);
  });

  // Docker's healthcheck: the process answers and the database does too.
  app.get('/healthz', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
    try {
      await db.execute(sql`select 1`);
      return { ok: true };
    } catch (err) {
      app.log.error(err, 'healthz: database unreachable');
      return reply.status(503).send({ ok: false });
    }
  });

  // One feed per language with the notes written in it.
  for (const lang of LANGS) {
    app.get(href(lang, 'rss'), async (_req, reply) => {
      const at = now();
      const list = await notesIn(db, lang, at);
      return reply
        .type('application/rss+xml; charset=utf-8')
        .header('cache-control', 'public, max-age=600')
        .send(rssXml(config.SITE_URL, lang, translator(lang, undefined, texts.over(lang)), list, at));
    });
  }

  // The share card: one per language for every page (src/server/og). Drawn once per wording · a .png
  // address (the old card's) gets the same JPEG.
  const og = new OgImages(join(config.DATA_DIR, 'og'), {
    built: (key) => {
      const url = assets.font(key);
      return url ? join(publicDir, url) : null;
    },
  });
  app.get('/og/:file', async (req, reply) => {
    const lang = /^(tr|en)\.(?:jpg|png)$/.exec((req.params as { file: string }).file)?.[1];
    if (!lang || !isLang(lang)) return reply.status(404).type('text/plain; charset=utf-8').send('Not found');
    const { key, jpg } = await og.jpg(ogSpec(ctxFor(lang, href(lang, 'home'), { tr: null, en: null })));
    const fresh = (req.query as Record<string, string>).v === key;
    return reply
      .type('image/jpeg')
      .header('cache-control', fresh ? 'public, max-age=31536000, immutable' : 'public, max-age=3600')
      .send(jpg);
  });

  app.get('/robots.txt', (_req, reply) => reply.type('text/plain; charset=utf-8').send(robotsTxt(config.SITE_URL)));

  app.get('/sitemap.xml', async (_req, reply) => {
    const entry = (id: 'case' | 'note', e: { slugs: Partial<Record<Lang, string>>; updated: Date }) => ({
      paths: Object.fromEntries(LANGS.flatMap((l) => (e.slugs[l] ? [[l, href(l, id, { slug: e.slugs[l]! })]] : []))),
      lastmod: e.updated,
    });
    const cases = (await caseSlugs(db)).map((e) => entry('case', e));
    const services = SERVICE_KEYS.map((k) => ({ paths: Object.fromEntries(LANGS.map((l) => [l, href(l, 'service', { slug: SERVICE_SLUGS[k][l] })])) }));
    const notes = (await noteSlugs(db, now())).map((e) => entry('note', e));
    return reply.type('application/xml; charset=utf-8').send(sitemapXml(config.SITE_URL, Object.keys(STATIC_PAGES) as RouteId[], [...services, ...cases, ...notes]));
  });

  async function notFoundPage(req: FastifyRequest, reply: FastifyReply) {
    const path = req.url.split('?')[0] ?? '/';
    // An address that moved (a slug changed in the panel).
    if (req.method === 'GET' || req.method === 'HEAD') {
      const to = path.length <= 200 ? await findRedirect(db, path) : null;
      if (to) return reply.header('cache-control', 'no-cache').redirect(to, 301);
    }
    const prefix = path.split('/')[1];
    const lang = isLang(prefix) ? prefix : negotiate(readCookie(req.headers.cookie, LANG_COOKIE), req.headers['accept-language']);
    return send(reply, notFound, ctxFor(lang, path, { tr: null, en: null }), 404);
  }

  // The panel (docs/PANEL.md): sign in · content · media · inbox · calls · mail · settings · log.
  await registerPanel(app, {
    db,
    config,
    now,
    settings,
    texts,
    postman,
    dirs: media,
    assets,
    stats,
    secure: config.SITE_URL.startsWith('https://'),
    preview: (reply, page, lang, path, data) => send(reply, page, ctxFor(lang, path, { tr: null, en: null }), 200, { data }),
  });

  app.setNotFoundHandler(notFoundPage);

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) req.log.error(err);
    return reply.status(status).type('text/plain; charset=utf-8').send(status >= 500 ? 'Internal error' : err.message);
  });

  return app;
}
