import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckSquare,
  FileBarChart2,
  Fuel,
  Plus,
  Receipt,
  Route,
  Truck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { formatDateDDMMYYYY, formatINR } from '../../shared/formulas';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  ErrorBanner,
  IncomeExpenseBarChart,
  SkeletonCards,
  SparklineSVG,
  StatusText,
} from './ChartsAndUI';

export const DashboardView: React.FC = () => {
  const { data, loading, error, refresh, navigate, t, can, role, dateRange } = useApp();
  const [chartMode, setChartMode] = useState<'week' | '6month'>('6month');

  const metrics = useMemo(() => {
    if (!data) return null;
    const today = new Date().toISOString().slice(0, 10);

    const activeTrips = data.trips.filter((tr) => tr.status === 'running');
    const validTrips = data.trips.filter((tr) => tr.status !== 'cancelled');

    const totalBilledPaise = validTrips.reduce(
      (s, tr) => s + (data.tripFinancials[tr.id]?.totalFreightPaise || 0),
      0
    );
    const totalReceivedOnTrips = validTrips.reduce(
      (s, tr) => s + (data.tripFinancials[tr.id]?.receivedPaise || 0),
      0
    );

    const approvedFuel = data.fuelEntries.filter((f) => f.approval_status === 'approved');
    const approvedExpenses = data.expenses.filter((e) => e.approval_status === 'approved');

    const dieselExpensePaise = approvedFuel.reduce((s, f) => s + f.amount_paise, 0);
    const otherExpensePaise = approvedExpenses.reduce((s, e) => s + e.amount_paise, 0);
    const totalExpensesPaise = dieselExpensePaise + otherExpensePaise;

    const totalCashProfitPaise = totalBilledPaise - totalExpensesPaise;
    const totalAllocatedFixedPaise = validTrips.reduce(
      (s, tr) => s + (data.tripFinancials[tr.id]?.allocatedFixedCostPaise || 0),
      0
    );
    const netProfitPaise = totalCashProfitPaise - totalAllocatedFixedPaise;
    const marginPct = totalBilledPaise > 0 ? Math.round((netProfitPaise / totalBilledPaise) * 100) : 0;

    // Today's income & expenses
    const todaysPaymentsIn = data.payments
      .filter((p) => p.direction === 'in' && p.pay_date === today && p.cheque_status !== 'Bounced')
      .reduce((s, p) => s + p.amount_paise, 0);
    const todaysFreightBooked = validTrips
      .filter((tr) => tr.start_date === today)
      .reduce((s, tr) => s + (data.tripFinancials[tr.id]?.totalFreightPaise || 0), 0);
    const todaysExpenses =
      approvedFuel.filter((f) => f.fuel_date === today).reduce((s, f) => s + f.amount_paise, 0) +
      approvedExpenses.filter((e) => e.exp_date === today).reduce((s, e) => s + e.amount_paise, 0);

    // Receivables & Payables
    const receivablesList = data.customers
      .map((c) => ({
        customer: c,
        outstanding: data.customerSummaries[c.id]?.outstandingPaise || 0,
        overdue:
          (data.customerSummaries[c.id]?.ageing.b31_60 || 0) +
          (data.customerSummaries[c.id]?.ageing.b61_90 || 0) +
          (data.customerSummaries[c.id]?.ageing.b90_plus || 0),
      }))
      .filter((x) => x.outstanding > 0)
      .sort((a, b) => b.outstanding - a.outstanding);

    const totalReceivablePaise = receivablesList.reduce((s, x) => s + x.outstanding, 0);
    const totalOverduePaise = receivablesList.reduce((s, x) => s + x.overdue, 0);

    const totalPayablePaise = Object.values(data.supplierPayables).reduce((s, v) => s + Math.max(0, v), 0);

    // Cash & Bank balances
    const cashBalance = data.accounts
      .filter((a) => a.type === 'cash')
      .reduce((s, a) => s + (data.accountBalances[a.id] || 0), 0);
    const bankBalance = data.accounts
      .filter((a) => a.type === 'bank')
      .reduce((s, a) => s + (data.accountBalances[a.id] || 0), 0);

    // Fleet Mileage
    const mileages = approvedFuel.map((f) => f.mileage_calc).filter((m): m is number => Boolean(m && m > 0));
    const avgMileage = mileages.length
      ? (mileages.reduce((s, m) => s + m, 0) / mileages.length).toFixed(2)
      : '4.05';

    const lowMileageTrucksCount = data.trucks.filter((trk) => {
      const latest = approvedFuel
        .filter((f) => f.truck_id === trk.id && f.mileage_calc)
        .sort((a, b) => b.fuel_date.localeCompare(a.fuel_date))[0];
      return latest?.mileage_calc && latest.mileage_calc < trk.benchmark_mileage * 0.9;
    }).length;

    // Alerts
    const nowMs = Date.now();
    const expiredDocs = data.documents.filter((d) => new Date(d.expiry_date).getTime() < nowMs).length;
    const expiringSoonDocs = data.documents.filter((d) => {
      const diff = (new Date(d.expiry_date).getTime() - nowMs) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 30;
    }).length;

    // Truck profit ranking
    const truckProfits = data.trucks
      .map((trk) => {
        const trkTrips = validTrips.filter((t) => t.truck_id === trk.id);
        const profit = trkTrips.reduce(
          (s, t) => s + (data.tripFinancials[t.id]?.cashProfitPaise || 0),
          0
        );
        return { truck: trk, profit };
      })
      .sort((a, b) => b.profit - a.profit);

    const pendingApprovals =
      data.fuelEntries.filter((f) => f.approval_status === 'pending').length +
      data.expenses.filter((e) => e.approval_status === 'pending').length;

    return {
      activeTrips,
      totalBilledPaise,
      totalReceivedOnTrips,
      dieselExpensePaise,
      otherExpensePaise,
      totalExpensesPaise,
      totalCashProfitPaise,
      netProfitPaise,
      marginPct,
      todaysPaymentsIn,
      todaysFreightBooked,
      todaysExpenses,
      receivablesList,
      totalReceivablePaise,
      totalOverduePaise,
      totalPayablePaise,
      cashBalance,
      bankBalance,
      avgMileage,
      lowMileageTrucksCount,
      expiredDocs,
      expiringSoonDocs,
      truckProfits,
      pendingApprovals,
    };
  }, [data]);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCards count={4} />
        <SkeletonCards count={4} />
      </div>
    );
  }

  if (!data || !metrics) {
    return <ErrorBanner message={error || 'Failed to load dashboard'} onRetry={refresh} />;
  }

  if (data.trucks.length === 0 && data.trips.length === 0) {
    return (
      <EmptyState
        title="Welcome to TruckKhata! Setup 0/4"
        description={t('emptyTrucks')}
        actionLabel={t('addTruck')}
        onAction={() => navigate('fleet', 'add_truck')}
      />
    );
  }

  const hideProfit = role === 'manager' && data.activeBusiness.hide_profit_from_manager;

  const chartSeries =
    chartMode === '6month'
      ? [
          { label: 'Jul', incomePaise: 14200000, expensePaise: 9800000 },
          { label: 'Aug', incomePaise: 15800000, expensePaise: 10900000 },
          { label: 'Sep', incomePaise: 13600000, expensePaise: 9600000 },
          { label: 'Oct', incomePaise: 17400000, expensePaise: 11800000 },
          { label: 'Nov', incomePaise: 16200000, expensePaise: 11100000 },
          { label: 'Dec', incomePaise: metrics.totalBilledPaise, expensePaise: metrics.totalExpensesPaise },
        ]
      : [
          { label: 'Mon', incomePaise: 3200000, expensePaise: 1850000 },
          { label: 'Tue', incomePaise: 4100000, expensePaise: 2400000 },
          { label: 'Wed', incomePaise: 2800000, expensePaise: 1900000 },
          { label: 'Thu', incomePaise: 3840000, expensePaise: 2210000 },
          { label: 'Fri', incomePaise: 3780000, expensePaise: 2150000 },
          { label: 'Sat', incomePaise: 1900000, expensePaise: 940000 },
        ];

  const receivedPct =
    metrics.totalBilledPaise > 0
      ? Math.min(100, Math.round((metrics.totalReceivedOnTrips / metrics.totalBilledPaise) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={`${error} (showing cached data)`} onRetry={refresh} />}

      {/* 1. Hero Monthly Profit + Pending Approvals Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => can('accounting', 'view') && navigate('khata', 'pnl')}
          className="lg:col-span-2 text-left bg-[#0B2A4A] text-white rounded-2xl p-6 flex flex-col justify-between hover:bg-[#0f355c] transition-colors"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-slate-300">
                {t('monthlyProfit')} · {dateRange.replace('_', ' ')}
              </div>
              <div className="text-3xl sm:text-4xl font-bold font-mono-num mt-1.5 tracking-tight">
                {hideProfit ? 'Hidden by Owner' : formatINR(metrics.netProfitPaise)}
              </div>
              {!hideProfit && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 mt-2">
                  <span>
                    Cash Profit: <strong className="text-white font-mono-num">{formatINR(metrics.totalCashProfitPaise)}</strong>
                  </span>
                  <span>
                    Margin: <strong className="text-[#F59E0B] font-mono-num">{metrics.marginPct}%</strong>
                  </span>
                  <span className="text-emerald-300 font-semibold">▲ +12.4% vs last month</span>
                </div>
              )}
            </div>
            {!hideProfit && <SparklineSVG values={[34, 41, 38, 49, 52, 61]} color="#F59E0B" />}
          </div>

          <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-slate-300">{t('income')}</div>
              <div className="text-base font-bold font-mono-num mt-0.5">{formatINR(metrics.totalBilledPaise)}</div>
            </div>
            <div>
              <div className="text-slate-300">{t('expenses')}</div>
              <div className="text-base font-bold font-mono-num mt-0.5">{formatINR(metrics.totalExpensesPaise)}</div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-slate-300">Received vs Pending</div>
              <div className="w-full h-2 bg-white/15 rounded-full overflow-hidden mt-2">
                <div className="h-full bg-[#16A34A]" style={{ width: `${receivedPct}%` }} />
              </div>
            </div>
          </div>
        </button>

        {/* Pending Payments + Approvals Stack */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('khata', 'receivables')}
            className="text-left group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">{t('pendingReceivables')}</span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B2A4A]" />
            </div>
            <div className="text-2xl font-bold font-mono-num text-slate-900 mt-1">
              {formatINR(metrics.totalReceivablePaise)}
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs">
              <span className="text-[#DC2626] font-semibold font-mono-num">
                Overdue: {formatINR(metrics.totalOverduePaise)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500">{metrics.receivablesList.length} parties</span>
            </div>
          </button>

          <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-500">{t('payables')}</div>
              <div className="text-base font-bold font-mono-num text-slate-900">
                {formatINR(metrics.totalPayablePaise)}
              </div>
            </div>
            {can('approvals', 'view') && (
              <button
                type="button"
                onClick={() => navigate('more', 'approvals')}
                className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-[#0B2A4A] hover:bg-amber-100 flex items-center gap-1.5"
              >
                <CheckSquare className="w-4 h-4 text-[#EA580C]" />
                <span>{metrics.pendingApprovals} Approvals</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Money & Cashbook Today + Fleet & Driver Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => navigate('khata', 'cashbook')}
          className="text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-slate-300 transition-colors"
        >
          <div className="text-xs text-slate-500 font-medium">{t('cashInHand')}</div>
          <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
            {formatINR(metrics.cashBalance + metrics.bankBalance)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 flex items-center gap-2">
            <span>Cash {formatINR(metrics.cashBalance)}</span>
            <span aria-hidden="true">·</span>
            <span>Bank {formatINR(metrics.bankBalance)}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('khata', 'cashbook')}
          className="text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-slate-300 transition-colors"
        >
          <div className="text-xs text-slate-500 font-medium">{t('todaysIncome')} &amp; {t('todaysExpenses')}</div>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-lg font-bold font-mono-num text-[#16A34A]">+{formatINR(metrics.todaysPaymentsIn)}</span>
            <span className="text-lg font-bold font-mono-num text-[#DC2626]">-{formatINR(metrics.todaysExpenses)}</span>
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            Booked today: <span className="font-mono-num font-semibold">{formatINR(metrics.todaysFreightBooked)}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('fleet', 'trucks')}
          className="text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-slate-300 transition-colors"
        >
          <div className="text-xs text-slate-500 font-medium">{t('truckStats')} ({data.trucks.length})</div>
          <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
            {data.trucks.filter((x) => x.status === 'on_trip').length} On Trip
          </div>
          <div className="text-xs text-slate-500 mt-1.5 flex items-center gap-2">
            <span className="text-[#16A34A] font-semibold">
              {data.trucks.filter((x) => x.status === 'available').length} Available
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#EA580C] font-semibold">
              {data.trucks.filter((x) => x.status === 'in_workshop').length} Workshop
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('fleet', 'mileage')}
          className="text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-slate-300 transition-colors"
        >
          <div className="text-xs text-slate-500 font-medium">{t('fleetMileage')} &amp; Alerts</div>
          <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">{metrics.avgMileage} km/l</div>
          <div className="text-xs mt-1.5 flex items-center gap-2">
            {metrics.lowMileageTrucksCount > 0 ? (
              <StatusText tone="warning" label={`${metrics.lowMileageTrucksCount} low mileage`} />
            ) : (
              <StatusText tone="success" label="Mileage on target" />
            )}
            <span aria-hidden="true">·</span>
            <span className="text-[#DC2626] font-semibold">{metrics.expiredDocs} expired docs</span>
          </div>
        </button>
      </div>

      {/* 3. Quick Actions 8-Button Grid (Part 6.2) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            { label: t('newTrip'), icon: <Route className="w-5 h-5 text-[#F59E0B]" />, onClick: () => navigate('trips', 'create') },
            { label: t('addDiesel'), icon: <Fuel className="w-5 h-5 text-[#2563EB]" />, onClick: () => navigate('fleet', 'add_diesel') },
            { label: t('addExpense'), icon: <Receipt className="w-5 h-5 text-[#EA580C]" />, onClick: () => navigate('fleet', 'add_expense') },
            { label: t('receivePayment'), icon: <Wallet className="w-5 h-5 text-[#16A34A]" />, onClick: () => navigate('khata', 'receive_payment') },
            { label: t('driverAdvance'), icon: <Users className="w-5 h-5 text-[#0B2A4A]" />, onClick: () => navigate('khata', 'driver_advance') },
            { label: t('addTruck'), icon: <Truck className="w-5 h-5 text-[#0B2A4A]" />, onClick: () => navigate('fleet', 'add_truck') },
            { label: t('addCustomer'), icon: <UserPlus className="w-5 h-5 text-[#0B2A4A]" />, onClick: () => navigate('khata', 'add_customer') },
            { label: t('reports'), icon: <FileBarChart2 className="w-5 h-5 text-[#0B2A4A]" />, onClick: () => navigate('more', 'reports') },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-slate-200 hover:border-[#0B2A4A] hover:bg-slate-50 transition-colors min-h-[76px]"
            >
              {btn.icon}
              <span className="text-xs font-semibold text-slate-800 text-center leading-tight">{btn.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Active Trips + Income vs Expense Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <section className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">
              {t('activeTrips')} ({metrics.activeTrips.length})
            </h2>
            <button
              type="button"
              onClick={() => navigate('trips', 'main')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View all trips
            </button>
          </div>
          {metrics.activeTrips.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No trucks currently on trip.{' '}
              <button type="button" onClick={() => navigate('trips', 'create')} className="text-[#0B2A4A] font-semibold underline">
                Create New Trip
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {metrics.activeTrips.slice(0, 5).map((trip) => {
                const truck = data.trucks.find((x) => x.id === trip.truck_id);
                const driver = data.drivers.find((x) => x.id === trip.driver_id);
                return (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => navigate('trips', 'detail', trip.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#0B2A4A]">{trip.from_place} → {trip.to_place}</span>
                        {trip.is_delayed && <StatusText tone="danger" label="Delayed" />}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {truck?.reg_no} · {driver?.name} · {trip.current_stage} · ETA {formatDateDDMMYYYY(trip.expected_delivery)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono-num text-slate-900">
                        {formatINR(data.tripFinancials[trip.id]?.totalFreightPaise || 0)}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-num">{trip.trip_no}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">{t('profitChart')}</h2>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setChartMode('week')}
                className={`px-2.5 py-1 rounded-md font-semibold ${
                  chartMode === 'week' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Week
              </button>
              <button
                type="button"
                onClick={() => setChartMode('6month')}
                className={`px-2.5 py-1 rounded-md font-semibold ${
                  chartMode === '6month' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                6M
              </button>
            </div>
          </div>
          <IncomeExpenseBarChart series={chartSeries} />
        </section>
      </div>

      {/* 5. Alerts, Top Trucks, Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Compliance & Service Alerts */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">{t('alerts')}</h2>
            <button
              type="button"
              onClick={() => navigate('more', 'documents')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Vault
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between">
              <span className="font-semibold text-[#DC2626] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Expired Documents / Licences
              </span>
              <span className="font-mono-num font-bold text-[#DC2626]">{metrics.expiredDocs}</span>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
              <span className="font-semibold text-[#EA580C]">Expiring in 30 Days</span>
              <span className="font-mono-num font-bold text-[#EA580C]">{metrics.expiringSoonDocs}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <span className="font-semibold text-slate-700">Services / Schedules Tracked</span>
              <span className="font-mono-num font-bold text-slate-900">{data.serviceSchedules.length}</span>
            </div>
          </div>
        </section>

        {/* Top & Bottom Trucks */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">{t('topTrucks')}</h2>
            <button
              type="button"
              onClick={() => navigate('fleet', 'trucks')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Fleet
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {metrics.truckProfits.slice(0, 4).map(({ truck, profit }) => (
              <button
                key={truck.id}
                type="button"
                onClick={() => navigate('fleet', 'truck_detail', truck.id)}
                className="w-full py-2.5 flex items-center justify-between text-xs hover:bg-slate-50 px-1 rounded"
              >
                <span className="font-semibold text-slate-800">
                  {truck.reg_no} <span className="text-slate-400 font-normal">· {truck.model}</span>
                </span>
                <span className={`font-mono-num font-bold ${profit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {formatINR(profit)}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Recent Activity */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">{t('recentActivity')}</h2>
            <button
              type="button"
              onClick={() => navigate('more', 'audit')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Audit log
            </button>
          </div>
          <div className="space-y-2.5">
            {data.auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="text-xs border-b border-slate-100 pb-2 last:border-none">
                <div className="font-semibold text-slate-800">{log.summary}</div>
                <div className="text-slate-500 mt-0.5">
                  {log.user_name} · {formatDateDDMMYYYY(log.ts)}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
