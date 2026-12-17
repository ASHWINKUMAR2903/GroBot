import React, { useState } from 'react';
import {
  Store,
  ShieldCheck,
  Wrench,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  AlertCircle,
  Lock,
  UserPlus,
  LogIn,
  Eye,
  EyeOff,
  Compass,
} from 'lucide-react';
import { useGrobot } from '../context/GrobotContext';

const ROLE_CARDS = [
  {
    id: 'shopkeeper',
    label: 'Shopkeeper',
    sub: 'Store Owner',
    icon: Store,
    defaultName: 'Ramesh Nair',
    desc: 'Pest detection summary: notifications, captured store photos, and affected store areas.',
    permissions: ['View own store alerts', 'Inspect sightings', 'View store equipment', 'Request technician'],
  },
  {
    id: 'admin',
    label: 'Administrator',
    sub: 'All 8 Stores',
    icon: ShieldCheck,
    defaultName: 'Shubham Negi',
    desc: 'Multi-store monitoring, DynamoDB records, S3 evidence gallery, and service ticket oversight.',
    permissions: ['All 8 stores access', 'Manage users & shops', 'Cloud telemetry & logs', 'Full ticket oversight'],
  },
  {
    id: 'technician',
    label: 'Technician',
    sub: 'Fault & Repair',
    icon: Wrench,
    defaultName: 'Karthik Rao',
    desc: 'Inspect live cloud fault tickets, device health telemetry, and verify hardware repairs.',
    permissions: ['View fault queue', 'Run device diagnostics', 'Verify & close repairs', 'Equipment health check'],
  },
];

function evaluatePasswordStrength(pwd) {
  if (!pwd) return { label: '', color: '#64748b', valid: false };
  const hasLen = pwd.length >= 8;
  const hasLetter = /[A-Za-z]/.test(pwd);
  const hasNum = /[0-9]/.test(pwd);
  const hasSpecial = /[^A-Za-z0-9]/.test(pwd);
  if (hasLen && hasLetter && hasNum && hasSpecial && pwd.length >= 10) {
    return { label: 'Strong password', color: '#16a34a', valid: true };
  }
  if (hasLen && hasLetter && hasNum) {
    return { label: 'Good password', color: '#0284c7', valid: true };
  }
  return { label: 'Use 8+ chars with letters & numbers', color: '#d97706', valid: false };
}

export default function LoginView() {
  const {
    signInWithMongo,
    signUpWithMongo,
    login,
    shops,
    tickets,
    cloudState,
    workflowConfig,
  } = useGrobot();

  // 'auth' (real Sign In / Sign Up with MongoDB) | 'demo' (corner fallback role portal)
  const [portalView, setPortalView] = useState('auth');
  const [authTab, setAuthTab] = useState('signin'); // 'signin' | 'signup'

  // Sign In state
  const [identifier, setIdentifier] = useState('');
  const [signinPassword, setSigninPassword] = useState('');
  const [showSigninPwd, setShowSigninPwd] = useState(false);

  // Sign Up state
  const [signupRole, setSignupRole] = useState('shopkeeper');
  const [storeMode, setStoreMode] = useState('new'); // 'new' (create own store) | 'existing'
  const [signupStoreName, setSignupStoreName] = useState('');
  const [signupStoreArea, setSignupStoreArea] = useState('');
  const [signupShopId, setSignupShopId] = useState(
    workflowConfig?.users?.defaultShopId || 'SHOP-001'
  );
  const [signupName, setSignupName] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirm, setSignupConfirm] = useState('');
  const [showSignupPwd, setShowSignupPwd] = useState(false);

  // Auth status
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Demo mode state (first screenshot portal)
  const [demoRole, setDemoRole] = useState('shopkeeper');
  const [demoShop, setDemoShop] = useState(workflowConfig?.users?.defaultShopId || 'SHOP-001');
  const [demoName, setDemoName] = useState(
    workflowConfig?.users?.defaultShopkeeperName || 'Ramesh Nair'
  );

  const activeFaultCount = tickets.filter((t) => t.status !== 'Resolved & Verified').length;
  const activeSignupRoleObj = ROLE_CARDS.find((r) => r.id === signupRole);
  const activeDemoRoleObj = ROLE_CARDS.find((r) => r.id === demoRole);
  const pwdStrength = evaluatePasswordStrength(signupPassword);

  const handleSignInSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      await signInWithMongo({ identifier: identifier.trim(), password: signinPassword });
    } catch (err) {
      setAuthError(err?.message || 'Unable to sign in. Check your credentials or use Demo access.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignUpSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (signupPassword !== signupConfirm) {
      setAuthError('Passwords do not match.');
      return;
    }
    if (!pwdStrength.valid) {
      setAuthError('Password must be at least 8 characters and include letters and numbers.');
      return;
    }

    if (signupRole === 'shopkeeper' && storeMode === 'new' && signupStoreName.trim().length < 2) {
      setAuthError('Please enter your Store Name (at least 2 characters).');
      return;
    }

    setAuthBusy(true);
    try {
      await signUpWithMongo({
        name: signupName.trim(),
        username: signupUsername.trim(),
        email: signupEmail.trim(),
        phone: signupPhone.trim(),
        password: signupPassword,
        role: signupRole,
        store_name: signupRole === 'shopkeeper' && storeMode === 'new' ? signupStoreName.trim() : '',
        store_area: signupRole === 'shopkeeper' && storeMode === 'new' ? signupStoreArea.trim() : '',
        shop_id: signupRole === 'shopkeeper' && storeMode === 'existing' ? signupShopId : null,
      });
    } catch (err) {
      setAuthError(err?.message || 'Unable to create account. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDemoRoleSwitch = (role) => {
    setDemoRole(role.id);
    if (role.id === 'shopkeeper') {
      const shop = shops.find((s) => s.shop_id === demoShop);
      setDemoName(shop?.owner || workflowConfig?.users?.defaultShopkeeperName || role.defaultName);
    } else if (role.id === 'admin') {
      setDemoName(workflowConfig?.users?.adminName || role.defaultName);
    } else if (role.id === 'technician') {
      setDemoName(workflowConfig?.users?.defaultTechnicianName || role.defaultName);
    } else {
      setDemoName(role.defaultName);
    }
  };

  const handleDemoShopChange = (shopId) => {
    setDemoShop(shopId);
    const shop = shops.find((s) => s.shop_id === shopId);
    if (shop && demoRole === 'shopkeeper') {
      setDemoName(shop.owner);
    }
  };

  const handleDemoPortalEnter = async (e) => {
    e.preventDefault();
    await login({
      role: demoRole,
      name: demoName.trim() || activeDemoRoleObj.defaultName,
      shopId: demoShop,
    });
  };

  return (
    <div className="login-page" style={{ position: 'relative' }}>
      {/* Corner Demo / Sign-In toggle link */}
      <div
        style={{
          position: 'fixed',
          top: '16px',
          right: '20px',
          zIndex: 30,
        }}
      >
        {portalView === 'auth' ? (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setAuthError('');
              setPortalView('demo');
            }}
            title="Open quick Demo role portal if you have trouble signing in"
            style={{
              boxShadow: 'var(--shadow-sm)',
              background: 'rgba(255,255,255,0.95)',
              backdropFilter: 'blur(4px)',
            }}
          >
            <Compass size={14} color="#0f4630" />
            Demo Portal
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setAuthError('');
              setPortalView('auth');
            }}
            style={{
              boxShadow: 'var(--shadow-sm)',
              background: 'rgba(255,255,255,0.95)',
              backdropFilter: 'blur(4px)',
            }}
          >
            <ArrowLeft size={14} />
            Back to Sign In
          </button>
        )}
      </div>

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
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Lock size={16} color="#86efac" />
              <span>Role-Based Access Control · Encrypted Sessions · MongoDB Auth</span>
            </div>
          </div>
        </div>

        <div className="login-form-pane">
          {portalView === 'auth' ? (
            <>
              {/* Sign In / Sign Up Switcher */}
              <div
                style={{
                  display: 'flex',
                  gap: '8px',
                  background: 'var(--bg-subtle)',
                  padding: '5px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-light)',
                }}
              >
                <button
                  type="button"
                  className={`btn btn-sm ${authTab === 'signin' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ flex: 1, border: 'none' }}
                  onClick={() => {
                    setAuthError('');
                    setAuthTab('signin');
                  }}
                >
                  <LogIn size={14} />
                  Sign In
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${authTab === 'signup' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ flex: 1, border: 'none' }}
                  onClick={() => {
                    setAuthError('');
                    setAuthTab('signup');
                  }}
                >
                  <UserPlus size={14} />
                  Sign Up
                </button>
              </div>

              {authError && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'var(--danger-bg)',
                    border: '1px solid var(--danger-border)',
                    color: 'var(--danger)',
                    fontSize: '12.5px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span>{authError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setPortalView('demo');
                    }}
                    style={{
                      alignSelf: 'flex-start',
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: '#0f4630',
                      fontWeight: 700,
                      fontSize: '12px',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                  >
                    Having trouble signing in? Open Demo Portal →
                  </button>
                </div>
              )}

              {authTab === 'signin' ? (
                <form onSubmit={handleSignInSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  <div>
                    <h2 style={{ fontSize: '21px', fontWeight: 800 }}>Welcome Back</h2>
                    <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '3px' }}>
                      Sign in with your GROBOT account (Shopkeeper, Administrator, or Technician).
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="login-identifier"
                      style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}
                    >
                      Email or Username
                    </label>
                    <input
                      id="login-identifier"
                      className="text-input"
                      style={{ width: '100%' }}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g., shop001 or user@store.com"
                      autoComplete="username"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}
                    >
                      Password
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        id="login-password"
                        type={showSigninPwd ? 'text' : 'password'}
                        className="text-input"
                        style={{ width: '100%', paddingRight: '38px' }}
                        value={signinPassword}
                        onChange={(e) => setSigninPassword(e.target.value)}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        aria-label={showSigninPwd ? 'Hide password' : 'Show password'}
                        onClick={() => setShowSigninPwd((v) => !v)}
                        style={{
                          position: 'absolute',
                          right: '10px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: '2px',
                        }}
                      >
                        {showSigninPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ padding: '12px 18px', fontSize: '14px' }}
                    disabled={authBusy}
                  >
                    {authBusy ? 'Verifying credentials...' : 'Sign In'}
                    <ArrowRight size={16} />
                  </button>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '12px',
                      color: 'var(--text-muted)',
                      flexWrap: 'wrap',
                      gap: '8px',
                      paddingTop: '4px',
                      borderTop: '1px solid var(--border-light)',
                    }}
                  >
                    <span>
                      New user?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthError('');
                          setAuthTab('signup');
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          color: '#0f4630',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Create an account
                      </button>
                    </span>
                    <button
                      type="button"
                      onClick={() => setPortalView('demo')}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        color: 'var(--text-secondary)',
                        fontWeight: 600,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                    >
                      Use Demo Portal
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSignUpSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <h2 style={{ fontSize: '20px', fontWeight: 800 }}>Create Account</h2>
                    <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Choose your role and register in MongoDB with role-based permissions.
                    </p>
                  </div>

                  <div className="role-selector-grid">
                    {ROLE_CARDS.map((role) => {
                      const Icon = role.icon;
                      const isSelected = signupRole === role.id;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          className={`role-card-btn ${isSelected ? 'selected' : ''}`}
                          onClick={() => setSignupRole(role.id)}
                        >
                          <Icon size={18} />
                          <span style={{ fontSize: '12.5px', fontWeight: 700 }}>{role.label}</span>
                          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{role.sub}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Role permissions preview */}
                  <div
                    style={{
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      fontSize: '11.5px',
                      color: '#14532d',
                    }}
                  >
                    <strong>{activeSignupRoleObj?.label} Permissions:</strong>{' '}
                    {activeSignupRoleObj?.permissions.join(' · ')}
                  </div>

                  {signupRole === 'shopkeeper' && (
                    <div
                      style={{
                        background: 'var(--bg-subtle)',
                        border: '1px solid var(--border-light)',
                        borderRadius: '10px',
                        padding: '10px 12px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '6px',
                          gap: '8px',
                        }}
                      >
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {storeMode === 'new' ? 'Your Store Details' : 'Select Existing Store'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setStoreMode((m) => (m === 'new' ? 'existing' : 'new'))}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            fontSize: '11.5px',
                            fontWeight: 700,
                            color: '#0f4630',
                            textDecoration: 'underline',
                            cursor: 'pointer',
                          }}
                        >
                          {storeMode === 'new' ? 'Link to existing store?' : 'Register a new store'}
                        </button>
                      </div>

                      {storeMode === 'new' ? (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                          <div>
                            <label
                              htmlFor="signup-store-name"
                              style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}
                            >
                              Store Name
                            </label>
                            <input
                              id="signup-store-name"
                              className="text-input"
                              style={{ width: '100%' }}
                              value={signupStoreName}
                              onChange={(e) => setSignupStoreName(e.target.value)}
                              placeholder="e.g., Sri Balaji Kirana"
                              required
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="signup-store-area"
                              style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}
                            >
                              Store Location / Area
                            </label>
                            <input
                              id="signup-store-area"
                              className="text-input"
                              style={{ width: '100%' }}
                              value={signupStoreArea}
                              onChange={(e) => setSignupStoreArea(e.target.value)}
                              placeholder="e.g., Indiranagar, Bengaluru"
                              required
                            />
                          </div>
                        </div>
                      ) : (
                        <select
                          id="signup-shop"
                          aria-label="Existing Store"
                          className="select-input"
                          style={{ width: '100%' }}
                          value={signupShopId}
                          onChange={(e) => setSignupShopId(e.target.value)}
                        >
                          {shops.map((s) => (
                            <option key={s.shop_id} value={s.shop_id}>
                              {s.name} ({s.area})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label
                        htmlFor="signup-name"
                        style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}
                      >
                        Full Name
                      </label>
                      <input
                        id="signup-name"
                        className="text-input"
                        style={{ width: '100%' }}
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        placeholder="e.g., Ramesh Nair"
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="signup-username"
                        style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}
                      >
                        Username
                      </label>
                      <input
                        id="signup-username"
                        className="text-input"
                        style={{ width: '100%' }}
                        value={signupUsername}
                        onChange={(e) => setSignupUsername(e.target.value)}
                        placeholder="e.g., ramesh_store"
                        required
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label
                        htmlFor="signup-email"
                        style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}
                      >
                        Email
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        className="text-input"
                        style={{ width: '100%' }}
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="name@example.com"
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="signup-phone"
                        style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}
                      >
                        Phone (optional)
                      </label>
                      <input
                        id="signup-phone"
                        className="text-input"
                        style={{ width: '100%' }}
                        value={signupPhone}
                        onChange={(e) => setSignupPhone(e.target.value)}
                        placeholder="+91-98..."
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label
                        htmlFor="signup-password"
                        style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}
                      >
                        Password
                      </label>
                      <div style={{ position: 'relative' }}>
                        <input
                          id="signup-password"
                          type={showSignupPwd ? 'text' : 'password'}
                          className="text-input"
                          style={{ width: '100%', paddingRight: '34px' }}
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="8+ chars, A-z & 0-9"
                          required
                        />
                        <button
                          type="button"
                          aria-label={showSignupPwd ? 'Hide password' : 'Show password'}
                          onClick={() => setShowSignupPwd((v) => !v)}
                          style={{
                            position: 'absolute',
                            right: '8px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            padding: '2px',
                          }}
                        >
                          {showSignupPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="signup-confirm"
                        style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}
                      >
                        Confirm Password
                      </label>
                      <input
                        id="signup-confirm"
                        type={showSignupPwd ? 'text' : 'password'}
                        className="text-input"
                        style={{ width: '100%' }}
                        value={signupConfirm}
                        onChange={(e) => setSignupConfirm(e.target.value)}
                        placeholder="Re-enter password"
                        required
                      />
                    </div>
                  </div>

                  {signupPassword && (
                    <div style={{ fontSize: '11.5px', fontWeight: 600, color: pwdStrength.color }}>
                      {pwdStrength.label}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ padding: '11px 18px', fontSize: '14px' }}
                    disabled={authBusy}
                  >
                    {authBusy
                      ? 'Creating account...'
                      : `Create ${activeSignupRoleObj?.label} Account`}
                    <ArrowRight size={16} />
                  </button>
                </form>
              )}
            </>
          ) : (
            /* DEMO PORTAL VIEW (from first image, accessible from corner link or on login issue) */
            <form onSubmit={handleDemoPortalEnter} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                  <span className="badge badge-success">
                    <Cloud size={12} />
                    {cloudState.loading ? 'Syncing Cloud...' : `Demo Access (${cloudState.totalEvents} Records)`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPortalView('auth')}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#0f4630',
                      cursor: 'pointer',
                    }}
                  >
                    ← Account Sign In
                  </button>
                </div>
                <h2 style={{ fontSize: '21px', fontWeight: 800 }}>Choose Your Role</h2>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '3px' }}>
                  Quick demo access if you are unable to sign in with an account.
                </p>
              </div>

              <div className="role-selector-grid">
                {ROLE_CARDS.map((role) => {
                  const Icon = role.icon;
                  const isSelected = demoRole === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      className={`role-card-btn ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleDemoRoleSwitch(role)}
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
                {activeDemoRoleObj?.desc}
              </p>

              {demoRole === 'shopkeeper' && (
                <div>
                  <label
                    htmlFor="demo-shop-select"
                    style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}
                  >
                    Select Store
                  </label>
                  <select
                    id="demo-shop-select"
                    className="select-input"
                    style={{ width: '100%' }}
                    value={demoShop}
                    onChange={(e) => handleDemoShopChange(e.target.value)}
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
                  htmlFor="demo-name-input"
                  style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}
                >
                  Your Name
                </label>
                <input
                  id="demo-name-input"
                  className="text-input"
                  style={{ width: '100%' }}
                  value={demoName}
                  onChange={(e) => setDemoName(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ padding: '12px 18px', fontSize: '14px' }}>
                Open {activeDemoRoleObj?.label} Dashboard
                <ArrowRight size={16} />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
