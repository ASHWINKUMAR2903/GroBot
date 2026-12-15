const DEFAULT_AWS_BASE = 'https://xtcr07t17c.execute-api.ap-southeast-2.amazonaws.com';
const sessionJar = new Map();

function readRawBody(req) {
  if (typeof req.body === 'string') return Promise.resolve(req.body);
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(new URLSearchParams(req.body).toString());
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  try {
    const awsBase = (process.env.GROBOT_API_BASE || DEFAULT_AWS_BASE).replace(/\/+$/, '');
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const subPath = (urlObj.searchParams.get('__path') || '').replace(/^\/+/, '');
    urlObj.searchParams.delete('__path');
    const qs = urlObj.searchParams.toString();
    const targetPath = `/${subPath}${qs ? `?${qs}` : ''}`;
    const proxySid = req.headers['x-grobot-proxy-sid'] || 'default';

    if (req.method === 'POST' && subPath === 'login') {
      const rawBody = await readRawBody(req);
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
        res.status(200).json({ ok: true, user: meData });
        return;
      }

      res.status(401).json({ ok: false, error: 'Invalid GroBot username or password.' });
      return;
    }

    if (subPath === 'logout') {
      const cookie = sessionJar.get(proxySid);
      if (cookie) {
        await fetch(`${awsBase}/logout`, {
          headers: { Cookie: cookie },
          redirect: 'manual',
        }).catch(() => {});
        sessionJar.delete(proxySid);
      }
      res.status(200).json({ ok: true });
      return;
    }

    const cookie = sessionJar.get(proxySid);
    if (!cookie) {
      res.status(401).json({ ok: false, error: 'Not authenticated.' });
      return;
    }

    const upstream = await fetch(`${awsBase}${targetPath}`, {
      method: req.method || 'GET',
      headers: { Cookie: cookie },
    });

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
    const disposition = upstream.headers.get('content-disposition');
    if (disposition) res.setHeader('Content-Disposition', disposition);
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch (err) {
    res.status(502).json({ ok: false, error: err?.message || 'Vercel session proxy error' });
  }
}
