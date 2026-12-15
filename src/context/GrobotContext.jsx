import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { SHOP_DIRECTORY, STORE_MONITORING_UNITS } from '../data/mockGrobotData';
import {
  fetchAllCloudData,
  fetchShopImages,
  awsSessionLogin,
  awsSessionLogout,
} from '../services/grobotApi';

const REVIEW_STORAGE_KEY = 'grobot_local_reviews_v2';
const TICKET_STORAGE_KEY = 'grobot_local_ticket_overrides_v2';

const GrobotContext = createContext(null);

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function buildDeviceListForShop(shopId, healthItems, faultItems) {
  return STORE_MONITORING_UNITS.map((unit) => {
    const h = healthItems.find((x) => x.shop_id === shopId && x.device_id === unit.id);
    const openFault = faultItems.find(
      (f) => f.shop_id === shopId && f.device_id === unit.id && String(f.status).toUpperCase() !== 'RESOLVED'
    );
    if (h) {
      return {
        id: unit.id,
        type: unit.formalName,
        pin: unit.location,
        status: h.reported_condition === 'FAULT' || h.status === 'attention' ? 'Fault' : 'Healthy',
        lastCheck: h.last_seen ? new Date(h.last_seen).toLocaleString('en-IN') : 'Online',
      };
    }
    if (openFault) {
      return {
        id: unit.id,
        type: unit.formalName,
        pin: unit.location,
        status: 'Fault',
        lastCheck: openFault.last_seen || 'Service requested',
      };
    }
    return {
      id: unit.id,
      type: unit.formalName,
      pin: unit.location,
      status: 'Healthy',
      lastCheck: 'Working properly',
    };
  });
}

function mapCloudFaultToTicket(f, shops) {
  const shopObj = shops.find((s) => s.shop_id === f.shop_id);
  const unitMeta = STORE_MONITORING_UNITS.find((u) => u.id === f.device_id);
  const rawStatus = String(f.status || 'OPEN').toUpperCase();
  const statusMap = {
    OPEN: 'Open',
    INVESTIGATING: 'Investigating',
    REPAIRING: 'Repairing',
    RESOLVED: 'Resolved & Verified',
  };
  const normStatus = statusMap[rawStatus] || f.status || 'Open';
  const severity =
    String(f.severity || 'HIGH').charAt(0).toUpperCase() +
    String(f.severity || 'HIGH').slice(1).toLowerCase();

  return {
    ticket_id: f.ticket_key || `FLT-${f.shop_id}-${f.device_id}`,
    shop_id: f.shop_id,
    shop_name: shopObj?.name || f.shop_id,
    device_id: f.device_id || 'UNKNOWN',
    formal_unit_name: unitMeta?.formalName || 'Store Monitoring Unit',
    formal_area: unitMeta?.location || 'Store Floor',
    component: `${f.device_type || 'Unit'} (${f.device_id})`,
    pin_interface: f.device_type === 'PIR' ? 'Area Motion Detector (ESP32)' : 'Central Pi 5 Unit',
    severity,
    status: normStatus,
    fault_code: f.fault_code || 'DEVICE_FAULT',
    occurrence_count: f.occurrence_count || 1,
    title: `${f.device_id} ${f.fault_code ? f.fault_code.replace(/_/g, ' ') : 'Hardware Fault'} (${f.occurrence_count || 1}x)`,
    description: `Telemetry reported ${f.fault_code || 'fault'} on ${f.device_id} at ${f.shop_id}. First seen: ${f.first_seen || 'N/A'}.`,
    reported_at: f.last_seen ? new Date(f.last_seen).toLocaleString('en-IN') : 'Live AWS',
    assigned_to: 'Karthik Rao (Tech-01)',
    blocks_observations: normStatus !== 'Resolved & Verified',
    diagnostics: [
      { id: 'd1', label: `Inspect ${f.device_id} physical wiring & power supply`, passed: normStatus === 'Resolved & Verified' },
      { id: 'd2', label: `Verify ${f.device_id} clean signal readings in cloud health`, passed: normStatus === 'Resolved & Verified' },
      { id: 'd3', label: 'Confirm normal event pipeline upload without fault code', passed: normStatus === 'Resolved & Verified' },
    ],
    notes: f.resolved_at
      ? `Resolved at ${f.resolved_at}`
      : `Cloud ticket key: ${f.ticket_key} · Occurrences: ${f.occurrence_count || 1}`,
  };
}

export function GrobotProvider({ children }) {
  const [user, setUser] = useState(null);
  const [shops, setShops] = useState(() =>
    SHOP_DIRECTORY.map((s) => ({
      ...s,
      confirmedTotal: 0,
      pirCount: 0,
      patrolCount: 0,
      lastHeartbeat: 'Syncing...',
      devices: buildDeviceListForShop(s.shop_id, [], []),
    }))
  );
  const [events, setEvents] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [logs, setLogs] = useState([]);

  const [reviewOverrides, setReviewOverrides] = useState(() => loadJson(REVIEW_STORAGE_KEY, {}));
  const [ticketOverrides, setTicketOverrides] = useState(() => loadJson(TICKET_STORAGE_KEY, {}));

  const [cloudState, setCloudState] = useState({
    loading: false,
    error: null,
    lastSyncedAt: null,
    days: 'all',
    totalEvents: 0,
    summary: null,
    globalDiagnostics: null,
    shopDiagnostics: null,
    deviceHealth: [],
  });

  useEffect(() => {
    try {
      localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(reviewOverrides));
    } catch {
      // ignore
    }
  }, [reviewOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(ticketOverrides));
    } catch {
      // ignore
    }
  }, [ticketOverrides]);

  const syncCloudData = useCallback(
    async ({ shopId = null, days = 'all', forceRefresh = false } = {}) => {
      setCloudState((prev) => ({ ...prev, loading: true, error: null, days }));
      try {
        const bundle = await fetchAllCloudData({ shopId, days, forceRefresh });

        const hasAnyRealData =
          Boolean(bundle.summary) ||
          Boolean(bundle.globalDiagnostics) ||
          bundle.events.length > 0 ||
          bundle.faults.length > 0;

        if (!hasAnyRealData && bundle.warnings?.length > 0) {
          throw new Error(bundle.warnings[0]);
        }

        const imageByEventId = new Map();
        bundle.images.forEach((img) => {
          if (img.event_id && img.image_url) {
            imageByEventId.set(img.event_id, img.image_url);
          }
        });

        const shopIds = bundle.shops.length > 0 ? bundle.shops : SHOP_DIRECTORY.map((s) => s.shop_id);
        const byShop = bundle.summary?.by_shop || {};

        const mergedShops = shopIds.map((sid) => {
          const meta = SHOP_DIRECTORY.find((s) => s.shop_id === sid) || {
            shop_id: sid,
            name: `GroBot Store ${sid}`,
            owner: `${sid} Owner`,
            area: 'Retail Store',
          };
          const shopEventsSubset = bundle.events.filter((e) => e.shop_id === sid);
          const pirCount = shopEventsSubset.filter((e) => e.trigger_source === 'PIR').length;
          const camCount = shopEventsSubset.filter((e) => e.trigger_source !== 'PIR').length;

          return {
            ...meta,
            confirmedTotal: byShop[sid] ?? shopEventsSubset.length,
            pirCount,
            patrolCount: camCount,
            lastHeartbeat: 'Live AWS Sync',
            devices: buildDeviceListForShop(sid, bundle.deviceHealth, bundle.faults),
          };
        });

        const mappedEvents = bundle.events.map((ev) => {
          const triggerSrc = ev.trigger_source === 'PIR' ? 'PIR' : 'CAMERA_PATROL';
          const rawLoc = ev.zone_name || ev.location || '';
          const friendlyLoc =
            rawLoc === 'CAMERA_PATROL' || !rawLoc
              ? 'General Store Aisle'
              : rawLoc;
          const localOverride = reviewOverrides[ev.event_id];
          return {
            event_id: ev.event_id,
            event_key: `confirmed#${ev.event_id}`,
            shop_id: ev.shop_id,
            camera_id: ev.camera_id || 'CAM-01',
            pir_device_id: ev.pir_device_id || null,
            gpio_value: triggerSrc === 'PIR' ? 1 : 0,
            trigger_source: triggerSrc,
            location: friendlyLoc,
            status: ev.status || 'PEST_DETECTED',
            pest_type: ev.pest_type ? String(ev.pest_type).toUpperCase() : null,
            confidence: typeof ev.confidence === 'number' ? ev.confidence : 0.9,
            observed_at: ev.observed_at,
            camera_capture_time: ev.observed_at,
            response_time_sec: ev.response_time_sec ?? 0,
            image_key: `confirmed/${ev.shop_id}/${ev.event_id}.jpg`,
            image_url: imageByEventId.get(ev.event_id) || null,
            detection_mode: ev.detection_mode || 'CLOUD',
            review_status: localOverride || 'New',
          };
        });

        const mappedFaults = bundle.faults.map((f) => {
          const base = mapCloudFaultToTicket(f, mergedShops);
          const ov = ticketOverrides[base.ticket_id];
          return ov ? { ...base, ...ov } : base;
        });

        const liveLogs = [
          ...bundle.faults.map((f, idx) => ({
            id: `FLT-LOG-${idx}`,
            time: f.last_seen ? new Date(f.last_seen).toTimeString().slice(0, 8) : 'Live',
            shop: f.shop_id,
            stage: 'Service Telemetry',
            outcome: String(f.status).toUpperCase() === 'OPEN' ? 'FAULT' : 'SAVED',
            detail: `${f.ticket_key} (${f.occurrence_count || 1} occurrences)`,
          })),
          ...mappedEvents.slice(0, 12).map((ev, idx) => ({
            id: `EV-LOG-${idx}`,
            time: ev.observed_at ? new Date(ev.observed_at).toTimeString().slice(0, 8) : 'Live',
            shop: ev.shop_id,
            stage: ev.trigger_source === 'PIR' ? `Area Detector (${ev.pir_device_id})` : 'Camera Patrol',
            outcome: 'SAVED',
            detail: `${ev.event_id} · ${ev.pest_type || ev.status} (${Math.round(ev.confidence * 100)}%)`,
          })),
        ];

        setShops(mergedShops);
        setEvents(mappedEvents);
        setTickets(mappedFaults);
        setLogs(liveLogs);
        setCloudState({
          loading: false,
          error: null,
          lastSyncedAt: new Date().toLocaleTimeString('en-IN'),
          days,
          totalEvents: bundle.summary?.confirmed_events ?? bundle.eventsTotal,
          summary: bundle.summary,
          globalDiagnostics: bundle.globalDiagnostics,
          shopDiagnostics: bundle.shopDiagnostics,
          deviceHealth: bundle.deviceHealth,
        });
      } catch (err) {
        setCloudState((prev) => ({
          ...prev,
          loading: false,
          error: err?.message || 'Failed to sync with AWS cloud API.',
        }));
      }
    },
    [reviewOverrides, ticketOverrides]
  );

  const ensureEventImage = useCallback(async (ev) => {
    if (!ev || ev.image_url) return ev;
    try {
      const imgs = await fetchShopImages(ev.shop_id, 50);
      const map = new Map(imgs.map((i) => [i.event_id, i.image_url]));
      if (map.size > 0) {
        setEvents((prev) =>
          prev.map((item) =>
            map.has(item.event_id) ? { ...item, image_url: map.get(item.event_id) } : item
          )
        );
      }
      return map.has(ev.event_id) ? { ...ev, image_url: map.get(ev.event_id) } : ev;
    } catch {
      return ev;
    }
  }, []);

  const preloadShopImages = useCallback(async (shopId) => {
    if (!shopId || shopId === 'ALL') return;
    try {
      const imgs = await fetchShopImages(shopId, 30);
      const map = new Map(imgs.map((i) => [i.event_id, i.image_url]));
      if (map.size > 0) {
        setEvents((prev) =>
          prev.map((item) =>
            map.has(item.event_id) ? { ...item, image_url: map.get(item.event_id) } : item
          )
        );
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    syncCloudData({ shopId: null, days: 'all' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const login = async ({ role, name, shopId }) => {
    const chosenShop = shopId || 'SHOP-001';
    setUser({
      role,
      name,
      shopId: chosenShop,
      mode: 'cloud',
    });
    await syncCloudData({
      shopId: role === 'shopkeeper' ? chosenShop : null,
      days: cloudState.days || 'all',
    });
  };

  const loginWithAwsCredentials = async ({ username, password }) => {
    const me = await awsSessionLogin(username, password);
    const rawRole = String(me?.role || '').toLowerCase();
    const role = rawRole.includes('admin')
      ? 'admin'
      : rawRole.includes('tech')
        ? 'technician'
        : 'shopkeeper';
    const shopId = me?.shop_id || (Array.isArray(me?.shop_ids) && me.shop_ids[0]) || 'SHOP-001';
    setUser({ role, name: me?.username || username, shopId, mode: 'cloud' });
    await syncCloudData({ shopId: role === 'shopkeeper' ? shopId : null, days: 'all' });
  };

  const logout = () => {
    awsSessionLogout();
    setUser(null);
  };

  const resetLocalOverrides = () => {
    localStorage.removeItem(REVIEW_STORAGE_KEY);
    localStorage.removeItem(TICKET_STORAGE_KEY);
    setReviewOverrides({});
    setTicketOverrides({});
    syncCloudData({
      shopId: user?.role === 'shopkeeper' ? user.shopId : null,
      days: cloudState.days || 'all',
      forceRefresh: true,
    });
  };

  const updateEventReview = (eventId, reviewStatus) => {
    setReviewOverrides((prev) => ({ ...prev, [eventId]: reviewStatus }));
    setEvents((prev) =>
      prev.map((ev) => (ev.event_id === eventId ? { ...ev, review_status: reviewStatus } : ev))
    );
  };

  const toggleTicketDiagnostic = (ticketId, diagId) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.ticket_id !== ticketId) return t;
        const nextDiags = t.diagnostics.map((d) =>
          d.id === diagId ? { ...d, passed: !d.passed } : d
        );
        setTicketOverrides((o) => ({
          ...o,
          [ticketId]: { ...(o[ticketId] || {}), diagnostics: nextDiags },
        }));
        return { ...t, diagnostics: nextDiags };
      })
    );
  };

  const updateTicketStatus = (ticketId, nextStatus, resolutionNote) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.ticket_id !== ticketId) return t;
        const patch = {
          status: nextStatus,
          notes: resolutionNote || t.notes,
          blocks_observations: nextStatus === 'Resolved & Verified' ? false : t.blocks_observations,
        };
        setTicketOverrides((o) => ({
          ...o,
          [ticketId]: { ...(o[ticketId] || {}), ...patch },
        }));
        if (nextStatus === 'Resolved & Verified') {
          setShops((prevShops) =>
            prevShops.map((s) =>
              s.shop_id === t.shop_id
                ? {
                    ...s,
                    devices: s.devices.map((d) =>
                      d.id === t.device_id ? { ...d, status: 'Healthy', lastCheck: 'Verified just now' } : d
                    ),
                  }
                : s
            )
          );
        }
        return { ...t, ...patch };
      })
    );
  };

  const createFaultTicket = ({ shop_id, device_id, component, severity, title, description }) => {
    const shopObj = shops.find((s) => s.shop_id === shop_id);
    const unitMeta = STORE_MONITORING_UNITS.find((u) => u.id === device_id);
    const newTicket = {
      ticket_id: `TKT-LOCAL-${Math.floor(100 + Math.random() * 899)}`,
      shop_id,
      shop_name: shopObj ? shopObj.name : shop_id,
      device_id,
      formal_unit_name: unitMeta?.formalName || 'Store Monitoring Unit',
      formal_area: unitMeta?.location || 'Store Floor',
      component,
      pin_interface: 'Store Service Request',
      severity,
      status: 'Open',
      title,
      description,
      reported_at: new Date().toLocaleString('en-IN'),
      assigned_to: 'Karthik Rao (Tech-01)',
      blocks_observations: severity === 'Critical' || severity === 'High',
      diagnostics: [
        { id: 'd1', label: `Inspect ${device_id} power & wiring`, passed: false },
        { id: 'd2', label: `Run live ${device_id} test check`, passed: false },
        { id: 'd3', label: 'Confirm clean readings in cloud', passed: false },
      ],
      notes: 'Service request submitted by shopkeeper.',
    };
    setTickets((prev) => [newTicket, ...prev]);
    setShops((prev) =>
      prev.map((s) =>
        s.shop_id === shop_id
          ? {
              ...s,
              devices: s.devices.map((d) =>
                d.id === device_id ? { ...d, status: 'Fault', lastCheck: 'Technician notified' } : d
              ),
            }
          : s
      )
    );
  };

  const downloadCsvReport = (shopId) => {
    const rows = events.filter((e) => !shopId || e.shop_id === shopId);
    const header = 'observed_at,shop_id,event_id,status,pest_type,location,confidence,review_status';
    const lines = rows.map((r) =>
      [
        r.observed_at,
        r.shop_id,
        r.event_id,
        r.status,
        r.pest_type || '',
        `"${(r.location || '').replace(/"/g, '""')}"`,
        r.confidence,
        r.review_status,
      ].join(',')
    );
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grobot-${shopId || 'all'}-pest-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <GrobotContext.Provider
      value={{
        user,
        cloudState,
        syncCloudData,
        ensureEventImage,
        preloadShopImages,
        login,
        loginWithAwsCredentials,
        logout,
        resetDemoData: resetLocalOverrides,
        downloadCsvReport,
        shops,
        events,
        tickets,
        logs,
        updateEventReview,
        toggleTicketDiagnostic,
        updateTicketStatus,
        createFaultTicket,
      }}
    >
      {children}
    </GrobotContext.Provider>
  );
}

export function useGrobot() {
  const ctx = useContext(GrobotContext);
  if (!ctx) throw new Error('useGrobot must be used inside GrobotProvider');
  return ctx;
}
