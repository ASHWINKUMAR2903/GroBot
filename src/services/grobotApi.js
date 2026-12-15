const CLOUD_PROXY = '/cloud-api';
const SESSION_PROXY = '/grobot-api';

function getProxySid() {
  const key = 'grobot_proxy_sid';
  let sid = sessionStorage.getItem(key);
  if (!sid) {
    sid = `sid_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    sessionStorage.setItem(key, sid);
  }
  return sid;
}

async function cloudFetchJson(path, retries = 2) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${CLOUD_PROXY}${path}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        return await res.json();
      }
      const text = await res.text().catch(() => '');
      lastErr = new Error(`${path} HTTP ${res.status}: ${text || res.statusText}`);
      if ((res.status === 503 || res.status === 429) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }
      throw lastErr;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr;
}

/**
 * Runs async tasks with bounded concurrency (max 2 at a time) to avoid
 * overwhelming AWS Lambda / DynamoDB read throughput.
 */
async function runWithConcurrency(tasks, concurrency = 2) {
  const results = new Array(tasks.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < tasks.length) {
      const i = nextIdx++;
      try {
        results[i] = { status: 'fulfilled', value: await tasks[i]() };
      } catch (reason) {
        results[i] = { status: 'rejected', reason };
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function fetchShopImages(shopId, limit = 100) {
  if (!shopId) return [];
  const res = await cloudFetchJson(
    `/images?shop_id=${encodeURIComponent(shopId)}&limit=${limit}&offset=0`
  );
  return res?.items || [];
}

export async function fetchAllCloudData({ shopId, days = 'all', forceRefresh = false } = {}) {
  const shopParam = shopId ? `shop_id=${encodeURIComponent(shopId)}&` : '';
  const nocache = forceRefresh ? '&nocache=1' : '';
  const nocacheOnly = forceRefresh ? '?nocache=1' : '';

  const tasks = [
    () => cloudFetchJson(`/shops${nocacheOnly}`),
    () => cloudFetchJson(`/summary?days=${encodeURIComponent(days)}${nocache}`),
    () => cloudFetchJson(`/diagnostics?days=${encodeURIComponent(days)}${nocache}`),
    () =>
      shopId
        ? cloudFetchJson(`/diagnostics?shop_id=${encodeURIComponent(shopId)}&days=${encodeURIComponent(days)}${nocache}`)
        : Promise.resolve(null),
    () => cloudFetchJson(`/events?${shopParam}limit=100&offset=0${nocache}`),
    () =>
      cloudFetchJson(
        `/images?shop_id=${encodeURIComponent(shopId || 'SHOP-001')}&limit=100&offset=0${nocache}`
      ),
    () =>
      !shopId
        ? cloudFetchJson(`/images?shop_id=SHOP-002&limit=50&offset=0${nocache}`)
        : Promise.resolve(null),
    () => cloudFetchJson(`/faults${nocacheOnly}`),
    () => cloudFetchJson(`/device-health${nocacheOnly}`),
  ];

  const [
    shopsRes,
    summaryRes,
    globalDiagRes,
    shopDiagRes,
    eventsPage0,
    imagesPageA,
    imagesPageB,
    faultsRes,
    healthRes,
  ] = await runWithConcurrency(tasks, 2);

  const warnings = [];
  const valOrWarn = (r, label) => {
    if (r.status === 'fulfilled') return r.value;
    warnings.push(`${label}: ${r.reason?.message || 'unavailable'}`);
    return null;
  };

  const shopsData = valOrWarn(shopsRes, 'shops');
  const summaryData = valOrWarn(summaryRes, 'summary');
  const globalDiagData = valOrWarn(globalDiagRes, 'diagnostics');
  const shopDiagData = valOrWarn(shopDiagRes, 'shop diagnostics');
  const eventsData = valOrWarn(eventsPage0, 'events');
  const imagesDataA = valOrWarn(imagesPageA, 'images');
  const imagesDataB = valOrWarn(imagesPageB, 'images-b');
  const faultsData = valOrWarn(faultsRes, 'faults');
  const healthData = valOrWarn(healthRes, 'device-health');

  // If events has more than 100 items, fetch up to 2 additional pages gently (300 most recent)
  const eventsList = [...(eventsData?.items || [])];
  const totalEventsCount = eventsData?.total ?? eventsList.length;
  if (eventsData?.next_offset != null && totalEventsCount > 100) {
    const extraTasks = [100, 200]
      .filter((off) => off < totalEventsCount)
      .map((off) => () => cloudFetchJson(`/events?${shopParam}limit=100&offset=${off}${nocache}`));
    const extraResults = await runWithConcurrency(extraTasks, 2);
    extraResults.forEach((r) => {
      if (r.status === 'fulfilled' && Array.isArray(r.value?.items)) {
        eventsList.push(...r.value.items);
      }
    });
  }

  return {
    shops: shopsData?.shops || [],
    summary: summaryData,
    globalDiagnostics: globalDiagData,
    shopDiagnostics: shopDiagData || globalDiagData,
    events: eventsList,
    eventsTotal: totalEventsCount,
    images: [...(imagesDataA?.items || []), ...(imagesDataB?.items || [])],
    faults: faultsData?.items || [],
    deviceHealth: healthData?.items || [],
    warnings,
  };
}

export async function awsSessionLogin(username, password) {
  const body = new URLSearchParams({ username, password });
  const res = await fetch(`${SESSION_PROXY}/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'x-grobot-proxy-sid': getProxySid(),
    },
    body: body.toString(),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Login failed (HTTP ${res.status})`);
  }
  return data.user;
}

export async function awsSessionLogout() {
  await fetch(`${SESSION_PROXY}/logout`, {
    headers: { 'x-grobot-proxy-sid': getProxySid() },
  }).catch(() => {});
}
