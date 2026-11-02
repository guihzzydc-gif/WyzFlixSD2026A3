import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { z } from 'zod';
import { paginateCatalog, parseCatalogQuery, filterCatalogByTitle } from '../lib/catalog-pagination.ts';
import { getCatalogWindow } from '../lib/catalog-window.ts';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getDevelopmentCatalog, getDevelopmentData } from '../lib/development-catalog.ts';
import { transpileModule, ModuleKind, JsxEmit } from 'typescript';
import { buildCatalog } from '../lib/catalog.ts';
import { isAnimeTitle } from '../lib/anime-classification.ts';

test('Anime catalog includes misplaced anime without including western cartoons or live action', () => {
  const categories = [{ category_id: 1, category_name: 'Ação' }, { category_id: 2, category_name: 'Animação' }];
  const series = [
    { series_id: 1, name: 'Naruto Shippuden', category_id: 1, genre: 'Ação, Animação' },
    { series_id: 2, name: 'One Piece', category_id: 1, genre: 'Animação, Aventura' },
    { series_id: 3, name: 'Rick e Morty', category_id: 2, genre: 'Animação' },
    { series_id: 4, name: 'ONE PIECE: A Série', category_id: 1, genre: 'Ação, Aventura' },
    { series_id: 5, name: 'Rick and Morty: The Anime', category_id: 2, genre: 'Animação' },
    { series_id: 6, name: 'O Incrível Mundo de Gumball', category_id: 2, genre: 'Animação' },
    { series_id: 7, name: 'Dragon Ball Z', category_id: 1, genre: 'Animação, Ação' },
  ];
  const result = buildCatalog([], series, [], categories, 'anime');
  assert.deepEqual(result.items.map(item => item.id), [1, 2, 5, 7]);
  assert.equal(result.categories.reduce((sum, category) => sum + category.count, 0), 4);
  assert.equal(buildCatalog([], series, [], categories, 'series').total, 7);
});

test('Anime fallback handles incomplete movie genres, accents and punctuation', () => {
  for (const name of ['Dragon Ball Z: A Batalha dos Deuses', 'Naruto: O Filme', 'One Piece - Aventura Mortal']) {
    assert.equal(isAnimeTitle({ stream_id: 1, name, genre: 'Ação' }, 'Aventura'), true, name);
  }
  for (const name of ['Pokémon', 'One-Punch Man', 'Yu-Gi-Oh!']) {
    assert.equal(isAnimeTitle({ series_id: 1, name, genre: 'Animação' }, 'Ação'), true, name);
  }
  for (const name of ['Dragon Ball Evolution', 'Death Note', 'Ghost in the Shell']) {
    assert.equal(isAnimeTitle({ stream_id: 1, name, genre: 'Ação' }, 'Ação'), false, name);
  }
  assert.equal(isAnimeTitle({ series_id: 1, name: 'Novo título', genre: '' }, 'ANIMES LEGENDADOS'), true);
});

async function load(file, dependencies) {
  globalThis.__catalogTest = dependencies;
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];\r?\n/gm, '');
  const code = `const { ${Object.keys(dependencies).join(', ')} } = globalThis.__catalogTest;\n` + source;
  return import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(code, { mode: 'transform' })).toString('base64'));
}

test('Every movie remains reachable, including titles beyond the former 80-item limit', async () => {
  const rows = Array.from({ length: 253 }, (_, id) => ({ stream_id: id + 1, added: String(id) }));
  let allowed = true;
  let unavailable = false;
  const catalog = await load('../lib/kingplus.functions.ts', {
    requireProfileAccess: async () => { if (!allowed) throw new Error('PROFILE_LOCKED'); },
    paginateCatalog,
    parseCatalogQuery,
    filterCatalogByTitle,
    getOrFetchWithLock: async (key, fetcher) => fetcher(),
    getVodStreams: async () => { if (unavailable) throw new Error('PROVIDER_UNAVAILABLE'); return rows; },
    normalizeVod: row => ({ id: row.stream_id, title: 'Movie ' + row.stream_id, mediaType: 'movie', year: null }),
    getTmdbBackdrop: async () => null,
    getVodInfo: async () => null,
  });
  const ids = [];
  let page = 1;
  do {
    const result = await catalog.getMoviesPage({ page });
    assert.equal(result.total, 253);
    assert.ok(result.items.length <= 48);
    ids.push(...result.items.map(item => item.id));
    page = result.nextPage;
  } while (page !== null);
  assert.equal(ids.length, 253);
  assert.equal(new Set(ids).size, 253);
  assert.deepEqual(ids, rows.map(row => row.stream_id).reverse());
  assert.equal(rows[0].stream_id, 1);
  allowed = false;
  await assert.rejects(catalog.getMoviesPage(), /PROFILE_LOCKED/);
  allowed = true;
  unavailable = true;
  await assert.rejects(catalog.getMoviesPage(), /PROVIDER_UNAVAILABLE/);
});

test('Pagination rejects excessive sizes, operators, malformed values and unknown fields', () => {
  for (const input of [null, [], { page: 0 }, { page: -1 }, { page: 1.5 }, { page: Infinity },
    { page: { $gt: 0 } }, { pageSize: 1000000 }, { pageSize: 0 }, { page: 1, url: 'http://127.0.0.1' }]) {
    assert.throws(() => paginateCatalog([1, 2], input));
  }
  assert.deepEqual(paginateCatalog([], {}), { items: [], total: 0, page: 1, pageSize: 48, nextPage: null });
  assert.equal(paginateCatalog([1], { page: 2 }).nextPage, null);
  for (const input of [{ query: { $ne: null } }, { query: 'x'.repeat(121) }, { query: 'test', page: -1 }]) {
    assert.throws(() => parseCatalogQuery(input));
  }
  const titles = [{ title: 'Ação antiga' }, { title: 'Outro filme' }];
  assert.deepEqual(filterCatalogByTitle(titles, 'ACAO'), [titles[0]]);
});

test('A failed home catalog request shows a retry action instead of loading forever', async () => {
  const state = {
    queryOptions: value => value,
    useQuery: options => options.queryKey[0] === 'home'
      ? { data: undefined, isLoading: false, error: new Error('CATALOG_UNAVAILABLE'), refetch: () => {}, isFetching: false }
      : { data: [] },
    useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useAuth: () => ({ user: { id: 'user', activeProfileId: 'profile' }, loading: false }),
    useRouter: () => ({ push() {} }),
    getHomeRows: () => {}, listContinueWatching: () => {},
    SiteHeader: 'header', Link: 'a', Loader2: 'span',
  };
  globalThis.__homeErrorTest = state;
  const source = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8')
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];\r?\n/gm, '');
  const code = `const { ${Object.keys(state).join(', ')} } = globalThis.__homeErrorTest;\n` +
    'const React = { createElement: (type, props, ...children) => ({ type, props, children }) };\n' + source;
  const output = transpileModule(code, { compilerOptions: { module: ModuleKind.ESNext, jsx: JsxEmit.React } }).outputText;
  const page = await import('data:text/javascript;base64,' + Buffer.from(output).toString('base64'));
  const rendered = JSON.stringify(page.default());
  assert.ok(rendered.includes('role":"alert"'));
  assert.ok(rendered.includes('Tentar novamente'));
  assert.ok(!rendered.includes('Esta demorando mais'));
  delete globalThis.__homeErrorTest;
});

test('Local development setup refuses to run in production', () => {
  const script = new URL('../scripts/development.mjs', import.meta.url);
  const result = spawnSync(process.execPath, [fileURLToPath(script), '--setup'], {
    env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8', timeout: 10000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /somente em desenvolvimento/);
});

test('Only isolated development reads a real catalog snapshot and notices updates', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'wyz-catalog-'));
  const previous = { cwd: process.cwd(), mode: process.env.NODE_ENV, local: process.env.WYZ_LOCAL_DEV };
  try {
    process.chdir(directory);
    mkdirSync(join(directory, '.data', 'development'), { recursive: true });
    const file = join(directory, '.data', 'development', 'catalog.json');
    writeFileSync(file, JSON.stringify({
      vod: [{ stream_id: 1, name: 'Test record', category_id: 2 }],
      series: [{ series_id: 1, name: 'Test series', category_id: 3 }],
      vodCategories: [{ category_id: 2, category_name: 'Movies' }],
      seriesCategories: [{ category_id: 3, category_name: 'Animes' }],
    }));
    process.env.NODE_ENV = 'production';
    process.env.WYZ_LOCAL_DEV = '1';
    assert.equal(await getDevelopmentCatalog(), null);
    process.env.NODE_ENV = 'development';
    process.env.WYZ_LOCAL_DEV = '0';
    assert.equal(await getDevelopmentCatalog(), null);
    process.env.WYZ_LOCAL_DEV = '1';
    assert.equal((await getDevelopmentCatalog()).length, 1);
    assert.equal((await getDevelopmentCatalog(3)).length, 0);
    assert.equal((await getDevelopmentData('get_series', 3)).length, 1);
    assert.equal((await getDevelopmentData('get_series_categories'))[0].category_name, 'Animes');
    assert.equal(await getDevelopmentData('get_vod_info'), null);
    writeFileSync(file, JSON.stringify({ vod: [{ stream_id: 2, name: 'Updated record', category_id: 3 }] }));
    utimesSync(file, new Date(Date.now() + 1000), new Date(Date.now() + 1000));
    assert.equal((await getDevelopmentCatalog())[0].stream_id, 2);
    utimesSync(file, new Date(0), new Date(0));
    assert.equal(await getDevelopmentCatalog(), null);
  } finally {
    process.chdir(previous.cwd);
    if (previous.mode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous.mode;
    if (previous.local === undefined) delete process.env.WYZ_LOCAL_DEV; else process.env.WYZ_LOCAL_DEV = previous.local;
    if (dirname(directory) !== resolve(tmpdir()) || !basename(directory).startsWith('wyz-catalog-')) throw new Error('Unexpected temporary directory');
    rmSync(directory, { recursive: true, force: true });
  }
});

test('Large catalogs keep only nearby rows mounted across screen sizes and scroll positions', () => {
  for (const [width, viewport] of [[288, 320], [448, 480], [608, 640], [664, 768], [1000, 1280]]) {
    const initial = getCatalogWindow(100000, width, viewport, 900, 0);
    for (const scrollTop of [-1500, 0, 500, 50000, initial.height - 900]) {
      const range = getCatalogWindow(100000, width, viewport, 900, scrollTop);
      const mounted = (range.end - range.start) * range.columns;
      const maximum = (Math.ceil(900 / range.rowHeight) + 5) * range.columns;
      assert.ok(mounted <= maximum, `mounted ${mounted}, maximum ${maximum}`);
      assert.ok(range.start >= 0);
      assert.ok(range.end <= Math.ceil(100000 / range.columns));
      if (scrollTop >= 0 && scrollTop < range.height) {
        assert.ok(range.start * range.rowHeight <= scrollTop);
        assert.ok(range.end * range.rowHeight >= Math.min(scrollTop + 900, range.height));
      }
    }
    const small = getCatalogWindow(100, width, viewport, 900, 0);
    assert.equal(initial.end - initial.start, small.end - small.start);
  }
  assert.equal(getCatalogWindow(0, 320, 375, 800, 0).height, 0);
  assert.equal(getCatalogWindow(0, 320, 375, 800, 0).end, 0);
});

test('Continuous catalogs retain all movies and series and use provider categories for anime', () => {
  const movies = Array.from({ length: 300 }, (_, index) => ({
    stream_id: index + 1, name: 'Movie ' + index, category_id: index < 100 ? 8 : 7,
    added: String(index), stream_icon: '', rating: '0', plot: '', releasedate: '',
  }));
  const series = Array.from({ length: 180 }, (_, index) => ({
    series_id: index + 1, name: 'Series ' + index, category_id: index < 60 ? 8 : 7,
    last_modified: String(index), cover: '', rating: '0', plot: '', releaseDate: '',
  }));
  const movieCategories = [{ category_id: 7, category_name: 'Cinema' }, { category_id: 8, category_name: 'Anime movies' }];
  const seriesCategories = [{ category_id: 7, category_name: 'Drama' }, { category_id: 8, category_name: 'Animes' }];
  const full = buildCatalog(movies, series, movieCategories, seriesCategories, 'all');
  assert.equal(full.total, 480);
  assert.equal(new Set(full.items.map(item => item.mediaType + ':' + item.id)).size, 480);
  assert.equal(full.categories.reduce((sum, category) => sum + category.count, 0), 480);
  assert.ok(full.categories.some(category => category.name === 'Cinema' && category.count === 200));
  assert.ok(full.categories.some(category => category.name === 'Drama' && category.count === 120));
  assert.equal(buildCatalog(movies, series, movieCategories, seriesCategories, 'movies').total, 300);
  assert.equal(buildCatalog(movies, series, movieCategories, seriesCategories, 'series').total, 180);
  const anime = buildCatalog(movies, series, movieCategories, seriesCategories, 'anime');
  assert.equal(anime.total, 160);
  assert.ok(anime.items.every(item => item.isAnime));
  assert.equal(buildCatalog([{ ...movies[0], name: 'Western cartoon', category_id: 7 }], [], [{ category_id: 7, category_name: 'Animation' }], [], 'anime').total, 0);
});

test('Complete catalog endpoint rejects locked profiles and manipulated types before fetching', async () => {
  let authorized = false;
  let calls = 0;
  let allowed = true;
  const route = await load('../app/api/catalog/route.ts', {
    z,
    NextResponse: { json: (body, options) => Response.json(body, options) },
    getApiAuth: async () => authorized ? { userId: 'test', profileId: 'profile' } : null,
    loadCatalog: async type => { calls++; return { items: [], categories: [], total: 0, type }; },
    consumeRateLimit: async () => allowed,
  });
  assert.equal((await route.GET(new Request('http://localhost/api/catalog?type=movies'))).status, 401);
  authorized = true;
  for (const query of ['type=../../admin', 'type=invalid', 'type=all&url=http://127.0.0.1']) {
    assert.equal((await route.GET(new Request('http://localhost/api/catalog?' + query))).status, 400);
  }
  assert.equal(calls, 0);
  for (const type of ['movies', 'series', 'anime', 'all']) {
    const response = await route.GET(new Request('http://localhost/api/catalog?type=' + type));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).type, type);
  }
  allowed = false;
  assert.equal((await route.GET(new Request('http://localhost/api/catalog?type=all'))).status, 429);
  assert.equal(calls, 4);
});

test('Catalog and artwork API routes reject locked profiles and unsafe parameters', async () => {
  const state = { allowed: false, calls: 0 };
  const deps = {
    z,
    NextResponse: { json: (body, options) => Response.json(body, options) },
    getApiAuth: async () => state.allowed ? { userId: 'test', profileId: 'profile' } : null,
    consumeRateLimit: async () => true,
    getVodStreams: async () => { state.calls++; return []; },
    getSeriesList: async () => { state.calls++; return []; },
    normalizeVod: row => row,
    normalizeSeries: row => row,
    getTitleArtwork: async () => { throw new Error('UNEXPECTED_UPSTREAM'); },
  };
  const vod = await load('../app/api/kingplus/vod/route.ts', deps);
  const series = await load('../app/api/kingplus/series/route.ts', deps);
  const artwork = await load('../app/api/artwork/[mediaType]/[id]/route.ts', deps);
  for (const route of [vod, series]) assert.equal((await route.GET(new Request('http://localhost/api/test'))).status, 401);
  assert.equal((await artwork.GET(new Request('http://localhost/api/test'), { params: Promise.resolve({ mediaType: 'movie', id: '1' }) })).status, 401);
  assert.equal(state.calls, 0);
  state.allowed = true;
  for (const route of [vod, series]) {
    for (const query of ['category_id=-1', 'category_id=NaN', 'category_id=1.5', 'url=http://127.0.0.1']) {
      assert.equal((await route.GET(new Request('http://localhost/api/test?' + query))).status, 400);
    }
  }
  for (const params of [{ mediaType: 'movie', id: '../../admin' }, { mediaType: 'http://127.0.0.1', id: '1' }, { mediaType: 'movie', id: { $ne: null } }]) {
    assert.equal((await artwork.GET(new Request('http://localhost/api/test'), { params: Promise.resolve(params) })).status, 400);
  }
  assert.equal(state.calls, 0);
});

test('Artwork uses configured TMDB credentials and never accepts an upstream URL from the client', async () => {
  const savedKey = process.env.TMDB_API_KEY;
  const savedToken = process.env.TMDB_READ_TOKEN;
  const calls = [];
  const item = { id: 1, title: 'Movie', mediaType: 'movie', tmdbId: '123', year: '2024' };
  const module = await load('../lib/title-artwork.ts', {
    getOrFetchWithLock: async (key, fetcher) => fetcher(),
    safeFetch: async (url, hosts) => {
      calls.push({ url, hosts });
      return Response.json({ poster_path: '/poster123.jpg', backdrop_path: 'https://attacker.invalid/image.jpg' });
    },
    readLimitedBody: async response => new Uint8Array(await response.arrayBuffer()),
  });
  try {
    delete process.env.TMDB_API_KEY;
    delete process.env.TMDB_READ_TOKEN;
    assert.equal(await module.getTitleArtwork(item), null);
    assert.equal(calls.length, 0);
    process.env.TMDB_API_KEY = 'test-key';
    const result = await module.getTitleArtwork(item);
    assert.deepEqual(result, { posterPath: 'https://image.tmdb.org/t/p/w500/poster123.jpg', backdropPath: null });
    assert.deepEqual(calls[0].hosts, ['api.themoviedb.org']);
    assert.equal(new URL(calls[0].url).origin, 'https://api.themoviedb.org');
    assert.equal(new URL(calls[0].url).pathname, '/3/movie/123');
  } finally {
    if (savedKey === undefined) delete process.env.TMDB_API_KEY; else process.env.TMDB_API_KEY = savedKey;
    if (savedToken === undefined) delete process.env.TMDB_READ_TOKEN; else process.env.TMDB_READ_TOKEN = savedToken;
  }
});
