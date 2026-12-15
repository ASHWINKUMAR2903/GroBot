import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  History,
  Cpu,
  CheckCircle2,
  Eye,
  PlusCircle,
  Bell,
  Bug,
  MapPin,
  ArrowRight,
  RefreshCw,
  Wrench,
  ThermometerSnowflake,
  ShoppingBasket,
  Warehouse,
  DoorOpen,
  Camera,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  LabelList,
  Legend,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import AppShell from '../components/AppShell';
import NightVisionSnapshot from '../components/NightVisionSnapshot';
import { useGrobot } from '../context/GrobotContext';
import {
  PEST_META,
  STORE_MONITORING_UNITS,
  CONFIGURED_STORE_AREAS,
} from '../data/mockGrobotData';
import {
  formatIstDateTime,
  formatDayMonth,
  getReferenceAnchorMs,
  filterByPeriod,
  computeSightingsComparison,
  buildPestTrendsSeries,
  buildAffectedAreasData,
} from '../utils/shopAnalytics';

function WrappedAreaTick({ x, y, payload }) {
  const text = String(payload?.value || '');
  const words = text.split(' ');
  const lines = [];
  let current = '';
  words.forEach((w) => {
    if ((current + ' ' + w).trim().length > 12 && current) {
      lines.push(current);
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  });
  if (current) lines.push(current);

  return (
    <g transform={`translate(${x},${y})`}>
      {lines.slice(0, 3).map((line, idx) => (
        <text
          key={idx}
          x={0}
          y={12 + idx * 13}
          textAnchor="middle"
          fill="#1e293b"
          fontSize={11.5}
          fontWeight={600}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

function getEquipmentIcon(unitId) {
  if (unitId === 'PIR-01') return ThermometerSnowflake;
  if (unitId === 'PIR-02') return ShoppingBasket;
  if (unitId === 'PIR-03') return Warehouse;
  if (unitId === 'PIR-04') return DoorOpen;
  return Camera;
}

function getEquipmentBadgeStyle(status) {
  switch (status) {
    case 'Working':
      return { bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' };
    case 'Needs Repair':
      return { bg: '#fef2f2', color: '#dc2626', border: '#fecaca' };
    case 'Technician Assigned':
      return { bg: '#fff7ed', color: '#ea580c', border: '#fed7aa' };
    case 'Under Maintenance':
      return { bg: '#eff6ff', color: '#2563eb', border: '#bfdbfe' };
    default:
      return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  }
}

function getReviewBadgeClass(status) {
  if (status === 'Checked') return 'badge-success';
  if (status === 'New') return 'badge-danger';
  if (status === 'To Check') return 'badge-warning';
  return 'badge-neutral';
}

export default function ShopkeeperPortal() {
  const {
    user,
    cloudState,
    syncCloudData,
    ensureEventImage,
    shops,
    events,
    tickets,
    updateEventReview,
    createFaultTicket,
  } = useGrobot();

  const [activeTab, setActiveTab] = useState('overview');
  const [headerRange, setHeaderRange] = useState('all');

  // Independent homepage card/graph filters
  const [sightingsMode, setSightingsMode] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [areaPeriod, setAreaPeriod] = useState('all'); // 'today' | '7' | '30' | '90' | 'all'
  const [trendMode, setTrendMode] = useState('7d'); // 'today' | 'yesterday' | '7d' | '30d' | '12m' | 'all'
  const [breakdownPeriod, setBreakdownPeriod] = useState('all'); // 'today' | '7' | '30' | '90' | 'all'

  // Sighting History & Photo Gallery filters
  const [historyPestFilter, setHistoryPestFilter] = useState('ALL');
  const [historyAreaFilter, setHistoryAreaFilter] = useState('ALL');
  const [historyDateFilter, setHistoryDateFilter] = useState('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');
  const [galleryPestFilter, setGalleryPestFilter] = useState('ALL');
  const [galleryAreaFilter, setGalleryAreaFilter] = useState('ALL');
  const [galleryDateFilter, setGalleryDateFilter] = useState('all');

  // Modals
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [galleryModalList, setGalleryModalList] = useState(null);
  const [selectedEquipment, setSelectedEquipment] = useState(null);
  const [faultModalOpen, setFaultModalOpen] = useState(false);
  const [faultForm, setFaultForm] = useState({
    device_id: 'CAM-01',
    severity: 'High',
    title: '',
    description: '',
  });

  const currentShop = shops.find((s) => s.shop_id === user.shopId) || shops[0];
  const isInitialLoading = cloudState.loading && !cloudState.hasLoadedOnce;

  const shopAllEvents = useMemo(
    () => events.filter((e) => e.shop_id === currentShop.shop_id),
    [events, currentShop.shop_id]
  );

  // Exclude faulty-period observations from verified active sightings while keeping historical records
  const verifiedPestSightings = useMemo(
    () =>
      shopAllEvents.filter(
        (e) => e.status === 'PEST_DETECTED' && !e.suppressed_by_fault
      ),
    [shopAllEvents]
  );

  // Separate No-Pest records so they are never mixed into Pest Sightings
  const noPestRecords = useMemo(
    () => shopAllEvents.filter((e) => e.status !== 'PEST_DETECTED'),
    [shopAllEvents]
  );

  const anchorMs = useMemo(() => getReferenceAnchorMs(shopAllEvents), [shopAllEvents]);

  const headerFilteredPestSightings = useMemo(
    () => filterByPeriod(verifiedPestSightings, headerRange, anchorMs),
    [verifiedPestSightings, headerRange, anchorMs]
  );

  const needsCheckingCount = useMemo(
    () =>
      headerFilteredPestSightings.filter(
        (e) => e.review_status === 'New' || e.review_status === 'To Check'
      ).length,
    [headerFilteredPestSightings]
  );

  const activeShopFaults = useMemo(
    () =>
      tickets.filter(
        (t) => t.shop_id === currentShop.shop_id && t.status !== 'Resolved & Verified'
      ),
    [tickets, currentShop.shop_id]
  );

  const workingDevicesCount = currentShop.devices.filter((d) => d.status === 'Working').length;
  const hasAnyUnavailable = currentShop.devices.some((d) => d.status === 'Status Unavailable');

  const sightingsComparison = useMemo(
    () => computeSightingsComparison(verifiedPestSightings, sightingsMode, anchorMs),
    [verifiedPestSightings, sightingsMode, anchorMs]
  );

  const affectedAreasData = useMemo(
    () =>
      buildAffectedAreasData(
        verifiedPestSightings,
        areaPeriod === 'all' ? headerRange : areaPeriod,
        anchorMs,
        cloudState.hasLoadedOnce
      ),
    [verifiedPestSightings, areaPeriod, headerRange, anchorMs, cloudState.hasLoadedOnce]
  );

  const topAffectedArea = useMemo(() => {
    if (!cloudState.hasLoadedOnce) return null;
    const top = affectedAreasData[0];
    return top && top.count > 0 ? top.area : 'No sightings';
  }, [affectedAreasData, cloudState.hasLoadedOnce]);

  const pestTrendsData = useMemo(
    () => buildPestTrendsSeries(verifiedPestSightings, shopAllEvents, trendMode, anchorMs),
    [verifiedPestSightings, shopAllEvents, trendMode, anchorMs]
  );

  const pestBreakdownCards = useMemo(() => {
    const effectivePeriod = breakdownPeriod === 'all' ? headerRange : breakdownPeriod;
    const filtered = filterByPeriod(verifiedPestSightings, effectivePeriod, anchorMs);
    const counts = { RAT: 0, COCKROACH: 0, LIZARD: 0, SNAKE: 0, CAT: 0, OTHER: 0 };

    filtered.forEach((ev) => {
      if (ev.pest_type && counts[ev.pest_type] !== undefined) {
        counts[ev.pest_type] += 1;
      } else {
        counts.OTHER += 1;
      }
    });

    const maxCount = Math.max(...Object.values(counts));
    return Object.entries(PEST_META).map(([key, meta]) => ({
      key,
      ...meta,
      count: counts[key],
      isHighest: maxCount > 0 && counts[key] === maxCount,
    }));
  }, [verifiedPestSightings, breakdownPeriod, headerRange, anchorMs]);

  const topSpottedPest = useMemo(() => {
    const withCount = [...pestBreakdownCards].sort((a, b) => b.count - a.count);
    return withCount[0] && withCount[0].count > 0 ? withCount[0] : null;
  }, [pestBreakdownCards]);

  const pestFreeAreas = useMemo(
    () => affectedAreasData.filter((a) => a.count === 0),
    [affectedAreasData]
  );

  const safeDaysSummary = useMemo(() => {
    const monitoredZeroDays = pestTrendsData.filter((pt) => pt.current === 0).length;
    return {
      monitoredZeroDays,
      totalBuckets: pestTrendsData.length,
    };
  }, [pestTrendsData]);

  // No-Pest Detected green statistics chart series
  const noPestChartData = useMemo(() => {
    const dailyMap = new Map();
    noPestRecords.forEach((ev) => {
      const iso = ev.observed_at ? ev.observed_at.slice(0, 10) : null;
      if (!iso) return;
      dailyMap.set(iso, (dailyMap.get(iso) || 0) + 1);
    });
    return Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7)
      .map(([dateStr, count]) => ({
        date: formatDayMonth(dateStr),
        clearChecks: count,
      }));
  }, [noPestRecords]);

  // Recent 5 sightings on homepage
  const recentFiveSightings = useMemo(
    () => headerFilteredPestSightings.slice(0, 5),
    [headerFilteredPestSightings]
  );

  // Filtered Sighting History
  const filteredSightingHistory = useMemo(() => {
    const byDate = filterByPeriod(verifiedPestSightings, historyDateFilter, anchorMs);
    return byDate.filter((ev) => {
      if (historyPestFilter !== 'ALL' && ev.pest_type !== historyPestFilter) return false;
      if (historyAreaFilter !== 'ALL' && ev.normalized_area !== historyAreaFilter) return false;
      if (historyStatusFilter === 'NEEDS_CHECK') {
        return ev.review_status === 'New' || ev.review_status === 'To Check';
      }
      if (historyStatusFilter !== 'ALL' && ev.review_status !== historyStatusFilter) return false;
      return true;
    });
  }, [
    verifiedPestSightings,
    historyDateFilter,
    historyPestFilter,
    historyAreaFilter,
    historyStatusFilter,
    anchorMs,
  ]);

  // Filtered Pest Photo Gallery (inside Sighting History page)
  const filteredGalleryPhotos = useMemo(() => {
    const withPhotos = verifiedPestSightings.filter((ev) => Boolean(ev.image_url));
    const byDate = filterByPeriod(withPhotos, galleryDateFilter, anchorMs);
    return byDate.filter((ev) => {
      if (galleryPestFilter !== 'ALL' && ev.pest_type !== galleryPestFilter) return false;
      if (galleryAreaFilter !== 'ALL' && ev.normalized_area !== galleryAreaFilter) return false;
      return true;
    });
  }, [verifiedPestSightings, galleryDateFilter, galleryPestFilter, galleryAreaFilter, anchorMs]);

  const jumpToSightings = ({ pest = 'ALL', area = 'ALL', date = 'all', status = 'ALL' } = {}) => {
    setHistoryPestFilter(pest);
    setHistoryAreaFilter(area);
    setHistoryDateFilter(date);
    setHistoryStatusFilter(status);
    setActiveTab('sightings');
  };

  const handleOpenSightingModal = async (ev, listForNav = null) => {
    setGalleryModalList(listForNav);
    setSelectedEvent(ev);
    const enriched = await ensureEventImage(ev);
    if (enriched?.image_url) {
      setSelectedEvent(enriched);
    }
  };

  const handleHeaderRangeChange = (next) => {
    setHeaderRange(next);
    const apiDays = next === 'today' || next === '7' ? '7' : next === '30' ? '30' : next === '90' ? '90' : 'all';
    syncCloudData({ shopId: currentShop.shop_id, days: apiDays });
  };

  const handleReportIssue = (e) => {
    e.preventDefault();
    const unitObj = STORE_MONITORING_UNITS.find((u) => u.id === faultForm.device_id);
    createFaultTicket({
      shop_id: currentShop.shop_id,
      device_id: faultForm.device_id,
      component: unitObj ? unitObj.formalName : 'Store Unit',
      severity: faultForm.severity,
      title: faultForm.title.trim() || `Issue reported on ${unitObj?.formalName || 'Equipment'}`,
      description: faultForm.description.trim() || 'Requested technician inspection.',
    });
    setFaultModalOpen(false);
    setFaultForm({ device_id: 'CAM-01', severity: 'High', title: '', description: '' });
  };

  const navItems = [
    { id: 'overview', label: 'My Shop', icon: LayoutDashboard },
    { id: 'sightings', label: 'Sighting History', icon: History, badge: needsCheckingCount },
    { id: 'equipment', label: 'Equipment Status', icon: Cpu, badge: activeShopFaults.length },
  ];

  // Single store account: store name shown once in header subtitle; keep only time-period dropdown here
  const topbarRight = (
    <select
      aria-label="Time Period"
      className="select-input"
      value={headerRange}
      onChange={(e) => handleHeaderRangeChange(e.target.value)}
    >
      <option value="today">Today</option>
      <option value="7">Last 7 Days</option>
      <option value="30">Last 30 Days</option>
      <option value="90">Last 90 Days</option>
      <option value="all">All Time</option>
    </select>
  );

  // Modal prev/next navigation helper
  const galleryIndex =
    galleryModalList && selectedEvent
      ? galleryModalList.findIndex((item) => item.event_id === selectedEvent.event_id)
      : -1;

  return (
    <AppShell
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      title={activeTab === 'overview' ? 'My Shop' : activeTab === 'sightings' ? 'Sighting History' : 'Equipment Status'}
      subtitle={currentShop.name}
      topbarRight={topbarRight}
      onRetrySync={() => syncCloudData({ shopId: currentShop.shop_id, days: 'all', forceRefresh: true })}
    >
      {/* INITIAL LOADING SKELETONS */}
      {isInitialLoading && (
        <>
          <div className="grid-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton-box" style={{ height: '124px' }} />
            ))}
          </div>
          <div className="skeleton-box" style={{ height: '310px' }} />
          <div className="grid-2">
            <div className="skeleton-box" style={{ height: '270px' }} />
            <div className="skeleton-box" style={{ height: '270px' }} />
          </div>
        </>
      )}

      {/* TAB 1: MY SHOP (FOCUSED ON PEST DETECTION, NO CLUTTER OR TECHNICAL JARGON) */}
      {!isInitialLoading && activeTab === 'overview' && (
        <>
          {/* 1. PEST DETECTION INTRO BANNER */}
          <div
            className="card"
            style={{
              background: 'linear-gradient(135deg, #f0fdf4 0%, #ffffff 70%)',
              borderColor: '#bbf7d0',
              padding: '18px 22px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '16px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#15803d',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    marginBottom: '4px',
                  }}
                >
                  <ShieldCheck size={15} />
                  Automated Store Pest Detection
                </div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Smart Store Pest Protection
                </div>
                <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  Cameras &amp; store area monitors watch for Rats, Cockroaches, Lizards, Snakes, and Cats so you know exactly which shelf needs cleaning.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => jumpToSightings()}
              >
                View All Sightings <ArrowRight size={14} />
              </button>
            </div>
          </div>

          {/* 2. THREE PEST SUMMARY CARDS */}
          <div className="grid-3">
            <div
              className="stat-card clickable"
              onClick={() => jumpToSightings({ date: sightingsComparison.windowPeriodKey })}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div className="stat-card-row">
                  <div className="stat-icon-box blue">
                    <Bug size={22} />
                  </div>
                  <div>
                    <div className="stat-num">{sightingsComparison.count}</div>
                    <div className="stat-label">Pest Sightings</div>
                  </div>
                </div>
                <select
                  aria-label="Sightings Comparison Window"
                  className="select-input"
                  style={{ padding: '4px 6px', fontSize: '11.5px' }}
                  value={sightingsMode}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setSightingsMode(e.target.value)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div
                  className="stat-delta"
                  style={{
                    color:
                      sightingsComparison.direction === 'up'
                        ? '#dc2626'
                        : sightingsComparison.direction === 'down'
                          ? '#16a34a'
                          : '#64748b',
                  }}
                >
                  {sightingsComparison.pctText}
                </div>
                <div style={{ width: '64px', height: '26px', flexShrink: 0 }}>
                  <ResponsiveContainer>
                    <LineChart data={sightingsComparison.sparkline}>
                      <Line
                        type="monotone"
                        dataKey="count"
                        stroke={
                          sightingsComparison.direction === 'up'
                            ? '#dc2626'
                            : sightingsComparison.direction === 'down'
                              ? '#16a34a'
                              : '#64748b'
                        }
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div
              className="stat-card clickable"
              onClick={() =>
                jumpToSightings({
                  area: topAffectedArea && topAffectedArea !== 'No sightings' ? topAffectedArea : 'ALL',
                })
              }
            >
              <div className="stat-card-row">
                <div className="stat-icon-box red">
                  <MapPin size={22} />
                </div>
                <div>
                  <div className="stat-num" style={{ fontSize: '20px', lineHeight: 1.2 }}>
                    {topAffectedArea || 'Unavailable'}
                  </div>
                  <div className="stat-label">Most Affected Area</div>
                </div>
              </div>
              <div className="stat-delta" style={{ color: 'var(--text-secondary)' }}>
                Tap to inspect sightings in this area
              </div>
            </div>

            <div
              className="stat-card clickable"
              onClick={() =>
                jumpToSightings({
                  pest: topSpottedPest ? topSpottedPest.key : 'ALL',
                })
              }
            >
              <div className="stat-card-row">
                <div className="stat-icon-box amber" style={{ fontSize: '22px' }}>
                  {topSpottedPest ? topSpottedPest.emoji : <Bug size={22} />}
                </div>
                <div>
                  <div className="stat-num" style={{ fontSize: '20px', lineHeight: 1.2 }}>
                    {topSpottedPest ? `${topSpottedPest.label} (${topSpottedPest.count})` : 'None yet'}
                  </div>
                  <div className="stat-label">Most Spotted Pest</div>
                </div>
              </div>
              <div className="stat-delta" style={{ color: 'var(--text-secondary)' }}>
                Tap to view sightings by pest type
              </div>
            </div>
          </div>

          {/* EQUIPMENT CHECK NOTICE (Short & non-technical, above Most Affected Areas) */}
          {activeShopFaults.length > 0 && (
            <div className="fault-banner">
              <div className="fault-banner-left">
                <div className="fault-banner-icon">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3>
                    {activeShopFaults[0].formal_area} monitor needs a repair check
                  </h3>
                  <p>
                    Technician notified automatically ·{' '}
                    <span className="badge badge-warning">
                      {activeShopFaults[0].status === 'Open'
                        ? 'Needs Repair'
                        : activeShopFaults[0].status === 'Investigating'
                          ? 'Technician Assigned'
                          : 'Being Fixed'}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setActiveTab('equipment')}
              >
                View Equipment
              </button>
            </div>
          )}

          {/* 3. MOST AFFECTED AREAS GRAPH (Vertical Bar Chart, Sorted High->Low, Priority Colors) */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Most Affected Areas</div>
              </div>
              <select
                aria-label="Affected Areas Time Filter"
                className="select-input"
                value={areaPeriod}
                onChange={(e) => setAreaPeriod(e.target.value)}
              >
                <option value="today">Today</option>
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
                <option value="90">Last 90 Days</option>
                <option value="all">All Time</option>
              </select>
            </div>
            <div style={{ width: '100%', height: 330 }}>
              <ResponsiveContainer>
                <BarChart
                  data={affectedAreasData}
                  margin={{ top: 24, right: 20, left: 26, bottom: 72 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" />
                  <XAxis
                    dataKey="area"
                    interval={0}
                    tick={<WrappedAreaTick />}
                    height={58}
                    label={{
                      value: 'Store Areas',
                      position: 'insideBottom',
                      offset: -22,
                      style: { textAnchor: 'middle' },
                      fontSize: 13,
                      fontWeight: 600,
                      fill: '#334155',
                    }}
                  />
                  <YAxis
                    width={54}
                    allowDecimals={false}
                    tick={{ fontSize: 12.5, fill: '#334155' }}
                    label={{
                      value: 'Number of Pest Sightings',
                      angle: -90,
                      position: 'insideLeft',
                      offset: -4,
                      style: { textAnchor: 'middle' },
                      fontSize: 13,
                      fontWeight: 600,
                      fill: '#334155',
                    }}
                  />
                  <Tooltip formatter={(val) => [`${val} sightings`, 'Pest Sightings']} />
                  <Bar
                    dataKey="count"
                    name="Pest Sightings"
                    radius={[6, 6, 0, 0]}
                    barSize={52}
                    style={{ cursor: 'pointer' }}
                    onClick={(barData) => {
                      if (barData?.area) {
                        jumpToSightings({
                          area: barData.area,
                          date: areaPeriod === 'all' ? headerRange : areaPeriod,
                        });
                      }
                    }}
                  >
                    {affectedAreasData.map((entry) => (
                      <Cell key={entry.area} fill={entry.fill} />
                    ))}
                    <LabelList
                      dataKey="count"
                      position="top"
                      style={{ fontSize: 13, fontWeight: 800, fill: '#0f172a' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4. RECENT SIGHTINGS (Latest 5 clickable cards) */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Recent Sightings</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => jumpToSightings()}
              >
                View All <ArrowRight size={14} />
              </button>
            </div>

            {recentFiveSightings.length === 0 ? (
              <p style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
                No pest sightings recorded for this period.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {recentFiveSightings.map((ev) => {
                  const sp = ev.pest_type ? PEST_META[ev.pest_type] : PEST_META.OTHER;
                  return (
                    <button
                      key={ev.event_id}
                      type="button"
                      className="sighting-card"
                      onClick={() => handleOpenSightingModal(ev, recentFiveSightings)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                        <NightVisionSnapshot event={ev} thumb />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span>
                              {sp.emoji} {sp.label}
                            </span>
                            <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>·</span>
                            <span>{ev.location}</span>
                            {ev.is_test_record && (
                              <span className="badge badge-sim">Test Record</span>
                            )}
                          </div>
                          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                            {formatIstDateTime(ev.observed_at)} IST
                            {ev.verified_product_damage ? ` · Possible affected product: ${ev.verified_product_damage}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className={`badge ${getReviewBadgeClass(ev.review_status)}`}>
                        {ev.review_status}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5. PEST ACTIVITY TRENDS WITH PERIOD COMPARISON */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Pest Activity Trends</div>
              </div>
              <select
                aria-label="Pest Activity Trends Period"
                className="select-input"
                value={trendMode}
                onChange={(e) => setTrendMode(e.target.value)}
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="12m">Last 12 Months</option>
                <option value="all">All Time</option>
              </select>
            </div>
            <div style={{ width: '100%', height: 310 }}>
              <ResponsiveContainer>
                <LineChart data={pestTrendsData} margin={{ top: 14, right: 20, left: 26, bottom: 38 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#334155' }}
                    interval={trendMode === 'today' || trendMode === 'yesterday' ? 2 : 0}
                    label={{
                      value: 'Time Period',
                      position: 'insideBottom',
                      offset: -20,
                      style: { textAnchor: 'middle' },
                      fontSize: 13,
                      fontWeight: 600,
                      fill: '#334155',
                    }}
                  />
                  <YAxis
                    width={54}
                    allowDecimals={false}
                    tick={{ fontSize: 12.5, fill: '#334155' }}
                    label={{
                      value: 'Number of Pest Sightings',
                      angle: -90,
                      position: 'insideLeft',
                      offset: -4,
                      style: { textAnchor: 'middle' },
                      fontSize: 13,
                      fontWeight: 600,
                      fill: '#334155',
                    }}
                  />
                  <Legend verticalAlign="top" height={34} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const pt = payload[0].payload;
                      return (
                        <div
                          style={{
                            background: '#ffffff',
                            border: '1px solid var(--border-strong)',
                            borderRadius: '10px',
                            padding: '10px 12px',
                            fontSize: '12.5px',
                            boxShadow: 'var(--shadow-md)',
                          }}
                        >
                          <div style={{ fontWeight: 700, marginBottom: '4px' }}>{pt.tooltipTitle}</div>
                          <div>
                            Current Period:{' '}
                            <strong>
                              {pt.current === null ? 'No monitoring data' : `${pt.current} sightings`}
                            </strong>
                          </div>
                          <div>
                            Previous Period:{' '}
                            <strong>
                              {pt.previous === null ? 'No monitoring data' : `${pt.previous} sightings`}
                            </strong>
                          </div>
                          {pt.pestDetails && pt.pestDetails.length > 0 && (
                            <div style={{ marginTop: '4px', color: 'var(--text-secondary)' }}>
                              {pt.pestDetails.join(' · ')}
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="previous"
                    name="Previous Period"
                    stroke="#94a3b8"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="current"
                    name="Current Period"
                    stroke="#0f4630"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#0f4630' }}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 6. PEST BREAKDOWN (6 equal cards in 3x2 grid, most frequent highlighted) */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Pest Breakdown</div>
              </div>
              <select
                aria-label="Pest Breakdown Time Range"
                className="select-input"
                value={breakdownPeriod}
                onChange={(e) => setBreakdownPeriod(e.target.value)}
              >
                <option value="today">Today</option>
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
                <option value="90">Last 90 Days</option>
                <option value="all">All Time</option>
              </select>
            </div>

            <div className="grid-3">
              {pestBreakdownCards.map((sp) => (
                <button
                  key={sp.key}
                  type="button"
                  className={`pest-card-tile ${sp.isHighest ? 'most-frequent' : ''}`}
                  style={{ background: sp.bg }}
                  onClick={() =>
                    jumpToSightings({
                      pest: sp.key,
                      date: breakdownPeriod === 'all' ? headerRange : breakdownPeriod,
                    })
                  }
                >
                  {sp.isHighest && (
                    <span className="badge badge-danger" style={{ marginBottom: '6px', fontSize: '11px' }}>
                      Most Frequent
                    </span>
                  )}
                  <span style={{ fontSize: '30px' }}>{sp.emoji}</span>
                  <span style={{ fontSize: '28px', fontWeight: 800, color: sp.color, marginTop: '4px' }}>
                    {sp.count}
                  </span>
                  <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {sp.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 7. PEST-FREE STORE AREAS & SAFE DAYS (Meaningful clean-area summary) */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Pest-Free Areas &amp; Clean Days</div>
                <div className="card-desc">
                  Store areas and time slots where no pests were spotted
                </div>
              </div>
              <span className="badge badge-success">
                {noPestChartData.length > 0
                  ? `${noPestRecords.length} Safe Checks`
                  : `${pestFreeAreas.length} of ${affectedAreasData.length} Safe Areas`}
              </span>
            </div>
            {noPestChartData.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {pestFreeAreas.length > 0 ? (
                  <div className="grid-4">
                    {pestFreeAreas.map((areaObj) => (
                      <div
                        key={areaObj.area}
                        style={{
                          padding: '14px 16px',
                          borderRadius: '10px',
                          background: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          color: '#14532d',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '14px' }}>{areaObj.area}</div>
                        <div style={{ fontSize: '12.5px', color: '#15803d', marginTop: '4px' }}>
                          0 pests spotted in this period
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '16px 18px',
                      borderRadius: '10px',
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      color: '#14532d',
                      fontSize: '14px',
                      fontWeight: 600,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px',
                    }}
                  >
                    <span>
                      {safeDaysSummary.monitoredZeroDays > 0
                        ? `${safeDaysSummary.monitoredZeroDays} out of ${safeDaysSummary.totalBuckets} monitored time slots had zero pest activity.`
                        : 'All listed store areas recorded at least 1 sighting in the selected range. Choose Today or Last 7 Days above to view pest-free areas.'}
                    </span>
                    <span className="badge badge-success">All cameras actively watching</span>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer>
                  <BarChart data={noPestChartData} margin={{ top: 14, right: 20, left: 24, bottom: 32 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 12 }}
                      label={{
                        value: 'Time Period',
                        position: 'insideBottom',
                        offset: -18,
                        style: { textAnchor: 'middle' },
                        fontSize: 12.5,
                        fill: '#334155',
                      }}
                    />
                    <YAxis
                      width={50}
                      allowDecimals={false}
                      tick={{ fontSize: 12 }}
                      label={{
                        value: 'Clean Checks',
                        angle: -90,
                        position: 'insideLeft',
                        offset: -4,
                        style: { textAnchor: 'middle' },
                        fontSize: 12.5,
                        fill: '#334155',
                      }}
                    />
                    <Tooltip />
                    <Bar dataKey="clearChecks" name="No Pest Detected" fill="#16a34a" radius={[6, 6, 0, 0]} barSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}

      {/* TAB 2: SIGHTING HISTORY & PEST PHOTO GALLERY */}
      {!isInitialLoading && activeTab === 'sightings' && (
        <>
          <div className="card">
            <div className="card-header" style={{ flexWrap: 'wrap' }}>
              <div>
                <div className="card-title">Sighting History ({filteredSightingHistory.length})</div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <select
                  aria-label="Filter History by Pest Type"
                  className="select-input"
                  value={historyPestFilter}
                  onChange={(e) => setHistoryPestFilter(e.target.value)}
                >
                  <option value="ALL">All Pest Types</option>
                  {Object.entries(PEST_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter History by Area"
                  className="select-input"
                  value={historyAreaFilter}
                  onChange={(e) => setHistoryAreaFilter(e.target.value)}
                >
                  <option value="ALL">All Store Areas</option>
                  {CONFIGURED_STORE_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter History by Date"
                  className="select-input"
                  value={historyDateFilter}
                  onChange={(e) => setHistoryDateFilter(e.target.value)}
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="7">Last 7 Days</option>
                  <option value="30">Last 30 Days</option>
                  <option value="90">Last 90 Days</option>
                </select>
                <select
                  aria-label="Filter History by Inspection Status"
                  className="select-input"
                  value={historyStatusFilter}
                  onChange={(e) => setHistoryStatusFilter(e.target.value)}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="NEEDS_CHECK">Needs Checking (New + To Check)</option>
                  <option value="New">New</option>
                  <option value="To Check">To Check</option>
                  <option value="Checked">Checked</option>
                  <option value="Incorrect Detection">Incorrect Detection</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time (IST)</th>
                    <th>Store Area</th>
                    <th>Pest Type</th>
                    <th>Photo</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSightingHistory.map((ev) => {
                    const sp = ev.pest_type ? PEST_META[ev.pest_type] : PEST_META.OTHER;
                    const isChecked = ev.review_status === 'Checked';
                    return (
                      <tr
                        key={ev.event_id}
                        style={{ background: isChecked ? '#f0fdf4' : undefined }}
                      >
                        <td style={{ whiteSpace: 'nowrap' }}>{formatIstDateTime(ev.observed_at)}</td>
                        <td style={{ fontWeight: 600 }}>{ev.location}</td>
                        <td>
                          <span style={{ fontWeight: 700 }}>
                            {sp.emoji} {sp.label}
                          </span>
                          {ev.is_test_record && (
                            <span className="badge badge-sim" style={{ marginLeft: '6px' }}>
                              Test
                            </span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => handleOpenSightingModal(ev, filteredSightingHistory)}
                            style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
                          >
                            <NightVisionSnapshot event={ev} thumb />
                          </button>
                        </td>
                        <td>
                          <span className={`badge ${getReviewBadgeClass(ev.review_status)}`}>
                            {ev.review_status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleOpenSightingModal(ev, filteredSightingHistory)}
                            >
                              <Eye size={13} />
                              Inspect
                            </button>
                            {ev.review_status === 'New' && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => updateEventReview(ev.event_id, 'To Check')}
                              >
                                To Check
                              </button>
                            )}
                            {ev.review_status !== 'Checked' && (
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                onClick={() => updateEventReview(ev.event_id, 'Checked')}
                              >
                                Checked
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

          {/* PEST PHOTO GALLERY (Moved inside Sightings page) */}
          <div className="card">
            <div className="card-header" style={{ flexWrap: 'wrap' }}>
              <div>
                <div className="card-title">Pest Photo Gallery ({filteredGalleryPhotos.length})</div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <select
                  aria-label="Gallery Pest Filter"
                  className="select-input"
                  value={galleryPestFilter}
                  onChange={(e) => setGalleryPestFilter(e.target.value)}
                >
                  <option value="ALL">All Pest Types</option>
                  {Object.entries(PEST_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Gallery Area Filter"
                  className="select-input"
                  value={galleryAreaFilter}
                  onChange={(e) => setGalleryAreaFilter(e.target.value)}
                >
                  <option value="ALL">All Areas</option>
                  {CONFIGURED_STORE_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Gallery Date Filter"
                  className="select-input"
                  value={galleryDateFilter}
                  onChange={(e) => setGalleryDateFilter(e.target.value)}
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="7">Last 7 Days</option>
                  <option value="30">Last 30 Days</option>
                  <option value="90">Last 90 Days</option>
                </select>
              </div>
            </div>

            {filteredGalleryPhotos.length === 0 ? (
              <p style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
                No captured pest photographs match the selected filters.
              </p>
            ) : (
              <div className="grid-4">
                {filteredGalleryPhotos.slice(0, 24).map((ev) => {
                  const sp = ev.pest_type ? PEST_META[ev.pest_type] : PEST_META.OTHER;
                  return (
                    <div
                      key={`gal-${ev.event_id}`}
                      onClick={() => handleOpenSightingModal(ev, filteredGalleryPhotos)}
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
                      <NightVisionSnapshot event={ev} compact showProvenance />
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', fontWeight: 700 }}>
                        <span>
                          {sp.emoji} {sp.label}
                        </span>
                        <span className={`badge ${getReviewBadgeClass(ev.review_status)}`}>
                          {ev.review_status}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {ev.location} · {formatIstDateTime(ev.observed_at)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* TAB 3: EQUIPMENT STATUS (5 interactive clickable cards + plain shopkeeper fault notices + modal) */}
      {!isInitialLoading && activeTab === 'equipment' && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                Equipment Status ({workingDevicesCount} of {currentShop.devices.length} devices working)
              </div>
              <div className="card-desc">
                If any store unit stops working properly, our technician is automatically emailed to fix it. You can also request help manually.
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => setFaultModalOpen(true)}>
              <PlusCircle size={15} />
              Request Technician
            </button>
          </div>

          {activeShopFaults.length > 0 && (
            <div className="fault-banner" style={{ marginBottom: '16px' }}>
              <div className="fault-banner-left">
                <div className="fault-banner-icon">
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h3>
                    {activeShopFaults[0].formal_area} monitor needs repair
                  </h3>
                  <p>
                    {activeShopFaults[0].description || 'This unit needs a technician check.'}{' '}
                    Status:{' '}
                    <span className="badge badge-warning">
                      {activeShopFaults[0].status === 'Open'
                        ? 'Needs Repair · Technician Emailed'
                        : activeShopFaults[0].status === 'Investigating'
                          ? 'Technician Assigned'
                          : 'Being Repaired'}
                    </span>
                  </p>
                </div>
              </div>
              <span className="badge badge-success" style={{ whiteSpace: 'nowrap' }}>
                Auto-Email Active
              </span>
            </div>
          )}

          <div className="grid-3">
            {currentShop.devices.map((dev) => {
              const Icon = getEquipmentIcon(dev.id);
              const badgeStyle = getEquipmentBadgeStyle(dev.status);
              return (
                <button
                  key={dev.id}
                  type="button"
                  onClick={() => setSelectedEquipment(dev)}
                  className="unit-tile"
                  style={{
                    background: '#ffffff',
                    borderColor: badgeStyle.border,
                    minHeight: '148px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '10px',
                        background: badgeStyle.bg,
                        color: badgeStyle.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={20} />
                    </div>
                    <span
                      className="badge"
                      style={{
                        background: badgeStyle.bg,
                        color: badgeStyle.color,
                        borderColor: badgeStyle.border,
                      }}
                    >
                      {dev.status}
                    </span>
                  </div>
                  <div style={{ fontSize: '15.5px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                    {dev.type}
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{dev.area}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: 'auto' }}>
                    Last active: {dev.lastCheck}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* DETAILED SIGHTING INSPECTION MODAL (with Prev / Next gallery navigation) */}
      {selectedEvent && (
        <div className="modal-backdrop" onClick={() => setSelectedEvent(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div>
                <div className="card-title">
                  {selectedEvent.pest_type
                    ? `${PEST_META[selectedEvent.pest_type]?.emoji || '🐾'} ${PEST_META[selectedEvent.pest_type]?.label || 'Pest'} Detected`
                    : 'Sighting Details'}
                </div>
                <div className="card-desc">
                  {selectedEvent.location} · {formatIstDateTime(selectedEvent.observed_at)} IST
                </div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedEvent(null)}>
                Close
              </button>
            </div>

            <NightVisionSnapshot event={selectedEvent} showProvenance />

            <div
              className="grid-2"
              style={{
                marginTop: '14px',
                padding: '12px 14px',
                borderRadius: '10px',
                background: 'var(--bg-subtle)',
                fontSize: '13.5px',
              }}
            >
              <div>
                <strong>Store Area:</strong> {selectedEvent.location}
              </div>
              <div>
                <strong>Status:</strong>{' '}
                <span className={`badge ${getReviewBadgeClass(selectedEvent.review_status)}`}>
                  {selectedEvent.review_status}
                </span>
              </div>
              <div>
                <strong>Date &amp; Time:</strong> {formatIstDateTime(selectedEvent.observed_at)} IST
              </div>
              <div>
                <strong>Record Type:</strong>{' '}
                {selectedEvent.is_test_record ? 'Test Record' : 'Store Observation'}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    updateEventReview(selectedEvent.event_id, 'To Check');
                    setSelectedEvent({ ...selectedEvent, review_status: 'To Check' });
                  }}
                >
                  To Check
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() => {
                    updateEventReview(selectedEvent.event_id, 'Checked');
                    setSelectedEvent({ ...selectedEvent, review_status: 'Checked' });
                  }}
                >
                  <CheckCircle2 size={15} />
                  Checked
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    updateEventReview(selectedEvent.event_id, 'Incorrect Detection');
                    setSelectedEvent({ ...selectedEvent, review_status: 'Incorrect Detection' });
                  }}
                >
                  Incorrect Detection
                </button>
              </div>

              {galleryModalList && galleryModalList.length > 1 && galleryIndex >= 0 && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={galleryIndex === 0}
                    onClick={() => handleOpenSightingModal(galleryModalList[galleryIndex - 1], galleryModalList)}
                  >
                    <ChevronLeft size={15} />
                    Prev
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={galleryIndex >= galleryModalList.length - 1}
                    onClick={() => handleOpenSightingModal(galleryModalList[galleryIndex + 1], galleryModalList)}
                  >
                    Next
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EQUIPMENT DETAILS MODAL */}
      {selectedEquipment && (
        <div className="modal-backdrop" onClick={() => setSelectedEquipment(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div>
                <div className="card-title">{selectedEquipment.type}</div>
                <div className="card-desc">{selectedEquipment.area}</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedEquipment(null)}
              >
                Close
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                background: 'var(--bg-subtle)',
                padding: '16px',
                borderRadius: '12px',
                fontSize: '14px',
              }}
            >
              <div>
                <strong>Equipment Name:</strong> {selectedEquipment.type}
              </div>
              <div>
                <strong>Location:</strong> {selectedEquipment.area}
              </div>
              <div>
                <strong>Current Condition:</strong> {selectedEquipment.status}
              </div>
              <div>
                <strong>Last Active Time:</strong> {selectedEquipment.lastCheck}
              </div>
              <div>
                <strong>Recent Activity:</strong>{' '}
                {
                  verifiedPestSightings.filter((ev) =>
                    selectedEquipment.id === 'CAM-01'
                      ? ev.trigger_source !== 'PIR'
                      : ev.normalized_area === selectedEquipment.area
                  ).length
                }{' '}
                sightings recorded
              </div>
              {selectedEquipment.faultTitle && (
                <div style={{ color: '#dc2626' }}>
                  <strong>Fault Details:</strong> {selectedEquipment.faultTitle}
                </div>
              )}
              <div>
                <strong>Technician Service Status:</strong>{' '}
                {selectedEquipment.ticketStatus || 'No active service request'}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const id = selectedEquipment.id;
                  setSelectedEquipment(null);
                  setFaultForm((f) => ({ ...f, device_id: id }));
                  setFaultModalOpen(true);
                }}
              >
                <Wrench size={15} />
                Request Technician
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REQUEST TECHNICIAN MODAL */}
      {faultModalOpen && (
        <div className="modal-backdrop" onClick={() => setFaultModalOpen(false)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleReportIssue}>
            <div className="card-header">
              <div>
                <div className="card-title">Request Technician</div>
                <div className="card-desc">Send a service request for a store monitoring unit</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Equipment
                </label>
                <select
                  className="select-input"
                  style={{ width: '100%' }}
                  value={faultForm.device_id}
                  onChange={(e) => setFaultForm({ ...faultForm, device_id: e.target.value })}
                >
                  {STORE_MONITORING_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.formalName} ({u.area})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Issue
                </label>
                <input
                  className="text-input"
                  style={{ width: '100%' }}
                  placeholder="Describe the issue briefly"
                  value={faultForm.title}
                  onChange={(e) => setFaultForm({ ...faultForm, title: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Notes (optional)
                </label>
                <textarea
                  className="text-input"
                  rows={3}
                  style={{ width: '100%', resize: 'vertical' }}
                  placeholder="Any helpful details..."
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
