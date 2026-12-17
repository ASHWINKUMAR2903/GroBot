import React from 'react';
import { GrobotProvider, useGrobot } from './context/GrobotContext';
import LoginView from './components/LoginView';
import ShopkeeperPortal from './portals/ShopkeeperPortal';
import AdminPortal from './portals/AdminPortal';
import TechnicianPortal from './portals/TechnicianPortal';

function GrobotRouter() {
  const { user, authChecking } = useGrobot();

  if (authChecking) {
    return (
      <div className="login-page">
        <div className="card" style={{ padding: '28px 36px', textAlign: 'center' }}>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--grobot-forest)' }}>
            Verifying secure session...
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  if (user.role === 'admin') {
    return <AdminPortal />;
  }

  if (user.role === 'technician') {
    return <TechnicianPortal />;
  }

  return <ShopkeeperPortal />;
}

export default function App() {
  return (
    <GrobotProvider>
      <GrobotRouter />
    </GrobotProvider>
  );
}
