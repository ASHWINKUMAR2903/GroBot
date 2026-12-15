import React from 'react';
import { GrobotProvider, useGrobot } from './context/GrobotContext';
import LoginView from './components/LoginView';
import ShopkeeperPortal from './portals/ShopkeeperPortal';
import AdminPortal from './portals/AdminPortal';
import TechnicianPortal from './portals/TechnicianPortal';

function GrobotRouter() {
  const { user } = useGrobot();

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
