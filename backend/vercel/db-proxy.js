import {
  handleGetConfig,
  handleDbHealth,
  handleGetState,
  handleBootstrapFromMongo,
  handleSaveReview,
  handleCreateTicket,
  handleUpdateTicket,
  handleSyncAwsEvents,
  handleNotifyFaults,
} from '../dbHandlers.js';

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

export default async function handler(req, res) {
  try {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const subPath = (urlObj.searchParams.get('__path') || '').replace(/^\/+/, '');
    const method = (req.method || 'GET').toUpperCase();

    if (method === 'GET' && subPath === 'config') {
      const out = handleGetConfig();
      res.status(out.status).json(out.body);
      return;
    }

    if (method === 'GET' && subPath === 'health') {
      const out = await handleDbHealth();
      res.status(out.status).json(out.body);
      return;
    }

    if (method === 'GET' && subPath === 'state') {
      const shopId = urlObj.searchParams.get('shop_id');
      const out = await handleGetState(shopId);
      res.status(out.status).json(out.body);
      return;
    }

    if (method === 'GET' && subPath === 'bootstrap') {
      const shopId = urlObj.searchParams.get('shop_id');
      const out = await handleBootstrapFromMongo(shopId);
      res.status(out.status).json(out.body);
      return;
    }

    if (method === 'POST' && subPath === 'reviews') {
      const body = await readJsonBody(req);
      const out = await handleSaveReview(body);
      res.status(out.status).json(out.body);
      return;
    }

    if (method === 'POST' && subPath === 'tickets') {
      const body = await readJsonBody(req);
      const out = await handleCreateTicket(body);
      res.status(out.status).json(out.body);
      return;
    }

    if (method === 'PATCH' && subPath.startsWith('tickets/')) {
      const ticketId = decodeURIComponent(subPath.slice('tickets/'.length));
      const body = await readJsonBody(req);
      const out = await handleUpdateTicket(ticketId, body);
      res.status(out.status).json(out.body);
      return;
    }

    if (method === 'POST' && subPath === 'sync-aws') {
      const body = await readJsonBody(req);
      const out = await handleSyncAwsEvents(body);
      res.status(out.status).json(out.body);
      return;
    }

    if (method === 'POST' && subPath === 'notify-faults') {
      const body = await readJsonBody(req);
      const out = await handleNotifyFaults(body);
      res.status(out.status).json(out.body);
      return;
    }

    res.status(404).json({ ok: false, error: `Unknown db route: ${method} /${subPath}` });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || 'Vercel DB handler error' });
  }
}
