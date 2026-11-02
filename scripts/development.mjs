import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { MongoClient } from 'mongodb';
import bcrypt from 'bcryptjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const configFile = new URL('../.data/development/.env', import.meta.url);
const require = createRequire(import.meta.url);

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Este comando funciona somente em desenvolvimento.');

  if (!existsSync(configFile)) {
    const originalFile = new URL('../.env.local', import.meta.url);
    const original = existsSync(originalFile) ? parseEnv(readFileSync(originalFile, 'utf8')) : {};
    const values = {
      MONGODB_URI: 'mongodb://127.0.0.1:27017/wyzflix_development',
      MONGODB_DB: 'wyzflix_development',
      JWT_SECRET: randomBytes(48).toString('base64url'),
      KINGPLUS_XTREAM_URL: original.KINGPLUS_XTREAM_URL || 'https://kingplustv.com/api/v1/iptv/xtream',
      KINGPLUS_USERNAME: original.KINGPLUS_USERNAME || '',
      KINGPLUS_PASSWORD: original.KINGPLUS_PASSWORD || '',
      TMDB_API_KEY: original.TMDB_API_KEY || '',
      TMDB_READ_TOKEN: original.TMDB_READ_TOKEN || '',
      DEV_PORT: '3010',
      DEV_EMAIL: 'dev@wyzflix.local',
      DEV_PASSWORD: randomBytes(18).toString('base64url'),
    };
    mkdirSync(new URL('../.data/development/', import.meta.url), { recursive: true });
    writeFileSync(configFile, Object.entries(values).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join('\n') + '\n', { mode: 0o600 });
  }

  const settings = parseEnv(readFileSync(configFile, 'utf8'));
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/wyzflix_development$/.test(settings.MONGODB_URI || '') ||
      settings.MONGODB_DB !== 'wyzflix_development') throw new Error('Use um MongoDB local com o banco wyzflix_development.');
  const port = Number(settings.DEV_PORT);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('DEV_PORT inválida.');
  if (!settings.JWT_SECRET || settings.JWT_SECRET.length < 32 || !settings.DEV_EMAIL || !settings.DEV_PASSWORD) {
    throw new Error('Configuração local incompleta em .data/development/.env.');
  }

  const missing = ['KINGPLUS_USERNAME', 'KINGPLUS_PASSWORD'].filter(key => !settings[key]?.trim());
  console.log('Configuração: .data/development/.env');
  if (missing.length) console.log('Catálogo real indisponível até preencher: ' + missing.join(', '));
  if (process.argv.includes('--check') || process.argv.includes('--sync')) {
    if (missing.length) { process.exitCode = 1; return; }
    const url = new URL(settings.KINGPLUS_XTREAM_URL.replace(/\/$/, '') + '/player_api.php');
    url.searchParams.set('username', settings.KINGPLUS_USERNAME);
    url.searchParams.set('password', settings.KINGPLUS_PASSWORD);
    url.searchParams.set('action', 'get_vod_streams');
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error();
      const movies = await response.json();
      if (!Array.isArray(movies)) throw new Error();
      console.log(`API real respondeu com ${movies.length} filmes.`);
      if (process.argv.includes('--sync')) {
        if (!movies.every(item => item && Number.isSafeInteger(Number(item.stream_id)) && Number(item.stream_id) > 0 && typeof item.name === 'string')) {
          throw new Error('INVALID_CATALOG');
        }
        async function readList(action) {
          const target = new URL(url);
          target.searchParams.set('action', action);
          const result = await fetch(target, { signal: AbortSignal.timeout(30000) });
          if (!result.ok) throw new Error('CATALOG_UNAVAILABLE');
          const data = await result.json();
          if (!Array.isArray(data)) throw new Error('INVALID_CATALOG');
          return data;
        }
        const [series, vodCategories, seriesCategories] = await Promise.all([
          readList('get_series'), readList('get_vod_categories'), readList('get_series_categories'),
        ]);
        if (!series.every(item => item && Number.isSafeInteger(Number(item.series_id)) && Number(item.series_id) > 0 && typeof item.name === 'string') ||
            ![...vodCategories, ...seriesCategories].every(item => item && typeof item.category_name === 'string' && item.category_id != null)) {
          throw new Error('INVALID_CATALOG');
        }
        const temporaryFile = new URL('../.data/development/catalog.json.tmp', import.meta.url);
        const catalogFile = new URL('../.data/development/catalog.json', import.meta.url);
        writeFileSync(temporaryFile, JSON.stringify({ updatedAt: new Date().toISOString(), vod: movies, series, vodCategories, seriesCategories }), { mode: 0o600 });
        renameSync(temporaryFile, catalogFile);
        const client = new MongoClient(settings.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
        try {
          await client.connect();
          await client.db('wyzflix_development').collection('cache').deleteMany({ _id: { $in: ['wyz_home_rows', 'wyz_home_rows_v2', 'wyz_movies_catalog_v2'] } });
        } finally {
          await client.close();
        }
        console.log(`Catálogo real salvo: ${movies.length} filmes, ${series.length} séries e ${vodCategories.length + seriesCategories.length} categorias. Animes usam as categorias do provedor.`);
        console.log('Atualize o site com Ctrl + F5. Não é necessário reiniciar o servidor.');
      }
    } catch (error) {
      if (error?.cause?.code === 'EACCES' || error?.cause?.code === 'EPERM') {
        throw new Error('Este ambiente bloqueou a conexão externa com a API. Execute npm run dev:check no seu terminal local para validar o catálogo.');
      }
      throw new Error('Não foi possível obter o catálogo real. Confira o endereço, as credenciais e a conexão.');
    }
    return;
  }

  const client = new MongoClient(settings.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    await client.db('wyzflix_development').collection('users').updateOne({ email: settings.DEV_EMAIL }, {
      $setOnInsert: {
        email: settings.DEV_EMAIL,
        name: 'Desenvolvimento',
        password: await bcrypt.hash(settings.DEV_PASSWORD, 12),
        role: 'dev',
        isSuspended: false,
        emailVerifiedAt: new Date(),
        createdAt: new Date(),
        profiles: [{ id: randomUUID(), name: 'Desenvolvimento', avatarUrl: '/icon.svg' }],
      },
    }, { upsert: true });
  } catch {
    throw new Error('Não foi possível preparar o banco local. Confira MONGODB_URI em .data/development/.env.');
  } finally {
    await client.close();
  }
  console.log(`Login local: ${settings.DEV_EMAIL}. Senha em DEV_PASSWORD no arquivo de configuração.`);
  if (process.argv.includes('--setup')) return;

  const env = {
    ...process.env,
    ...settings,
    NODE_ENV: 'development',
    WYZ_LOCAL_DEV: '1',
    TRUSTED_APP_ORIGINS: `http://127.0.0.1:${port},http://localhost:${port}`,
    DISCORD_USER_TOKEN: '', DISCORD_BOT_TOKEN: '',
    SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '',
    MERCADO_PAGO_ACCESS_TOKEN: '',
    WATCH_PARTY_PORT: String(port + 1),
    WATCH_PARTY_HOST: '127.0.0.1',
    NEXT_PUBLIC_PARTY_WS_URL: `ws://127.0.0.1:${port + 1}`,
  };
  const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: root, env, stdio: 'inherit', windowsHide: true,
  });
  child.on('error', () => { console.error('Não foi possível iniciar o servidor local.'); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code || 0; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
