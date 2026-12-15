import React, { useState } from 'react';
import { LogOut, RotateCcw, Menu, X, Cloud, RefreshCw } from 'lucide-react';
import { useGrobot } from '../context/GrobotContext';

export default function AppShell({
  navItems,
  activeTab,
  onTabChange,
  title,
  subtitle,
  topbarRight,
  children,
}) {
  const { user, cloudState, logout, resetDemoData, shops, login } = useGrobot();
  const [mobileOpen, setMobileOpen] = useState(false);

  const roleLabels = {
    shopkeeper: 'Store Owner',
    admin: 'Administrator',
    technician: 'Field Technician',
  };

  const currentShop = shops.find((s) => s.shop_id === user?.shopId);
  const initials = (user?.name || 'G').charAt(0).toUpperCase();

  const handleQuickSwitch = (nextRole) => {
    const defaults = {
      shopkeeper: { name: currentShop?.owner || 'Ramesh Nair', shopId: user?.shopId || 'SHOP-001' },
      admin: { name: 'Shubham Negi', shopId: 'SHOP-001' },
      technician: { name: 'Karthik Rao', shopId: 'SHOP-001' },
    };
    login({ role: nextRole, ...defaults[nextRole] });
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div className="sidebar-logo-pill" style={{ flex: 1 }}>
            <img src="/grobot-logo.png" alt="GROBOT Logo" />
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${isActive ? 'active' : ''}`}
                onClick={() => {
                  onTabChange(item.id);
                  setMobileOpen(false);
                }}
              >
                <span className="nav-btn-left">
                  <Icon size={18} />
                  <span>{item.label}</span>
                </span>
                {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
              </button>
            );
          })}

          <div className="nav-section-title" style={{ marginTop: '14px' }}>
            Switch Portal
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {[
              { id: 'shopkeeper', label: 'Shopkeeper View' },
              { id: 'admin', label: 'Admin View' },
              { id: 'technician', label: 'Technician View' },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                className={`sidebar-switch-btn ${user?.role === r.id ? 'current' : ''}`}
                onClick={() => handleQuickSwitch(r.id)}
              >
                <RefreshCw size={13} />
                {r.label}
              </button>
            ))}
          </div>
        </nav>

        <div className="sidebar-footer">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              fontSize: '11.5px',
              color: cloudState.error ? '#fca5a5' : '#86efac',
              padding: '2px 2px',
            }}
          >
            <Cloud size={14} />
            <span>
              {cloudState.loading
                ? 'Syncing AWS Cloud...'
                : cloudState.error
                  ? 'AWS Sync Error'
                  : `Live AWS · ${cloudState.lastSyncedAt || 'Synced'}`}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="sidebar-footer-btn" onClick={resetDemoData} title="Clear local review marks and re-fetch cloud">
              <RotateCcw size={13} />
              Re-sync
            </button>
            <button type="button" className="sidebar-footer-btn" onClick={logout}>
              <LogOut size={13} />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="topbar-title">{title}</div>
              <div className="topbar-subtitle">{subtitle}</div>
            </div>
          </div>

          <div className="topbar-actions">
            {topbarRight}
            <div className="user-chip">
              <div className="user-avatar">{initials}</div>
              <div style={{ lineHeight: 1.25 }}>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {user?.name}
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  {roleLabels[user?.role]}
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="page-content">
          {cloudState.error && (
            <div className="fault-banner" style={{ padding: '12px 16px' }}>
              <div className="fault-banner-left">
                <div>
                  <h3>Cloud Sync Notice</h3>
                  <p>{cloudState.error}</p>
                </div>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
