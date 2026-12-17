import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Camera,
  CheckCircle2,
  FileText,
  Fuel,
  Home,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  Receipt,
  RefreshCw,
  Route,
  Shield,
  User,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { formatDateDDMMYYYY, formatINR, rupeesToPaise } from '../../shared/formulas';
import type { LanguageCode, TripStage } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { OfflineBanner, SkeletonCards, StatusText } from './ChartsAndUI';

type DriverScreen =
  | 'home'
  | 'trips'
  | 'trip_view'
  | 'add_diesel'
  | 'add_expense'
  | 'update_status'
  | 'deliver_pod'
  | 'ledger'
  | 'documents'
  | 'sos'
  | 'sync'
  | 'notifications'
  | 'profile';

export const DriverAppView: React.FC = () => {
  const {
    data,
    loading,
    role,
    setRole,
    activeDriverId,
    setActiveDriverId,
    language,
    setLanguage,
    isOfflineMode,
    setIsOfflineMode,
    offlineQueue,
    syncOfflineQueue,
    apiPost,
    showToast,
    setAuthenticated,
    t,
  } = useApp();

  const [screen, setScreen] = useState<DriverScreen>('home');
  const [selectedTripId, setSelectedTripId] = useState<string>('');

  // Diesel form (D-05)
  const [fuelForm, setFuelForm] = useState({
    litres: '',
    rate: '92.5',
    odometer: '',
    pump: 'Highway HP Pump',
    slip_url: 'diesel-slip-photo.jpg',
    is_full_tank: true,
  });

  // Expense form (D-06)
  const [expCategory, setExpCategory] = useState('Toll / FASTag');
  const [expAmount, setExpAmount] = useState('');
  const [expPhoto, setExpPhoto] = useState('expense-bill.jpg');

  // POD form (D-08)
  const [podForm, setPodForm] = useState({
    end_odometer: '',
    receiver_name: '',
    receiver_phone: '',
    shortage_rupees: '',
    pod_url: 'signed-pod-photo.jpg',
  });

  // SOS form (D-11)
  const [sosIssue, setSosIssue] = useState('Tyre burst / Mechanical issue');

  if (loading || !data) return <SkeletonCards count={4} />;

  const driver = data.drivers.find((d) => d.id === activeDriverId) || data.drivers[0];
  const myTruck = data.trucks.find((tr) => tr.id === driver?.assigned_truck_id) || data.trucks[0];
  const myTrips = data.trips.filter((tr) => tr.driver_id === driver?.id && !tr.is_deleted);
  const currentTrip = myTrips.find((tr) => tr.status === 'running') || myTrips[0];
  const activeTrip = myTrips.find((tr) => tr.id === selectedTripId) || currentTrip;
  const advBalance = driver ? data.driverBalances[driver.id] || 0 : 0;
  const hideFreight = data.activeBusiness.hide_freight_from_driver;

  const expenseCategoriesGrid = [
    { name: 'Toll / FASTag', icon: '🛣️' },
    { name: 'Food / khurak', icon: '🍛' },
    { name: 'Loading', icon: '📦' },
    { name: 'Unloading', icon: '🏗️' },
    { name: 'Tyre puncture', icon: '🛞' },
    { name: 'Police / RTO / Challan', icon: '🚔' },
    { name: 'Border / entry tax', icon: '🚧' },
    { name: 'Minor repair', icon: '🔧' },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-24">
      {/* Driver Top Header */}
      <header className="sticky top-0 z-20 bg-[#0B2A4A] text-white px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {screen !== 'home' ? (
            <button type="button" onClick={() => setScreen('home')} aria-label="Back to Driver Home" className="p-1.5 rounded-lg bg-white/10">
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : (
            <span className="w-8 h-8 rounded-lg bg-[#F59E0B] text-[#0B2A4A] flex items-center justify-center font-bold">
              <User className="w-5 h-5" />
            </span>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">{driver?.name || 'Driver'}</div>
            <div className="text-[11px] text-amber-300 font-mono-num truncate">{myTruck?.reg_no || 'No Truck'}</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsOfflineMode(!isOfflineMode)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
              isOfflineMode ? 'bg-[#F59E0B] text-[#0B2A4A]' : 'bg-white/10 text-white'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              {isOfflineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5 text-emerald-300" />}
              {isOfflineMode ? 'Offline' : 'Online'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setScreen('notifications')}
            aria-label="Driver notifications"
            className="p-2 rounded-lg bg-white/10"
          >
            <Bell className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRole('owner')}
            className="px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-semibold hover:bg-white/25"
          >
            Owner View
          </button>
        </div>
      </header>

      <OfflineBanner />

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* D-02 DRIVER HOME */}
        {screen === 'home' && (
          <>
            {/* Current Trip Card */}
            <div className="bg-[#0B2A4A] text-white rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Current Trip</span>
                <span className="font-mono-num text-amber-300 font-semibold">{currentTrip?.trip_no || 'No Active Trip'}</span>
              </div>
              {currentTrip ? (
                <>
                  <div className="text-xl font-bold">{currentTrip.from_place} → {currentTrip.to_place}</div>
                  <div className="text-xs text-slate-200">
                    Stage: <strong>{currentTrip.current_stage}</strong> · {currentTrip.material} ({currentTrip.weight_mt} MT)
                  </div>
                  <div className="text-xs text-slate-300">
                    Expected delivery: {formatDateDDMMYYYY(currentTrip.expected_delivery)}
                  </div>
                  <div className="pt-1 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTripId(currentTrip.id);
                        setScreen('trip_view');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-white/15 text-xs font-bold"
                    >
                      View Trip Details
                    </button>
                    {currentTrip.status === 'running' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPodForm((p) => ({ ...p, end_odometer: String(currentTrip.start_odometer + (currentTrip.distance_km || 500)) }));
                          setScreen('deliver_pod');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold"
                      >
                        Deliver &amp; POD
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-sm text-slate-200">Waiting for next trip assignment from owner.</div>
              )}
            </div>

            {/* 4 Extra-Large Touch Buttons (D-02) */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setFuelForm((f) => ({ ...f, odometer: String((myTruck?.current_odometer || 45000) + 250) }));
                  setScreen('add_diesel');
                }}
                className="min-h-[96px] rounded-2xl bg-[#F59E0B] text-[#0B2A4A] p-4 flex flex-col items-center justify-center gap-2 font-bold text-sm shadow-sm active:scale-[0.98]"
              >
                <Fuel className="w-7 h-7" />
                <span>{t('addDiesel')}</span>
              </button>

              <button
                type="button"
                onClick={() => setScreen('add_expense')}
                className="min-h-[96px] rounded-2xl bg-white border-2 border-[#0B2A4A] text-[#0B2A4A] p-4 flex flex-col items-center justify-center gap-2 font-bold text-sm shadow-sm active:scale-[0.98]"
              >
                <Receipt className="w-7 h-7 text-[#EA580C]" />
                <span>{t('addExpense')}</span>
              </button>

              <button
                type="button"
                onClick={() => setScreen('update_status')}
                className="min-h-[96px] rounded-2xl bg-white border border-slate-200 text-[#0B2A4A] p-4 flex flex-col items-center justify-center gap-2 font-bold text-sm shadow-sm active:scale-[0.98]"
              >
                <Navigation className="w-7 h-7 text-[#2563EB]" />
                <span>Update Status</span>
              </button>

              <button
                type="button"
                onClick={() => showToast('Calling Owner (+91 98250 11223)...', 'info')}
                className="min-h-[96px] rounded-2xl bg-emerald-50 border border-emerald-200 text-[#16A34A] p-4 flex flex-col items-center justify-center gap-2 font-bold text-sm shadow-sm active:scale-[0.98]"
              >
                <Phone className="w-7 h-7" />
                <span>Call Owner</span>
              </button>
            </div>

            {/* Advance / Wallet Balance Card */}
            <button
              type="button"
              onClick={() => setScreen('ledger')}
              className="w-full bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between text-left"
            >
              <div>
                <div className="text-xs text-slate-500 font-medium">My Advance / Cash-in-Hand</div>
                <div className="text-2xl font-bold font-mono-num text-[#0B2A4A] mt-0.5">{formatINR(advBalance)}</div>
              </div>
              <span className="text-xs font-bold text-[#2563EB]">View Ledger →</span>
            </button>

            {/* Quick Row for Docs, Sync & SOS */}
            <div className="grid grid-cols-3 gap-2.5">
              <button type="button" onClick={() => setScreen('documents')} className="bg-white rounded-xl border border-slate-200 p-3 text-center space-y-1">
                <Shield className="w-5 h-5 text-[#0B2A4A] mx-auto" />
                <div className="text-xs font-bold text-slate-800">My Docs</div>
              </button>
              <button type="button" onClick={() => setScreen('sync')} className="bg-white rounded-xl border border-slate-200 p-3 text-center space-y-1">
                <RefreshCw className="w-5 h-5 text-[#2563EB] mx-auto" />
                <div className="text-xs font-bold text-slate-800">Sync ({offlineQueue.length})</div>
              </button>
              <button type="button" onClick={() => setScreen('sos')} className="bg-red-50 rounded-xl border border-red-200 p-3 text-center space-y-1">
                <AlertTriangle className="w-5 h-5 text-[#DC2626] mx-auto" />
                <div className="text-xs font-bold text-[#DC2626]">Breakdown SOS</div>
              </button>
            </div>
          </>
        )}

        {/* D-03 MY TRIPS */}
        {screen === 'trips' && (
          <div className="space-y-3">
            <h2 className="text-base font-bold text-[#0B2A4A]">My Assigned Trips ({myTrips.length})</h2>
            {myTrips.map((tr) => (
              <button
                key={tr.id}
                type="button"
                onClick={() => {
                  setSelectedTripId(tr.id);
                  setScreen('trip_view');
                }}
                className="w-full bg-white rounded-2xl border border-slate-200 p-4 text-left space-y-1"
              >
                <div className="flex justify-between items-center">
                  <span className="text-xs font-mono-num font-bold text-[#2563EB]">{tr.trip_no}</span>
                  <StatusText tone={tr.status === 'running' ? 'info' : 'success'} label={tr.status} />
                </div>
                <div className="text-base font-bold text-[#0B2A4A]">{tr.from_place} → {tr.to_place}</div>
                <div className="text-xs text-slate-500">{formatDateDDMMYYYY(tr.start_date)} · {tr.material} ({tr.weight_mt} MT)</div>
                {!hideFreight && (
                  <div className="text-xs font-mono-num font-bold text-[#16A34A]">Freight: {formatINR(tr.freight_amount_paise)}</div>
                )}
              </button>
            ))}
          </div>
        )}

        {/* D-04 TRIP VIEW */}
        {screen === 'trip_view' && activeTrip && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="text-xs font-mono-num font-bold text-[#2563EB]">{activeTrip.trip_no}</div>
            <h2 className="text-xl font-bold text-[#0B2A4A]">{activeTrip.from_place} → {activeTrip.to_place}</h2>
            <div className="text-xs text-slate-600 space-y-1">
              <div>Material: <strong>{activeTrip.material}</strong> ({activeTrip.weight_mt} MT)</div>
              <div>Start Odometer: <strong className="font-mono-num">{activeTrip.start_odometer} km</strong></div>
              <div>Stage: <strong>{activeTrip.current_stage}</strong></div>
              {hideFreight && <div className="text-slate-400 italic">Freight rate hidden per owner setting</div>}
            </div>
            <div className="pt-2 space-y-2">
              <div className="text-xs font-bold text-[#0B2A4A]">My Expenses Added on This Trip</div>
              {data.expenses.filter((e) => e.trip_id === activeTrip.id).map((e) => (
                <div key={e.id} className="flex justify-between text-xs py-1.5 border-b border-slate-100">
                  <span>{e.category_name} ({e.approval_status})</span>
                  <span className="font-mono-num font-bold">{formatINR(e.amount_paise)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* D-05 ADD DIESEL (MANDATORY SLIP PHOTO + OFFLINE) */}
        {screen === 'add_diesel' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const litres = Number(fuelForm.litres || 0);
              const ratePaise = rupeesToPaise(Number(fuelForm.rate || 0));
              if (!fuelForm.slip_url) {
                showToast('Pump slip photo is mandatory', 'error');
                return;
              }
              await apiPost(
                '/api/fuel',
                {
                  truck_id: myTruck?.id,
                  trip_id: currentTrip?.id,
                  driver_id: driver?.id,
                  litres,
                  rate_paise: ratePaise,
                  amount_paise: Math.round(litres * ratePaise),
                  odometer: Number(fuelForm.odometer),
                  is_full_tank: fuelForm.is_full_tank,
                  payment_mode: 'Cash',
                  paid_by: 'Driver cash',
                  slip_url: fuelForm.slip_url,
                  approval_status: 'pending',
                  notes: fuelForm.pump,
                },
                { type: 'fuel', label: `Diesel ${litres}L (${myTruck?.reg_no})` }
              );
              if (!isOfflineMode) showToast('Diesel sent for owner approval');
              setScreen('home');
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0B2A4A]">Add Diesel (Pending Owner Approval)</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Litres *</label>
                <input required type="number" step="0.1" value={fuelForm.litres} onChange={(e) => setFuelForm({ ...fuelForm, litres: e.target.value })} placeholder="e.g. 120" className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base font-mono-num font-bold" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Rate / Litre (₹) *</label>
                <input required type="number" step="0.01" value={fuelForm.rate} onChange={(e) => setFuelForm({ ...fuelForm, rate: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base font-mono-num" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Odometer Reading *</label>
                <input required type="number" value={fuelForm.odometer} onChange={(e) => setFuelForm({ ...fuelForm, odometer: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base font-mono-num" />
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-semibold text-[#0B2A4A]">
                  <Camera className="w-4 h-4 text-[#EA580C]" /> Pump Slip Photo *
                </span>
                <span className="text-[#16A34A] font-bold">{fuelForm.slip_url}</span>
              </div>
            </div>
            <button type="submit" className="w-full py-3.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm">
              Save Diesel Entry
            </button>
          </form>
        )}

        {/* D-06 ADD EXPENSE (ICON GRID + OFFLINE) */}
        {screen === 'add_expense' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const amtPaise = rupeesToPaise(Number(expAmount || 0));
              if (amtPaise <= 0) return;
              await apiPost(
                '/api/expenses',
                {
                  scope: 'trip',
                  category_name: expCategory,
                  truck_id: myTruck?.id,
                  trip_id: currentTrip?.id,
                  driver_id: driver?.id,
                  amount_paise: amtPaise,
                  payment_mode: 'Cash',
                  paid_by: 'Driver',
                  bill_url: expPhoto,
                  approval_status: 'pending',
                },
                { type: 'expense', label: `${expCategory} ₹${expAmount}` }
              );
              if (!isOfflineMode) showToast('Expense sent for owner approval');
              setExpAmount('');
              setScreen('home');
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0B2A4A]">Add Trip Expense</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {expenseCategoriesGrid.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setExpCategory(c.name)}
                  className={`p-3 rounded-xl border text-left text-xs font-bold flex items-center gap-2 min-h-[52px] ${
                    expCategory === c.name ? 'bg-[#0B2A4A] text-white border-[#0B2A4A]' : 'bg-slate-50 text-slate-800 border-slate-200'
                  }`}
                >
                  <span className="text-base">{c.icon}</span>
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Amount (₹) *</label>
              <input required type="number" min="1" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="e.g. 850" className="w-full px-4 py-3 rounded-xl border border-slate-300 text-lg font-mono-num font-bold" />
            </div>
            <button type="submit" className="w-full py-3.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm">
              Submit Expense
            </button>
          </form>
        )}

        {/* D-07 UPDATE STATUS */}
        {screen === 'update_status' && currentTrip && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-lg font-bold text-[#0B2A4A]">Update Trip Stage ({currentTrip.trip_no})</h2>
            <div className="grid grid-cols-2 gap-3">
              {(['Loading', 'Loaded', 'In Transit', 'Reached', 'Unloading'] as TripStage[]).map((stage) => (
                <button
                  key={stage}
                  type="button"
                  onClick={async () => {
                    await apiPost(`/api/trips/${currentTrip.id}/stage`, { stage, note: 'Updated from Driver App' });
                    showToast(`Trip stage: ${stage}`);
                    setScreen('home');
                  }}
                  className={`min-h-[60px] rounded-xl border font-bold text-sm ${
                    currentTrip.current_stage === stage ? 'bg-[#16A34A] text-white border-[#16A34A]' : 'bg-slate-50 text-[#0B2A4A] border-slate-200'
                  }`}
                >
                  {stage}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* D-08 DELIVER & POD */}
        {screen === 'deliver_pod' && currentTrip && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost(`/api/trips/${currentTrip.id}/deliver`, {
                end_odometer: Number(podForm.end_odometer),
                pod_receiver_name: podForm.receiver_name,
                pod_receiver_phone: podForm.receiver_phone,
                shortage_amount_paise: rupeesToPaise(Number(podForm.shortage_rupees || 0)),
                pod_url: podForm.pod_url,
              });
              showToast('POD uploaded & trip marked Delivered');
              setScreen('home');
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
          >
            <h2 className="text-lg font-bold text-[#0B2A4A]">Upload POD &amp; Confirm Delivery</h2>
            <input required type="number" value={podForm.end_odometer} onChange={(e) => setPodForm({ ...podForm, end_odometer: e.target.value })} placeholder="Ending Odometer *" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            <input required value={podForm.receiver_name} onChange={(e) => setPodForm({ ...podForm, receiver_name: e.target.value })} placeholder="Receiver Name *" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <input value={podForm.receiver_phone} onChange={(e) => setPodForm({ ...podForm, receiver_phone: e.target.value })} placeholder="Receiver Phone" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <input type="number" value={podForm.shortage_rupees} onChange={(e) => setPodForm({ ...podForm, shortage_rupees: e.target.value })} placeholder="Shortage Deduction (₹, if any)" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            <button type="submit" className="w-full py-3.5 rounded-xl bg-[#16A34A] text-white font-bold text-sm">
              Submit POD
            </button>
          </form>
        )}

        {/* D-09 MY LEDGER */}
        {screen === 'ledger' && driver && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-bold text-[#0B2A4A]">My Advance &amp; Salary Ledger</h2>
              <span className="font-mono-num font-bold text-[#DC2626]">{formatINR(advBalance)}</span>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {data.driverLedger
                .filter((l) => l.driver_id === driver.id)
                .map((row) => (
                  <div key={row.id} className="py-2.5 flex justify-between">
                    <div>
                      <div className="font-semibold text-slate-800">{row.description}</div>
                      <div className="text-slate-400">{formatDateDDMMYYYY(row.entry_date)}</div>
                    </div>
                    <span className={`font-mono-num font-bold ${row.amount_paise >= 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                      {row.amount_paise >= 0 ? `+${formatINR(row.amount_paise)}` : formatINR(row.amount_paise)}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* D-10 MY DOCUMENTS */}
        {screen === 'documents' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#0B2A4A]">Licence &amp; Truck Documents (Checkpost Copy)</h2>
            <div className="p-3 rounded-xl bg-slate-50 text-xs">
              <strong>Driving Licence:</strong> {driver?.licence_no} ({driver?.licence_class}) · Valid till {formatDateDDMMYYYY(driver?.licence_expiry)}
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {data.documents
                .filter((d) => d.owner_id === myTruck?.id || d.owner_id === driver?.id)
                .map((d) => (
                  <div key={d.id} className="py-2.5 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-[#0B2A4A]">{d.doc_type}</div>
                      <div className="text-slate-500">{d.doc_no} · Exp: {formatDateDDMMYYYY(d.expiry_date)}</div>
                    </div>
                    <button type="button" onClick={() => showToast('Document shared via WhatsApp', 'info')} className="px-2.5 py-1 rounded-lg border border-slate-200 font-semibold">
                      Share
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* D-11 BREAKDOWN / SOS */}
        {screen === 'sos' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost('/api/maintenance', {
                truck_id: myTruck?.id,
                trip_id: currentTrip?.id,
                type: 'Breakdown',
                odometer: myTruck?.current_odometer || 0,
                total_amount_paise: 0,
                notes: `${sosIssue} (Live GPS shared)`,
              });
              showToast('SOS & Breakdown alert sent to Owner!');
              setScreen('home');
            }}
            className="bg-white rounded-2xl border border-red-200 p-5 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#DC2626] flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" /> Breakdown / SOS Alert
            </h2>
            <textarea rows={3} value={sosIssue} onChange={(e) => setSosIssue(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 text-sm" />
            <button type="submit" className="w-full py-3.5 rounded-xl bg-[#DC2626] text-white font-bold text-sm">
              Send Breakdown Alert + Location to Owner
            </button>
          </form>
        )}

        {/* D-12 SYNC STATUS */}
        {screen === 'sync' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-base font-bold text-[#0B2A4A]">Offline Sync Queue ({offlineQueue.length})</h2>
            {offlineQueue.length === 0 ? (
              <div className="text-xs text-[#16A34A] font-semibold">All entries are synced with server.</div>
            ) : (
              <div className="space-y-2">
                {offlineQueue.map((item) => (
                  <div key={item.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex justify-between">
                    <span className="font-bold text-[#0B2A4A]">{item.label}</span>
                    <span className="text-slate-500">Queued</span>
                  </div>
                ))}
              </div>
            )}
            <button type="button" onClick={syncOfflineQueue} className="w-full py-3 rounded-xl bg-[#0B2A4A] text-white text-sm font-bold">
              Sync Now
            </button>
          </div>
        )}

        {/* D-13 NOTIFICATIONS */}
        {screen === 'notifications' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#0B2A4A]">Notifications</h2>
            <div className="divide-y divide-slate-100 text-xs">
              {data.notifications.slice(0, 6).map((n) => (
                <div key={n.id} className="py-2.5">
                  <div className="font-bold text-[#0B2A4A]">{n.title}</div>
                  <div className="text-slate-500">{n.body}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* D-14 PROFILE & LANGUAGE */}
        {screen === 'profile' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-base font-bold text-[#0B2A4A]">Driver Profile &amp; Language</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Switch Demo Driver</label>
              <select value={activeDriverId} onChange={(e) => setActiveDriverId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
                {data.drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              {(['en', 'hi', 'gu'] as LanguageCode[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLanguage(l)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border ${language === l ? 'bg-[#F59E0B] text-[#0B2A4A] border-amber-400' : 'border-slate-200'}`}
                >
                  {l === 'en' ? 'English' : l === 'hi' ? 'हिन्दी' : 'ગુજરાતી'}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setAuthenticated(false)} className="w-full py-3 rounded-xl bg-red-50 text-[#DC2626] font-bold text-xs flex items-center justify-center gap-1.5">
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        )}
      </main>

      {/* Driver Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 grid grid-cols-4 h-16 z-20">
        {[
          { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
          { id: 'trips', label: 'My Trips', icon: <Route className="w-5 h-5" /> },
          { id: 'ledger', label: 'My Ledger', icon: <Wallet className="w-5 h-5" /> },
          { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
        ].map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setScreen(tb.id as DriverScreen)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              screen === tb.id ? 'text-[#0B2A4A]' : 'text-slate-500'
            }`}
          >
            <span className={screen === tb.id ? 'text-[#F59E0B]' : ''}>{tb.icon}</span>
            <span>{tb.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
