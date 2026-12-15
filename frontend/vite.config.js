import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_AWS_BASE = 'https://xtcr07t17c.execute-api.ap-southeast-2.amazonaws.com';
const sessionJar = new Map();
const cloudCache = new Map();
const inflightRequests = new Map();
const CACHE_TTL_MS = 30 * 1000;

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function fetchUpstreamWithRetry(targetUrl, apiToken, retries = 2) {
  let lastRes = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        Accept: 'application/json',
      },
    });
    lastRes = upstream;
    if (upstream.status !== 503 && upstream.status !== 429) {
      return upstream;
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  return lastRes;
}

function grobotCloudProxyPlugin(env) {
  const awsBase = env.GROBOT_API_BASE || DEFAULT_AWS_BASE;
  const apiToken = env.GROBOT_API_TOKEN || '';

  return {
    name: 'grobot-aws-proxy',
    configureServer(server) {
      server.middlewares.use('/cloud-api', async (req, res) => {
        try {
          if (!apiToken) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Missing GROBOT_API_TOKEN in .env.local' }));
            return;
          }

          const urlObj = new URL(req.url || '/', 'http://localhost');
          const bypassCache = urlObj.searchParams.get('nocache') === '1';
          if (bypassCache) {
            urlObj.searchParams.delete('nocache');
          }

          const cacheKey = urlObj.pathname + urlObj.search;
          const now = Date.now();

          if (!bypassCache && cloudCache.has(cacheKey)) {
            const cached = cloudCache.get(cacheKey);
            if (now - cached.timestamp < CACHE_TTL_MS) {
              res.statusCode = cached.status;
              res.setHeader('Content-Type', cached.contentType);
              res.setHeader('X-Grobot-Cache', 'HIT');
              res.end(cached.body);
              return;
            }
          }

          const targetUrl = `${awsBase}/api${cacheKey}`;

          let promise = inflightRequests.get(cacheKey);
          if (!promise) {
            promise = (async () => {
              const upstream = await fetchUpstreamWithRetry(targetUrl, apiToken, 2);
              const contentType = upstream.headers.get('content-type') || 'application/json';
              const body = Buffer.from(await upstream.arrayBuffer());
              if (upstream.status === 200) {
                cloudCache.set(cacheKey, {
                  status: upstream.status,
                  contentType,
                  body,
                  timestamp: Date.now(),
                });
              }
              return { status: upstream.status, contentType, body };
            })().finally(() => {
              inflightRequests.delete(cacheKey);
            });
            inflightRequests.set(cacheKey, promise);
          }

          const result = await promise;
          res.statusCode = result.status;
          res.setHeader('Content-Type', result.contentType);
          res.setHeader('X-Grobot-Cache', 'MISS');
          res.end(result.body);
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Cloud API proxy error' }));
        }
      });

      server.middlewares.use('/grobot-api', async (req, res) => {
        try {
          const urlObj = new URL(req.url || '/', 'http://localhost');
          const targetPath = urlObj.pathname + urlObj.search;
          const proxySid = req.headers['x-grobot-proxy-sid'] || 'default';

          if (req.method === 'POST' && urlObj.pathname === '/login') {
            const rawBody = await readRequestBody(req);
            const params = new URLSearchParams(rawBody);
            const loginRes = await fetch(`${awsBase}/login`, {
              method: 'POST',
              body: params,
              redirect: 'manual',
            });

            const setCookies =
              typeof loginRes.headers.getSetCookie === 'function'
                ? loginRes.headers.getSetCookie()
                : [];
            const sessionCookie = setCookies.find((c) => c.startsWith('grobot_session='));

            if (loginRes.status === 303 && sessionCookie) {
              const cookiePair = sessionCookie.split(';')[0];
              sessionJar.set(proxySid, cookiePair);
              const meRes = await fetch(`${awsBase}/me`, {
                headers: { Cookie: cookiePair },
              });
              const meData = meRes.ok ? await meRes.json() : {};
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true, user: meData }));
              return;
            }

            res.statusCode = 401;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Invalid GroBot username or password.' }));
            return;
          }

          if (urlObj.pathname === '/logout') {
            const cookie = sessionJar.get(proxySid);
            if (cookie) {
              await fetch(`${awsBase}/logout`, {
                headers: { Cookie: cookie },
                redirect: 'manual',
              }).catch(() => {});
              sessionJar.delete(proxySid);
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
            return;
          }

          const cookie = sessionJar.get(proxySid);
          if (!cookie) {
            res.statusCode = 401;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Not authenticated.' }));
            return;
          }

          const upstream = await fetch(`${awsBase}${targetPath}`, {
            method: req.method || 'GET',
            headers: { Cookie: cookie },
          });

          res.statusCode = upstream.status;
          res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
          const disposition = upstream.headers.get('content-disposition');
          if (disposition) res.setHeader('Content-Disposition', disposition);
          res.end(Buffer.from(await upstream.arrayBuffer()));
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Proxy error' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, '..'), '');
  const localEnv = loadEnv(mode, __dirname, '');
  const env = { ...rootEnv, ...localEnv };

  return {
    plugins: [react(), grobotCloudProxyPlugin(env)],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      open: false,
      proxy: {
        '/db-api': {
          target: 'http://127.0.0.1:5000',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/db-api/, '/api/db'),
        },
      },
    },
  };
});
