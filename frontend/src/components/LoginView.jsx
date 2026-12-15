import React, { useState } from 'react';
import { Store, ShieldCheck, Wrench, ArrowRight, CheckCircle2, Cloud, AlertCircle } from 'lucide-react';
import { useGrobot } from '../context/GrobotContext';

const ROLE_CARDS = [
  {
    id: 'shopkeeper',
    label: 'Shopkeeper',
    sub: 'Store Owner',
    icon: Store,
    defaultName: 'Ramesh Nair',
    desc: 'Pest detection summary: notifications, captured store photos, and affected store areas.',
  },
  {
    id: 'admin',
    label: 'Administrator',
    sub: 'All 8 Stores',
    icon: ShieldCheck,
    defaultName: 'Shubham Negi',
    desc: 'Multi-store monitoring, DynamoDB records, S3 evidence gallery, and service ticket oversight.',
  },
  {
    id: 'technician',
    label: 'Technician',
    sub: 'Fault & Repair',
    icon: Wrench,
    defaultName: 'Karthik Rao',
    desc: 'Inspect live cloud fault tickets, device health telemetry, and verify hardware repairs.',
  },
];

export default function LoginView() {
  const { login, loginWithAwsCredentials, shops, tickets, cloudState, workflowConfig } = useGrobot();
  const [authMode, setAuthMode] = useState('cloud');
  const [selectedRole, setSelectedRole] = useState('shopkeeper');
  const [selectedShop, setSelectedShop] = useState(workflowConfig?.users?.defaultShopId || 'SHOP-001');
  const [userName, setUserName] = useState(workflowConfig?.users?.defaultShopkeeperName || 'Ramesh Nair');

  const [awsUser, setAwsUser] = useState('');
  const [awsPass, setAwsPass] = useState('');
  const [awsError, setAwsError] = useState('');
  const [awsBusy, setAwsBusy] = useState(false);

  const activeFaultCount = tickets.filter((t) => t.status !== 'Resolved & Verified').length;
  const activeRoleObj = ROLE_CARDS.find((r) => r.id === selectedRole);

  const handleRoleSwitch = (role) => {
    setSelectedRole(role.id);
    if (role.id === 'shopkeeper') {
      const shop = shops.find((s) => s.shop_id === selectedShop);
      setUserName(shop?.owner || workflowConfig?.users?.defaultShopkeeperName || role.defaultName);
    } else if (role.id === 'admin') {
      setUserName(workflowConfig?.users?.adminName || role.defaultName);
    } else if (role.id === 'technician') {
      setUserName(workflowConfig?.users?.defaultTechnicianName || role.defaultName);
    } else {
      setUserName(role.defaultName);
    }
  };

  const handleShopChange = (shopId) => {
    setSelectedShop(shopId);
    const shop = shops.find((s) => s.shop_id === shopId);
    if (shop && selectedRole === 'shopkeeper') {
      setUserName(shop.owner);
    }
  };

  const handleCloudPortalEnter = async (e) => {
    e.preventDefault();
    await login({
      role: selectedRole,
      name: userName.trim() || activeRoleObj.defaultName,
      shopId: selectedShop,
    });
  };

  const handleAwsCredSubmit = async (e) => {
    e.preventDefault();
    setAwsError('');
    setAwsBusy(true);
    try {
      await loginWithAwsCredentials({ username: awsUser.trim(), password: awsPass });
    } catch (err) {
      setAwsError(err?.message || 'Unable to sign in with those credentials.');
    } finally {
      setAwsBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-shell">
        <div className="login-hero">
          <div>
            <div className="login-logo-card">
              <img src="/grobot-logo.png" alt="GROBOT — Smart Monitoring. Smarter Retail." />
            </div>

            <h1 style={{ fontSize: '26px', fontWeight: 800, marginTop: '28px', lineHeight: 1.25 }}>
              Automated Store Pest Detection &amp; Monitoring
            </h1>
            <p style={{ marginTop: '12px', fontSize: '14px', color: 'rgba(255,255,255,0.88)' }}>
              Automated pest monitoring across your store areas so shopkeepers receive clear
              notifications and photos, while technicians handle any hardware service needs.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Cloud size={16} color="#86efac" />
              <span>
                {cloudState.loading
                  ? 'Connecting to AWS Cloud...'
                  : `Live Cloud Records: ${cloudState.totalEvents || 0} detections across ${shops.length} shops`}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={16} color="#86efac" />
              <span>5 Store Monitoring Units: 4 Area Detectors + 1 Overhead Store Camera</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={16} color="#86efac" />
              <span>Active Technician Service Tickets: {activeFaultCount}</span>
            </div>
          </div>
        </div>

        <div className="login-form-pane">
          <div style={{ display: 'flex', gap: '8px', background: 'var(--bg-subtle)', padding: '5px', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
            <button
              type="button"
              className={`btn btn-sm ${authMode === 'cloud' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1, border: 'none' }}
              onClick={() => setAuthMode('cloud')}
            >
              <Cloud size={14} />
              Live AWS Portal
            </button>
            <button
              type="button"
              className={`btn btn-sm ${authMode === 'credentials' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1, border: 'none' }}
              onClick={() => setAuthMode('credentials')}
            >
              Account Sign-In
            </button>
          </div>

          {authMode === 'cloud' ? (
            <form onSubmit={handleCloudPortalEnter} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span className="badge badge-success">
                    <Cloud size={12} />
                    {cloudState.loading ? 'Syncing Cloud...' : `Connected (${cloudState.totalEvents} Records)`}
                  </span>
                </div>
                <h2 style={{ fontSize: '21px', fontWeight: 800 }}>Choose Your Role</h2>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '3px' }}>
                  Opens your portal using live records from your store database.
                </p>
              </div>

              <div className="role-selector-grid">
                {ROLE_CARDS.map((role) => {
                  const Icon = role.icon;
                  const isSelected = selectedRole === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      className={`role-card-btn ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleRoleSwitch(role)}
                    >
                      <Icon size={20} />
                      <span style={{ fontSize: '13px', fontWeight: 700 }}>{role.label}</span>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{role.sub}</span>
                    </button>
                  );
                })}
              </div>

              <p
                style={{
                  fontSize: '12.5px',
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-subtle)',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-light)',
                }}
              >
                {activeRoleObj?.desc}
              </p>

              {selectedRole === 'shopkeeper' && (
                <div>
                  <label
                    htmlFor="shop-select"
                    style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}
                  >
                    Select Store
                  </label>
                  <select
                    id="shop-select"
                    className="select-input"
                    style={{ width: '100%' }}
                    value={selectedShop}
                    onChange={(e) => handleShopChange(e.target.value)}
                  >
                    {shops.map((s) => (
                      <option key={s.shop_id} value={s.shop_id}>
                        {s.name} ({s.confirmedTotal} sightings)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="name-input"
                  style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}
                >
                  Your Name
                </label>
                <input
                  id="name-input"
                  className="text-input"
                  style={{ width: '100%' }}
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ padding: '12px 18px', fontSize: '14px' }}>
                Open {activeRoleObj?.label} Dashboard
                <ArrowRight size={16} />
              </button>
            </form>
          ) : (
            <form onSubmit={handleAwsCredSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <h2 style={{ fontSize: '21px', fontWeight: 800 }}>Sign In with GroBot Account</h2>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '3px' }}>
                  Authenticates via <span className="mono">POST /login</span> session cookie.
                </p>
              </div>

              {awsError && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'var(--danger-bg)',
                    border: '1px solid var(--danger-border)',
                    color: 'var(--danger)',
                    fontSize: '12.5px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <AlertCircle size={15} />
                  <span>{awsError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="aws-user"
                  style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}
                >
                  Username
                </label>
                <input
                  id="aws-user"
                  className="text-input"
                  style={{ width: '100%' }}
                  value={awsUser}
                  onChange={(e) => setAwsUser(e.target.value)}
                  placeholder="e.g., shop001 or admin"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="aws-pass"
                  style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}
                >
                  Password
                </label>
                <input
                  id="aws-pass"
                  type="password"
                  className="text-input"
                  style={{ width: '100%' }}
                  value={awsPass}
                  onChange={(e) => setAwsPass(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ padding: '12px 18px', fontSize: '14px' }} disabled={awsBusy}>
                {awsBusy ? 'Signing in...' : 'Sign In & Sync Cloud'}
                <ArrowRight size={16} />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
