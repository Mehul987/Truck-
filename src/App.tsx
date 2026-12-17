/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { GlobalOverlays } from './components/ChartsAndUI';
import { OnboardingAuth } from './components/OnboardingAuth';
import { LayoutShell } from './components/LayoutShell';
import { DashboardView } from './components/DashboardView';
import { TripsModule } from './components/TripsModule';
import { FleetModule } from './components/FleetModule';
import { KhataModule } from './components/KhataModule';
import { MoreModules } from './components/MoreModules';
import { DriverAppView } from './components/DriverAppView';

const AppRouter: React.FC = () => {
  const { authenticated, role, nav } = useApp();

  if (!authenticated) {
    return (
      <>
        <OnboardingAuth />
        <GlobalOverlays />
      </>
    );
  }

  if (role === 'driver') {
    return (
      <>
        <DriverAppView />
        <GlobalOverlays />
      </>
    );
  }

  return (
    <>
      <LayoutShell>
        {nav.tab === 'home' && <DashboardView />}
        {nav.tab === 'trips' && <TripsModule />}
        {nav.tab === 'fleet' && <FleetModule />}
        {nav.tab === 'khata' && <KhataModule />}
        {nav.tab === 'more' && <MoreModules />}
      </LayoutShell>
      <GlobalOverlays />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
