import React, { useState } from 'react';
import {
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CheckSquare,
  ChevronDown,
  FileText,
  Fuel,
  HelpCircle,
  Home,
  LayoutGrid,
  MapPin,
  Plus,
  Receipt,
  Route,
  Settings,
  Shield,
  Truck,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { LanguageCode, UserRole } from '../../shared/types';
import { type MainTab, type DateRangePreset, useApp } from '../context/AppContext';
import { OfflineBanner } from './ChartsAndUI';

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    data,
    nav,
    navigate,
    t,
    role,
    setRole,
    language,
    setLanguage,
    businessId,
    setBusinessId,
    dateRange,
    setDateRange,
    isOfflineMode,
    setIsOfflineMode,
    quickAddOpen,
    setQuickAddOpen,
    openHelp,
    can,
  } = useApp();

  const [bizSwitcherOpen, setBizSwitcherOpen] = useState(false);

  const unreadCount = (data?.notifications || []).filter((n) => !n.is_read).length;
  const pendingApprovalsCount =
    (data?.fuelEntries || []).filter((f) => f.approval_status === 'pending').length +
    (data?.expenses || []).filter((e) => e.approval_status === 'pending').length;

  const primaryTabs: Array<{ id: MainTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t('navHome'), icon: <Home className="w-5 h-5" /> },
    { id: 'trips', label: t('navTrips'), icon: <Route className="w-5 h-5" /> },
    { id: 'fleet', label: t('navFleet'), icon: <Truck className="w-5 h-5" /> },
    { id: 'khata', label: t('navKhata'), icon: <BookOpen className="w-5 h-5" /> },
    { id: 'more', label: t('navMore'), icon: <LayoutGrid className="w-5 h-5" /> },
  ];

  const dateLabels: Record<DateRangePreset, string> = {
    today: 'Today',
    yesterday: 'Yesterday',
    this_week: 'This week',
    this_month: 'This month',
    last_month: 'Last month',
    all: 'All time',
    custom: 'Custom',
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex">
      {/* Desktop Sidebar (Accountant & Owner workspace) */}
      <aside className="hidden md:flex md:w-[252px] md:flex-col md:fixed md:inset-y-0 bg-[#0B2A4A] text-white z-30 no-print">
        <div className="px-4 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B] text-[#0B2A4A] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <span className="font-bold text-base tracking-tight whitespace-nowrap">{t('appName')}</span>
          </div>

          {/* S-12 Business Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setBizSwitcherOpen(!bizSwitcherOpen)}
              className="w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-between text-left text-xs font-semibold transition-colors"
            >
              <span className="truncate flex items-center gap-2">
                <Building2 className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                {data?.activeBusiness?.name || 'Patel Roadlines'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-300" />
            </button>

            {bizSwitcherOpen && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white text-slate-900 rounded-xl border border-slate-200 shadow-lg py-1 z-50">
                {(data?.businesses || []).map((biz) => (
                  <button
                    key={biz.id}
                    type="button"
                    onClick={() => {
                      setBusinessId(biz.id);
                      setBizSwitcherOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 ${
                      biz.id === businessId ? 'font-bold text-[#0B2A4A] bg-amber-50' : 'text-slate-700'
                    }`}
                  >
                    <span className="truncate">{biz.name}</span>
                    <span className="text-[10px] text-slate-500">{biz.city}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Primary & Quick Module Nav */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div className="space-y-1">
            {primaryTabs.map((tab) => {
              const active = nav.tab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigate(tab.id, 'main')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    active ? 'bg-[#F59E0B] text-[#0B2A4A]' : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-white/10 space-y-1">
            <div className="px-3 text-[11px] font-medium text-slate-400 mb-1.5">Operations &amp; Accounting</div>
            <button
              type="button"
              onClick={() => navigate('fleet', 'diesel')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium ${
                nav.subView === 'diesel' ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Fuel className="w-4 h-4 text-[#F59E0B]" />
              <span>Diesel &amp; Mileage</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('fleet', 'expenses')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium ${
                nav.subView === 'expenses' ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Receipt className="w-4 h-4 text-[#F59E0B]" />
              <span>Expenses &amp; FASTag</span>
            </button>
            {can('approvals', 'view') && (
              <button
                type="button"
                onClick={() => navigate('more', 'approvals')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium ${
                  nav.subView === 'approvals' ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <CheckSquare className="w-4 h-4 text-[#F59E0B]" />
                  <span>Approvals</span>
                </span>
                {pendingApprovalsCount > 0 && (
                  <span className="font-mono-num text-[11px] font-bold text-[#F59E0B]">{pendingApprovalsCount}</span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('more', 'documents')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium ${
                nav.subView === 'documents' ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Shield className="w-4 h-4 text-[#F59E0B]" />
              <span>Document Vault</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('more', 'invoices')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium ${
                nav.subView === 'invoices' ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <FileText className="w-4 h-4 text-[#F59E0B]" />
              <span>Invoices &amp; Bilty</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('more', 'gps')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium ${
                nav.subView === 'gps' ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <MapPin className="w-4 h-4 text-[#F59E0B]" />
              <span>GPS Live Map</span>
            </button>
          </div>
        </nav>

        {/* Bottom Role & Language Controls */}
        <div className="p-3 border-t border-white/10 space-y-2.5 bg-[#082039]">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sidebar-role" className="text-[11px] text-slate-300">Role</label>
            <select
              id="sidebar-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="bg-white/10 text-white text-xs font-semibold rounded-lg px-2 py-1 border border-white/15 outline-none"
            >
              <option value="owner" className="text-slate-900">Owner</option>
              <option value="manager" className="text-slate-900">Manager</option>
              <option value="accountant" className="text-slate-900">Accountant</option>
              <option value="driver" className="text-slate-900">Driver App</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sidebar-lang" className="text-[11px] text-slate-300">Language</label>
            <select
              id="sidebar-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="bg-white/10 text-white text-xs font-semibold rounded-lg px-2 py-1 border border-white/15 outline-none"
            >
              <option value="en" className="text-slate-900">English</option>
              <option value="hi" className="text-slate-900">हिन्दी</option>
              <option value="gu" className="text-slate-900">ગુજરાતી</option>
            </select>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-[252px] flex flex-col min-w-0">
        {/* Top Bar (3-zone contract) */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-4 no-print">
          {/* Zone 1: Active Business / Title */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="md:hidden w-7 h-7 rounded-lg bg-[#0B2A4A] text-[#F59E0B] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </span>
            <h1 className="text-sm sm:text-base font-bold text-[#0B2A4A] truncate whitespace-nowrap">
              {data?.activeBusiness?.name || t('appName')}
            </h1>
          </div>

          {/* Zone 2: Date Range & Utility Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label="Date range"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
                className="bg-transparent font-semibold text-slate-700 outline-none"
              >
                {Object.entries(dateLabels).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setIsOfflineMode(!isOfflineMode)}
              title={isOfflineMode ? 'Switch Online' : 'Simulate Offline Mode'}
              aria-label="Toggle offline mode"
              className={`p-2 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                isOfflineMode
                  ? 'bg-amber-50 border-amber-300 text-[#EA580C]'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {isOfflineMode ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4 text-[#16A34A]" />}
              <span className="hidden lg:inline">{isOfflineMode ? 'Offline' : 'Online'}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('more', 'notifications')}
              aria-label="Notifications"
              className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openHelp(nav.tab)}
              aria-label="Help video tip"
              className="hidden sm:flex p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>

          {/* Zone 3: Single Primary Action (hidden on xs where floating + FAB sits bottom-right) */}
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="hidden sm:flex px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold hover:bg-amber-400 transition-colors items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('quickAdd')}</span>
          </button>
        </header>

        <OfflineBanner />

        <main className="flex-1 p-4 sm:p-6 pb-24 md:pb-8 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Floating (+) Button & 5-Tab Bottom Navigation */}
      <div className="md:hidden no-print">
        {(nav.tab === 'home' || nav.tab === 'trips' || nav.tab === 'khata') && (
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            aria-label="Quick add entry"
            className="fixed bottom-20 right-4 z-30 w-13 h-13 rounded-2xl bg-[#F59E0B] text-[#0B2A4A] shadow-lg flex items-center justify-center border border-amber-300"
          >
            <Plus className="w-6 h-6" />
          </button>
        )}

        <nav className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-16">
          {primaryTabs.map((tab) => {
            const active = nav.tab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id, 'main')}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  active ? 'text-[#0B2A4A]' : 'text-slate-500'
                }`}
              >
                <span className={active ? 'text-[#F59E0B]' : ''}>{tab.icon}</span>
                <span className="truncate max-w-full px-1">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* S-10 Quick Add Bottom Sheet / Modal */}
      {quickAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B2A4A]">{t('quickAdd')}</h3>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                aria-label="Close quick add"
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {can('trips', 'add') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate('trips', 'create');
                  }}
                  className="p-4 rounded-xl border border-slate-200 hover:border-[#0B2A4A] hover:bg-slate-50 text-left space-y-1.5 min-h-[72px]"
                >
                  <Route className="w-5 h-5 text-[#F59E0B]" />
                  <div className="text-sm font-bold text-slate-900">{t('newTrip')}</div>
                </button>
              )}
              {can('diesel', 'add') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate('fleet', 'add_diesel');
                  }}
                  className="p-4 rounded-xl border border-slate-200 hover:border-[#0B2A4A] hover:bg-slate-50 text-left space-y-1.5 min-h-[72px]"
                >
                  <Fuel className="w-5 h-5 text-[#2563EB]" />
                  <div className="text-sm font-bold text-slate-900">{t('addDiesel')}</div>
                </button>
              )}
              {can('expenses', 'add') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate('fleet', 'add_expense');
                  }}
                  className="p-4 rounded-xl border border-slate-200 hover:border-[#0B2A4A] hover:bg-slate-50 text-left space-y-1.5 min-h-[72px]"
                >
                  <Receipt className="w-5 h-5 text-[#EA580C]" />
                  <div className="text-sm font-bold text-slate-900">{t('addExpense')}</div>
                </button>
              )}
              {can('payments', 'add') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate('khata', 'receive_payment');
                  }}
                  className="p-4 rounded-xl border border-slate-200 hover:border-[#0B2A4A] hover:bg-slate-50 text-left space-y-1.5 min-h-[72px]"
                >
                  <Wallet className="w-5 h-5 text-[#16A34A]" />
                  <div className="text-sm font-bold text-slate-900">{t('receivePayment')}</div>
                </button>
              )}
              {can('salary_advance', 'add') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate('khata', 'driver_advance');
                  }}
                  className="p-4 rounded-xl border border-slate-200 hover:border-[#0B2A4A] hover:bg-slate-50 text-left space-y-1.5 min-h-[72px]"
                >
                  <Users className="w-5 h-5 text-[#0B2A4A]" />
                  <div className="text-sm font-bold text-slate-900">{t('driverAdvance')}</div>
                </button>
              )}
              {can('settings', 'view') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate('more', 'settings');
                  }}
                  className="p-4 rounded-xl border border-slate-200 hover:border-[#0B2A4A] hover:bg-slate-50 text-left space-y-1.5 min-h-[72px]"
                >
                  <Settings className="w-5 h-5 text-slate-600" />
                  <div className="text-sm font-bold text-slate-900">{t('settings')}</div>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
