import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Bell,
  ShieldCheck,
  CheckCircle2,
  Eye,
  PlusCircle,
  Download,
  Bug,
  MapPin,
  ArrowRight,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import AppShell from '../components/AppShell';
import NightVisionSnapshot from '../components/NightVisionSnapshot';
import { useGrobot } from '../context/GrobotContext';
import { PEST_META, STORE_MONITORING_UNITS } from '../data/mockGrobotData';

function formatFriendlyTime(iso) {
  if (!iso) return 'Recent';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function shortAreaName(location) {
  if (!location) return 'Store Floor';
  return location.split(' – ')[0];
}

export default function ShopkeeperPortal() {
  const {
    user,
    cloudState,
    syncCloudData,
    ensureEventImage,
    login,
    shops,
    events,
    tickets,
    updateEventReview,
    createFaultTicket,
    downloadCsvReport,
  } = useGrobot();

  const [activeTab, setActiveTab] = useState('overview');
  const [dateRange, setDateRange] = useState(cloudState.days || 'all');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventFilter, setEventFilter] = useState('All');
  const [faultModalOpen, setFaultModalOpen] = useState(false);
  const [faultForm, setFaultForm] = useState({
    device_id: 'CAM-01',
    severity: 'High',
    title: '',
    description: '',
  });

  const currentShop = shops.find((s) => s.shop_id === user.shopId) || shops[0];

  const shopEvents = useMemo(
    () => events.filter((e) => e.shop_id === currentShop.shop_id),
    [events, currentShop.shop_id]
  );

  // Prioritize events that have actual S3 photographs for the gallery
  const galleryEvents = useMemo(() => {
    const withUrl = shopEvents.filter((e) => e.image_url);
    return (withUrl.length > 0 ? withUrl : shopEvents).slice(0, 4);
  }, [shopEvents]);

  const activeShopServiceTickets = useMemo(
    () =>
      tickets.filter(
        (t) => t.shop_id === currentShop.shop_id && t.status !== 'Resolved & Verified'
      ),
    [tickets, currentShop.shop_id]
  );

  const unreadNotifications = shopEvents.filter(
    (e) => e.status === 'PEST_DETECTED' && e.review_status === 'New'
  );
  const totalConfirmedStore =
    cloudState.shopDiagnostics?.confirmed_events ?? currentShop.confirmedTotal;

  // Real daily confirmed trend from AWS /api/diagnostics
  const pestTrendData = useMemo(() => {
    const daily = cloudState.shopDiagnostics?.daily_confirmed || [];
    if (daily.length === 0) return [];
    const slice = dateRange === '7' ? daily.slice(-7) : daily.slice(-14);
    return slice.map((d) => ({
      date: d.date?.slice(5) || d.date,
      detections: d.count,
    }));
  }, [cloudState.shopDiagnostics, dateRange]);

  // Real species counts from AWS /api/diagnostics
  const speciesCounts = useMemo(() => {
    const byPest = cloudState.shopDiagnostics?.by_pest || {};
    return Object.entries(PEST_META).map(([key, meta]) => ({
      key,
      ...meta,
      count: byPest[key] ?? shopEvents.filter((e) => e.pest_type === key).length,
    }));
  }, [cloudState.shopDiagnostics, shopEvents]);

  // Store area breakdown from real DB records
  const areaBreakdown = useMemo(() => {
    const counts = new Map();
    shopEvents.forEach((ev) => {
      if (ev.status === 'PEST_DETECTED' && ev.location) {
        const key = shortAreaName(ev.location);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .map(([area, count]) => ({ area, count }))
      .sort((a, b) => b.count - a.count);
  }, [shopEvents]);

  const topAffectedArea = areaBreakdown[0]?.area || 'Storage Room';

  const filteredEvents = shopEvents.filter((ev) =>
    eventFilter === 'All' ? true : ev.review_status === eventFilter
  );

  const navItems = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'notifications', label: 'Pest Notifications', icon: Bell, badge: unreadNotifications.length },
    { id: 'units', label: 'Store Units', icon: ShieldCheck, badge: activeShopServiceTickets.length },
  ];

  const handleOpenEventPhoto = async (ev) => {
    setSelectedEvent(ev);
    const enriched = await ensureEventImage(ev);
    if (enriched?.image_url) {
      setSelectedEvent(enriched);
    }
  };

  const handleStoreChange = (nextShopId) => {
    const s = shops.find((x) => x.shop_id === nextShopId);
    login({ role: 'shopkeeper', name: s?.owner || user.name, shopId: nextShopId });
  };

  const handleDateRangeChange = (nextDays) => {
    setDateRange(nextDays);
    syncCloudData({ shopId: currentShop.shop_id, days: nextDays });
  };

  const handleReportIssue = (e) => {
    e.preventDefault();
    const unitObj = STORE_MONITORING_UNITS.find((u) => u.id === faultForm.device_id);
    createFaultTicket({
      shop_id: currentShop.shop_id,
      device_id: faultForm.device_id,
      component: unitObj ? unitObj.formalName : 'Store Unit',
      severity: faultForm.severity,
      title: faultForm.title.trim() || `Check requested for ${unitObj?.formalName || 'Store Unit'}`,
      description:
        faultForm.description.trim() ||
        'Submitted by shop owner from Store Dashboard.',
    });
    setFaultModalOpen(false);
    setFaultForm({ device_id: 'CAM-01', severity: 'High', title: '', description: '' });
  };

  const topbarRight = (
    <>
      <select
        aria-label="Store"
        className="select-input"
        value={currentShop.shop_id}
        onChange={(e) => handleStoreChange(e.target.value)}
      >
        {shops.map((s) => (
          <option key={s.shop_id} value={s.shop_id}>
            {s.shop_id} · {s.name}
          </option>
        ))}
      </select>

      <select
        aria-label="Time Period"
        className="select-input"
        value={dateRange}
        onChange={(e) => handleDateRangeChange(e.target.value)}
      >
        <option value="7">Last 7 Days</option>
        <option value="30">Last 30 Days</option>
        <option value="90">Last 90 Days</option>
        <option value="all">All Records</option>
      </select>

      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => syncCloudData({ shopId: currentShop.shop_id, days: dateRange, forceRefresh: true })}
        disabled={cloudState.loading}
      >
        <RefreshCw size={14} />
        {cloudState.loading ? 'Refreshing...' : 'Refresh'}
      </button>
    </>
  );

  return (
    <AppShell
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      title="Dashboard"
      subtitle={`Welcome, ${user?.name} — Pest detection summary for ${currentShop.name}`}
      topbarRight={topbarRight}
    >
      {/* Calm, Non-Technical Service Notice when Technician Visit is Scheduled */}
      {activeShopServiceTickets.length > 0 && (
        <div className="fault-banner">
          <div className="fault-banner-left">
            <div className="fault-banner-icon">
              <Wrench size={20} />
            </div>
            <div>
              <h3>
                Technician Service Scheduled ({activeShopServiceTickets[0].formal_unit_name})
              </h3>
              <p>
                A technician has been notified to inspect the{' '}
                <strong>{activeShopServiceTickets[0].formal_area}</strong> unit. Pest
                notifications from that specific unit are paused until the check is completed.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setActiveTab('units')}
          >
            View Status
          </button>
        </div>
      )}

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'overview' && (
        <>
          <div className="grid-4">
            <div className="stat-card clickable" onClick={() => setActiveTab('notifications')}>
              <div className="stat-card-row">
                <div className="stat-icon-box red">
                  <Bell size={22} />
                </div>
                <div>
                  <div className="stat-num">{unreadNotifications.length}</div>
                  <div className="stat-label">New Notifications</div>
                </div>
              </div>
              <div className="stat-delta" style={{ color: unreadNotifications.length > 0 ? 'var(--danger)' : 'var(--success)' }}>
                {unreadNotifications.length > 0 ? 'Tap to review captured photos' : '✓ All notifications reviewed'}
              </div>
            </div>

            <div className="stat-card clickable" onClick={() => setActiveTab('notifications')}>
              <div className="stat-card-row">
                <div className="stat-icon-box blue">
                  <Bug size={22} />
                </div>
                <div>
                  <div className="stat-num">{totalConfirmedStore}</div>
                  <div className="stat-label">Total Pest Detections</div>
                </div>
              </div>
              <div className="stat-delta" style={{ color: 'var(--text-secondary)' }}>
                Confirmed across {currentShop.shop_id}
              </div>
            </div>

            <div className="stat-card clickable" onClick={() => setActiveTab('notifications')}>
              <div className="stat-card-row">
                <div className="stat-icon-box amber">
                  <MapPin size={22} />
                </div>
                <div>
                  <div className="stat-num" style={{ fontSize: '20px', lineHeight: 1.2 }}>
                    {topAffectedArea}
                  </div>
                  <div className="stat-label">Most Affected Area</div>
                </div>
              </div>
              <div className="stat-delta" style={{ color: 'var(--warning)' }}>
                Highest pest detection area
              </div>
            </div>

            <div className="stat-card clickable" onClick={() => setActiveTab('units')}>
              <div className="stat-card-row">
                <div className="stat-icon-box green">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <div className="stat-num" style={{ fontSize: '20px', lineHeight: 1.2 }}>
                    {activeShopServiceTickets.length === 0
                      ? 'All Working'
                      : `${activeShopServiceTickets.length} Check Sent`}
                  </div>
                  <div className="stat-label">Store Units Status</div>
                </div>
              </div>
              <div className="stat-delta" style={{ color: activeShopServiceTickets.length === 0 ? 'var(--success)' : 'var(--danger)' }}>
                {activeShopServiceTickets.length === 0
                  ? '✓ All 5 store units working'
                  : 'Technician notified for inspection'}
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Pest Detection Activity</div>
                  <div className="card-desc">Pest detections recorded in your store</div>
                </div>
                <button type="button" className="btn-link" onClick={() => setActiveTab('notifications')}>
                  View History <ArrowRight size={14} />
                </button>
              </div>
              <div style={{ width: '100%', height: 235 }}>
                <ResponsiveContainer>
                  <LineChart data={pestTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e6ece9" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="detections"
                      name="Pest Detections"
                      stroke="#0f4630"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Pests Spotted by Type</div>
                  <div className="card-desc">Breakdown of animals identified by the store camera</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: '10px', marginTop: '8px' }}>
                {speciesCounts.map((sp) => (
                  <div
                    key={sp.key}
                    style={{
                      padding: '14px 10px',
                      borderRadius: '12px',
                      background: sp.bg,
                      border: '1px solid var(--border-light)',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '28px' }}>{sp.emoji}</div>
                    <div style={{ fontSize: '24px', fontWeight: 800, color: sp.color, marginTop: '4px' }}>
                      {sp.count}
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      {sp.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Notifications + Quick Actions */}
          <div className="grid-split">
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Recent Pest Notifications</div>
                  <div className="card-desc">Tap any thumbnail to see the full captured photograph</div>
                </div>
                <button type="button" className="btn-link" onClick={() => setActiveTab('notifications')}>
                  View All <ArrowRight size={14} />
                </button>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Store Area</th>
                      <th>Pest Found</th>
                      <th>Status</th>
                      <th>Photo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shopEvents.slice(0, 6).map((ev) => {
                      const sp = ev.pest_type ? PEST_META[ev.pest_type] : null;
                      return (
                        <tr key={ev.event_id}>
                          <td style={{ whiteSpace: 'nowrap', fontSize: '13px' }}>
                            {formatFriendlyTime(ev.observed_at)}
                          </td>
                          <td style={{ fontWeight: 600 }}>{shortAreaName(ev.location)}</td>
                          <td>
                            {sp ? (
                              <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <span>{sp.emoji}</span>
                                <span>{sp.label}</span>
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>Movement</span>
                            )}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                ev.review_status === 'New'
                                  ? 'badge-danger'
                                  : ev.review_status === 'Checked'
                                    ? 'badge-success'
                                    : 'badge-info'
                              }`}
                            >
                              {ev.review_status}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              onClick={() => handleOpenEventPhoto(ev)}
                              style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
                              title="Open captured photograph"
                            >
                              <NightVisionSnapshot event={ev} thumb />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Quick Actions</div>
                  <div className="card-desc">Shortcuts for checking your store</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <button type="button" className="quick-action-btn" onClick={() => setActiveTab('notifications')}>
                  <span className="quick-action-icon" style={{ background: '#e6f4ee', color: '#0f4630' }}>
                    <Eye size={18} />
                  </span>
                  <div>
                    <div>Review Pest Notifications</div>
                    <div style={{ fontSize: '12px', fontWeight: 400, color: 'var(--text-muted)' }}>
                      {unreadNotifications.length} waiting for your review
                    </div>
                  </div>
                </button>

                <button type="button" className="quick-action-btn" onClick={() => setActiveTab('units')}>
                  <span className="quick-action-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                    <ShieldCheck size={18} />
                  </span>
                  <div>
                    <div>Check Store Units</div>
                    <div style={{ fontSize: '12px', fontWeight: 400, color: 'var(--text-muted)' }}>
                      See status of your 5 area detectors &amp; camera
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="quick-action-btn"
                  onClick={() => downloadCsvReport(currentShop.shop_id)}
                >
                  <span className="quick-action-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
                    <Download size={18} />
                  </span>
                  <div>
                    <div>Download Report</div>
                    <div style={{ fontSize: '12px', fontWeight: 400, color: 'var(--text-muted)' }}>
                      Save a copy of your store records
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Latest Captured Photographs */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Latest Captured Pest Photos</div>
                <div className="card-desc">
                  Photos saved from your store camera — click any photo to enlarge
                </div>
              </div>
              <button type="button" className="btn-link" onClick={() => setActiveTab('notifications')}>
                See All Records <ArrowRight size={14} />
              </button>
            </div>
            <div className="grid-4">
              {galleryEvents.map((ev) => {
                const sp = ev.pest_type ? PEST_META[ev.pest_type] : null;
                return (
                  <div
                    key={`gallery-${ev.event_id}`}
                    onClick={() => handleOpenEventPhoto(ev)}
                    style={{
                      border: '1px solid var(--border-light)',
                      borderRadius: '12px',
                      padding: '10px',
                      cursor: 'pointer',
                      background: 'var(--bg-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <NightVisionSnapshot event={ev} compact />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13.5px' }}>
                      <strong>{sp ? `${sp.emoji} ${sp.label}` : 'Captured Photo'}</strong>
                      <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                        {Math.round((ev.confidence || 0.9) * 100)}% Match
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {shortAreaName(ev.location)} · {formatFriendlyTime(ev.observed_at)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* TAB 2: PEST NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <>
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Most Affected Store Areas</div>
                <div className="card-desc">Areas where pest activity was detected most often</div>
              </div>
            </div>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={areaBreakdown} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                  <YAxis dataKey="area" type="category" width={140} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Detections" fill="#0f4630" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">All Store Notifications ({filteredEvents.length})</div>
                <div className="card-desc">Mark notifications as Seen or Checked after inspecting the area</div>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {['All', 'New', 'Seen', 'Checked', 'False Notice'].map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`btn btn-sm ${eventFilter === status ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setEventFilter(status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Store Area</th>
                    <th>Pest Found</th>
                    <th>Photo</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.slice(0, 60).map((ev) => {
                    const sp = ev.pest_type ? PEST_META[ev.pest_type] : null;
                    return (
                      <tr key={ev.event_id}>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatFriendlyTime(ev.observed_at)}</td>
                        <td style={{ fontWeight: 600 }}>{ev.location}</td>
                        <td>
                          {sp ? (
                            <span style={{ fontWeight: 700 }}>{sp.emoji} {sp.label}</span>
                          ) : (
                            <span className="badge badge-neutral">Unclear Photo</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => handleOpenEventPhoto(ev)}
                            style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
                          >
                            <NightVisionSnapshot event={ev} thumb />
                          </button>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              ev.review_status === 'New'
                                ? 'badge-danger'
                                : ev.review_status === 'Checked'
                                  ? 'badge-success'
                                  : 'badge-info'
                            }`}
                          >
                            {ev.review_status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleOpenEventPhoto(ev)}
                            >
                              Photo
                            </button>
                            {ev.review_status === 'New' && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => updateEventReview(ev.event_id, 'Seen')}
                              >
                                Mark Seen
                              </button>
                            )}
                            {ev.review_status !== 'Checked' && (
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                onClick={() => updateEventReview(ev.event_id, 'Checked')}
                              >
                                Done
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 3: STORE UNITS */}
      {activeTab === 'units' && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Your Store Monitoring Units</div>
              <div className="card-desc">
                4 area detectors watch store corners and 1 overhead camera captures pest photographs
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => setFaultModalOpen(true)}>
              <PlusCircle size={15} />
              Request Technician Check
            </button>
          </div>

          <div className="grid-2">
            {STORE_MONITORING_UNITS.map((unit) => {
              const liveDev = currentShop.devices.find((d) => d.id === unit.id);
              const status = liveDev?.status || 'Healthy';
              return (
                <div
                  key={unit.id}
                  style={{
                    padding: '16px',
                    borderRadius: '12px',
                    border: `1.5px solid ${
                      status === 'Fault' ? 'var(--danger-border)' : 'var(--border-light)'
                    }`,
                    background: status === 'Fault' ? 'var(--danger-bg)' : 'var(--bg-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--grobot-emerald)' }}>
                      {unit.unitLabel} · {unit.location}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '15px', marginTop: '3px' }}>
                      {unit.formalName}
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      {unit.description}
                    </div>
                  </div>
                  <span className={`badge ${status === 'Healthy' ? 'badge-success' : 'badge-warning'}`}>
                    {status === 'Healthy' ? <CheckCircle2 size={13} /> : <Wrench size={13} />}
                    {status === 'Healthy' ? 'Working' : 'Technician Notified'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Photo Modal */}
      {selectedEvent && (
        <div className="modal-backdrop" onClick={() => setSelectedEvent(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div>
                <div className="card-title">
                  {selectedEvent.pest_type ? PEST_META[selectedEvent.pest_type]?.emoji : '📷'}{' '}
                  {selectedEvent.pest_type
                    ? `${PEST_META[selectedEvent.pest_type]?.label} Spotted`
                    : 'Store Photograph'}
                </div>
                <div className="card-desc">
                  {selectedEvent.location} · {formatFriendlyTime(selectedEvent.observed_at)}
                </div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedEvent(null)}>
                Close
              </button>
            </div>

            <NightVisionSnapshot event={selectedEvent} />

            <div style={{ display: 'flex', gap: '8px', marginTop: '16px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  updateEventReview(selectedEvent.event_id, 'Seen');
                  setSelectedEvent({ ...selectedEvent, review_status: 'Seen' });
                }}
              >
                Mark Seen
              </button>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => {
                  updateEventReview(selectedEvent.event_id, 'Checked');
                  setSelectedEvent({ ...selectedEvent, review_status: 'Checked' });
                }}
              >
                Mark Checked
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  updateEventReview(selectedEvent.event_id, 'False Notice');
                  setSelectedEvent({ ...selectedEvent, review_status: 'False Notice' });
                }}
              >
                False Notice
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Technician Check Modal */}
      {faultModalOpen && (
        <div className="modal-backdrop" onClick={() => setFaultModalOpen(false)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleReportIssue}>
            <div className="card-header">
              <div>
                <div className="card-title">Request a Technician Visit</div>
                <div className="card-desc">Notify our support team to check a unit in your store</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Store Area / Unit
                </label>
                <select
                  className="select-input"
                  style={{ width: '100%' }}
                  value={faultForm.device_id}
                  onChange={(e) => setFaultForm({ ...faultForm, device_id: e.target.value })}
                >
                  {STORE_MONITORING_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.formalName} — {u.location}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  What needs attention?
                </label>
                <input
                  className="text-input"
                  style={{ width: '100%' }}
                  placeholder="e.g., Unit light is off or shelf area seems blocked"
                  value={faultForm.title}
                  onChange={(e) => setFaultForm({ ...faultForm, title: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Additional Details (optional)
                </label>
                <textarea
                  className="text-input"
                  rows={3}
                  style={{ width: '100%', resize: 'vertical' }}
                  placeholder="Any helpful note for the technician..."
                  value={faultForm.description}
                  onChange={(e) => setFaultForm({ ...faultForm, description: e.target.value })}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setFaultModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Send Request
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
