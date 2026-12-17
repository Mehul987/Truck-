import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Fuel,
  Plus,
  Receipt,
  Upload,
} from 'lucide-react';
import {
  calculateMileageVariance,
  formatDateDDMMYYYY,
  formatINR,
  rupeesToPaise,
} from '../../shared/formulas';
import { useApp } from '../context/AppContext';
import { CategoryDonutChart, StatusText, VoiceInputButton } from './ChartsAndUI';

export const FuelExpensesModule: React.FC = () => {
  const { data, nav, navigate, apiPost, showToast, can } = useApp();

  // Add Diesel State (S-56)
  const [dieselTruckId, setDieselTruckId] = useState(nav.preFill?.truckId || '');
  const [dieselTripId, setDieselTripId] = useState(nav.preFill?.tripId || '');
  const [dieselSupplierId, setDieselSupplierId] = useState('');
  const [dieselDate, setDieselDate] = useState(new Date().toISOString().slice(0, 10));
  const [dieselLitres, setDieselLitres] = useState('120');
  const [dieselRate, setDieselRate] = useState('91.50');
  const [dieselOdo, setDieselOdo] = useState('');
  const [dieselFullTank, setDieselFullTank] = useState(true);
  const [dieselPayMode, setDieselPayMode] = useState<'Cash' | 'Credit at pump' | 'Fuel card' | 'UPI'>('Cash');
  const [dieselPaidBy, setDieselPaidBy] = useState<'Owner' | 'Driver cash'>('Owner');
  const [dieselSlip, setDieselSlip] = useState('slip-attached-demo');
  const [dieselNotes, setDieselNotes] = useState('');

  // Add Expense State (S-64)
  const [expScope, setExpScope] = useState<'trip' | 'truck' | 'business'>(nav.preFill?.tripId ? 'trip' : 'trip');
  const [expCategoryId, setExpCategoryId] = useState('cat-toll');
  const [expTruckId, setExpTruckId] = useState(nav.preFill?.truckId || '');
  const [expTripId, setExpTripId] = useState(nav.preFill?.tripId || '');
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expAmount, setExpAmount] = useState('');
  const [expPayMode, setExpPayMode] = useState<'Cash' | 'UPI' | 'Fuel card' | 'Bank transfer'>('Cash');
  const [expPaidBy, setExpPaidBy] = useState<'Owner' | 'Driver' | 'Credit'>('Owner');
  const [expNotes, setExpNotes] = useState('');

  // FASTag CSV Paste (S-65)
  const [fastagText, setFastagText] = useState(
    'GJ36AB4521,FTX-998801,2026-12-16T09:15:00,Bharuch Toll Plaza,485\nGJ12AB1234,FTX-998802,2026-12-16T11:30:00,Vasai Creek Toll,390'
  );
  const [newCatName, setNewCatName] = useState('');

  const dieselSummary = useMemo(() => {
    if (!data) return null;
    const approved = data.fuelEntries.filter((f) => f.approval_status === 'approved');
    const totalLitres = approved.reduce((s, f) => s + f.litres, 0);
    const totalSpent = approved.reduce((s, f) => s + f.amount_paise, 0);
    const avgRate = totalLitres > 0 ? Math.round(totalSpent / totalLitres) : 0;
    const mileages = approved.map((f) => f.mileage_calc).filter((m): m is number => Boolean(m && m > 0));
    const avgMileage = mileages.length ? (mileages.reduce((s, m) => s + m, 0) / mileages.length).toFixed(2) : '4.00';
    return { totalLitres, totalSpent, avgRate, avgMileage };
  }, [data]);

  if (!data) return null;

  const isDieselGroup = ['diesel', 'add_diesel', 'mileage', 'pumps', 'depot_diesel'].includes(nav.subView);

  const SubNavBar = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {isDieselGroup ? (
          <>
            <button type="button" onClick={() => navigate('fleet', 'diesel')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${nav.subView === 'diesel' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>Diesel Overview</button>
            <button type="button" onClick={() => navigate('fleet', 'mileage')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${nav.subView === 'mileage' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>Mileage Dashboard</button>
            <button type="button" onClick={() => navigate('fleet', 'pumps')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${nav.subView === 'pumps' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>Pump Report</button>
            <button type="button" onClick={() => navigate('fleet', 'depot_diesel')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${nav.subView === 'depot_diesel' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>Depot Tank</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => navigate('fleet', 'expenses')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${nav.subView === 'expenses' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>Expenses Overview</button>
            <button type="button" onClick={() => navigate('fleet', 'fastag')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${nav.subView === 'fastag' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>FASTag Import</button>
            <button type="button" onClick={() => navigate('fleet', 'categories')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${nav.subView === 'categories' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>Categories</button>
          </>
        )}
      </div>
      <button type="button" onClick={() => navigate('fleet', 'trucks')} className="text-xs font-semibold text-[#0B2A4A] hover:underline">
        ← Back to Fleet
      </button>
    </div>
  );

  // S-56 Add Diesel Entry
  if (nav.subView === 'add_diesel') {
    const selectedTruck = data.trucks.find((t) => t.id === dieselTruckId);
    const totalRupees = Number(dieselLitres || 0) * Number(dieselRate || 0);
    const overTank = selectedTruck && Number(dieselLitres) > selectedTruck.tank_capacity * 1.2;

    return (
      <div className="max-w-xl mx-auto space-y-5">
        <button type="button" onClick={() => navigate('fleet', 'diesel')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Back to Diesel
        </button>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B2A4A]">Add Diesel Entry</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-semibold block mb-1">Truck *</label>
              <select
                value={dieselTruckId}
                onChange={(e) => {
                  const tid = e.target.value;
                  setDieselTruckId(tid);
                  const trk = data.trucks.find((t) => t.id === tid);
                  if (trk) setDieselOdo(String(trk.current_odometer + 350));
                  const running = data.trips.find((tr) => tr.truck_id === tid && tr.status === 'running');
                  if (running) setDieselTripId(running.id);
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">Select truck...</option>
                {data.trucks.map((t) => <option key={t.id} value={t.id}>{t.reg_no}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Linked Trip (Auto-linked if running)</label>
              <select value={dieselTripId} onChange={(e) => setDieselTripId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">No trip / Non-trip</option>
                {data.trips.filter((t) => t.status === 'running' || t.status === 'delivered').map((t) => (
                  <option key={t.id} value={t.id}>{t.trip_no} ({t.from_place} → {t.to_place})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Pump / Supplier</label>
              <select value={dieselSupplierId} onChange={(e) => setDieselSupplierId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Cash Pump / Other</option>
                {data.suppliers.filter((s) => s.category === 'Fuel pump').map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Date *</label>
              <input type="date" value={dieselDate} onChange={(e) => setDieselDate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Litres *</label>
              <input type="number" step="0.1" value={dieselLitres} onChange={(e) => setDieselLitres(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Rate per Litre (₹) *</label>
              <input type="number" step="0.01" value={dieselRate} onChange={(e) => setDieselRate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Odometer (km) *</label>
              <input type="number" value={dieselOdo} onChange={(e) => setDieselOdo(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Total Amount</label>
              <div className="px-3 py-2.5 rounded-xl bg-slate-100 text-base font-bold font-mono-num text-[#0B2A4A]">
                {formatINR(rupeesToPaise(totalRupees))}
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Payment Mode</label>
              <select value={dieselPayMode} onChange={(e) => setDieselPayMode(e.target.value as any)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option>Cash</option><option>Credit at pump</option><option>Fuel card</option><option>UPI</option>
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Paid By</label>
              <select value={dieselPaidBy} onChange={(e) => setDieselPaidBy(e.target.value as any)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="Owner">Owner</option><option value="Driver cash">Driver cash</option>
              </select>
            </div>
          </div>

          {overTank && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#EA580C]" />
              Warning: Litres exceed truck tank capacity ({selectedTruck?.tank_capacity}L × 1.2).
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={dieselFullTank} onChange={(e) => setDieselFullTank(e.target.checked)} className="w-4 h-4 accent-[#0B2A4A]" />
              Full tank fill? (used for accurate km/l mileage)
            </label>
            <button type="button" onClick={() => setDieselSlip(`slip-${Date.now()}`)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" /> {dieselSlip ? 'Slip Photo Attached ✓' : 'Attach Slip Photo'}
            </button>
          </div>

          <div className="flex gap-2">
            <input value={dieselNotes} onChange={(e) => setDieselNotes(e.target.value)} placeholder="Pump / highway notes..." className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <VoiceInputButton onTranscript={(t) => setDieselNotes(t)} />
          </div>

          <button
            type="button"
            onClick={async () => {
              if (!dieselTruckId || !dieselOdo) return showToast('Select Truck and Odometer', 'error');
              try {
                await apiPost(
                  '/api/fuel',
                  {
                    truck_id: dieselTruckId,
                    trip_id: dieselTripId || undefined,
                    supplier_id: dieselSupplierId || undefined,
                    fuel_date: dieselDate,
                    litres: Number(dieselLitres),
                    rate_paise: rupeesToPaise(Number(dieselRate)),
                    amount_paise: rupeesToPaise(totalRupees),
                    odometer: Number(dieselOdo),
                    is_full_tank: dieselFullTank,
                    payment_mode: dieselPayMode,
                    paid_by: dieselPaidBy,
                    slip_url: dieselSlip,
                    notes: dieselNotes,
                  },
                  { type: 'fuel', label: `Diesel ${dieselLitres}L (${selectedTruck?.reg_no})` }
                );
                showToast('Diesel entry save');
                navigate('fleet', 'diesel');
              } catch (e: any) {
                showToast(e.message, 'error');
              }
            }}
            className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
          >
            Save Diesel Entry
          </button>
        </div>
      </div>
    );
  }

  // S-64 Add Expense
  if (nav.subView === 'add_expense') {
    const filteredCats = data.expenseCategories.filter((c) => !c.hidden);
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <button type="button" onClick={() => navigate('fleet', 'expenses')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Back to Expenses
        </button>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B2A4A]">Add Expense</h2>
          <div className="flex gap-1 p-1 bg-slate-100 rounded-xl text-xs font-semibold">
            {(['trip', 'truck', 'business'] as const).map((sc) => (
              <button key={sc} type="button" onClick={() => setExpScope(sc)} className={`flex-1 py-2 rounded-lg capitalize ${expScope === sc ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>
                {sc} Expense
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-semibold block mb-1">Category *</label>
              <select value={expCategoryId} onChange={(e) => setExpCategoryId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {filteredCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Amount (₹) *</label>
              <input type="number" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="e.g. 1200" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            {expScope !== 'business' && (
              <div>
                <label className="font-semibold block mb-1">Truck</label>
                <select value={expTruckId} onChange={(e) => setExpTruckId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                  <option value="">Select truck...</option>
                  {data.trucks.map((t) => <option key={t.id} value={t.id}>{t.reg_no}</option>)}
                </select>
              </div>
            )}
            {expScope === 'trip' && (
              <div>
                <label className="font-semibold block mb-1">Trip</label>
                <select value={expTripId} onChange={(e) => setExpTripId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                  <option value="">Select trip...</option>
                  {data.trips.filter((t) => t.status === 'running' || t.status === 'delivered').map((t) => (
                    <option key={t.id} value={t.id}>{t.trip_no} ({t.from_place} → {t.to_place})</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="font-semibold block mb-1">Date *</label>
              <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Paid By</label>
              <select value={expPaidBy} onChange={(e) => setExpPaidBy(e.target.value as any)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="Owner">Owner</option><option value="Driver">Driver</option><option value="Credit">Credit</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <input value={expNotes} onChange={(e) => setExpNotes(e.target.value)} placeholder="Notes (toll plaza, challan no...)" className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <VoiceInputButton onTranscript={(t) => setExpNotes(t)} />
          </div>
          <button
            type="button"
            onClick={async () => {
              const amt = Number(expAmount || 0);
              if (amt <= 0) return showToast('Enter amount > 0', 'error');
              await apiPost(
                '/api/expenses',
                {
                  scope: expScope,
                  category_id: expCategoryId,
                  truck_id: expScope !== 'business' ? expTruckId || undefined : undefined,
                  trip_id: expScope === 'trip' ? expTripId || undefined : undefined,
                  exp_date: expDate,
                  amount_paise: rupeesToPaise(amt),
                  payment_mode: expPayMode,
                  paid_by: expPaidBy,
                  notes: expNotes,
                },
                { type: 'expense', label: `Expense ₹${amt}` }
              );
              showToast('Expense saved');
              navigate('fleet', 'expenses');
            }}
            className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
          >
            Save Expense
          </button>
        </div>
      </div>
    );
  }

  // S-58 Mileage Dashboard
  if (nav.subView === 'mileage') {
    return (
      <div className="space-y-5">
        <SubNavBar />
        <h2 className="text-xl font-bold text-[#0B2A4A]">Mileage Dashboard</h2>
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3.5 font-semibold">Truck</th>
                <th className="p-3.5 font-semibold text-right">Litres</th>
                <th className="p-3.5 font-semibold text-right">Latest Mileage</th>
                <th className="p-3.5 font-semibold text-right">Benchmark</th>
                <th className="p-3.5 font-semibold text-right">Variance %</th>
                <th className="p-3.5 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.trucks.map((trk) => {
                const fills = data.fuelEntries.filter((f) => f.truck_id === trk.id && f.approval_status === 'approved');
                const litres = fills.reduce((s, f) => s + f.litres, 0);
                const latestWithMileage = fills.filter((f) => f.mileage_calc).sort((a, b) => b.fuel_date.localeCompare(a.fuel_date))[0];
                const actual = latestWithMileage?.mileage_calc || trk.benchmark_mileage;
                const variance = calculateMileageVariance(actual, trk.benchmark_mileage);
                const flagged = variance < -10;
                return (
                  <tr key={trk.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-bold font-mono-num text-[#0B2A4A]">{trk.reg_no}</td>
                    <td className="p-3.5 text-right font-mono-num">{litres} L</td>
                    <td className="p-3.5 text-right font-mono-num font-bold">{actual.toFixed(2)} km/l</td>
                    <td className="p-3.5 text-right font-mono-num text-slate-500">{trk.benchmark_mileage.toFixed(2)} km/l</td>
                    <td className={`p-3.5 text-right font-mono-num font-bold ${flagged ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                      {variance > 0 ? `+${variance}%` : `${variance}%`}
                    </td>
                    <td className="p-3.5 text-right">
                      <StatusText tone={flagged ? 'danger' : 'success'} label={flagged ? 'Below >10%' : 'Nominal'} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // S-59 Pump-wise Report
  if (nav.subView === 'pumps') {
    const pumps = data.suppliers.filter((s) => s.category === 'Fuel pump');
    const cheapestId = [...pumps].sort((a, b) => (a.avg_diesel_rate_paise || 99999) - (b.avg_diesel_rate_paise || 99999))[0]?.id;
    return (
      <div className="space-y-5">
        <SubNavBar />
        <h2 className="text-xl font-bold text-[#0B2A4A]">Pump-wise Report</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pumps.map((p) => {
            const entries = data.fuelEntries.filter((f) => f.supplier_id === p.id);
            const litres = entries.reduce((s, e) => s + e.litres, 0);
            const spent = entries.reduce((s, e) => s + e.amount_paise, 0);
            const payable = data.supplierPayables[p.id] || 0;
            return (
              <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-base text-[#0B2A4A]">{p.name}</div>
                  {p.id === cheapestId && <StatusText tone="success" label="Cheapest Rate" />}
                </div>
                <div className="text-xs text-slate-500">{p.city} · Avg Rate: <strong className="font-mono-num">{formatINR(p.avg_diesel_rate_paise || 9100, true)}/L</strong></div>
                <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
                  <div>Litres: <strong className="font-mono-num">{litres} L</strong></div>
                  <div>Spent: <strong className="font-mono-num">{formatINR(spent)}</strong></div>
                  <div>Pending Credit: <strong className="font-mono-num text-[#DC2626]">{formatINR(payable)}</strong></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // S-62 Depot Diesel Tank
  if (nav.subView === 'depot_diesel') {
    const purchased = data.depotDiesel.purchases.reduce((s, p) => s + p.litres, 0);
    const issued = data.depotDiesel.issues.reduce((s, i) => s + i.litres, 0);
    const balance = purchased - issued - data.depotDiesel.wastage_litres;
    return (
      <div className="space-y-5">
        <SubNavBar />
        <h2 className="text-xl font-bold text-[#0B2A4A]">Own Depot Diesel Tank</h2>
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Stock Balance</div>
            <div className="text-2xl font-bold font-mono-num text-[#0B2A4A] mt-1">{balance} L</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Bulk Purchased</div>
            <div className="text-2xl font-bold font-mono-num text-slate-900 mt-1">{purchased} L</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Issued to Trucks</div>
            <div className="text-2xl font-bold font-mono-num text-[#16A34A] mt-1">{issued} L</div>
          </div>
        </div>
      </div>
    );
  }

  // S-65 FASTag Import
  if (nav.subView === 'fastag') {
    return (
      <div className="space-y-5">
        <SubNavBar />
        <h2 className="text-xl font-bold text-[#0B2A4A]">FASTag / Toll CSV Import</h2>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <p className="text-xs text-slate-600">
            Paste FASTag CSV lines (`VehicleNo,TxnID,Timestamp,PlazaName,Amount`). Duplicate Transaction IDs are skipped automatically.
          </p>
          <textarea
            rows={5}
            value={fastagText}
            onChange={(e) => setFastagText(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-300 text-xs font-mono-num"
          />
          <button
            type="button"
            onClick={async () => {
              const rows = fastagText
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
                .map((line) => {
                  const [vehicle_no, txn_id, txn_time, plaza, amount_rupees] = line.split(',').map((s) => s.trim());
                  return { vehicle_no, txn_id, txn_time, plaza, amount_rupees: Number(amount_rupees || 0) };
                });
              const res = await apiPost('/api/fastag/import', { rows });
              showToast(`Imported ${res.importedCount} FASTag tolls (${res.skippedDuplicates.length} duplicates skipped)`);
              navigate('fleet', 'expenses');
            }}
            className="px-5 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" /> Match &amp; Import FASTag Transactions
          </button>
        </div>
      </div>
    );
  }

  // S-66 Expense Categories
  if (nav.subView === 'categories') {
    return (
      <div className="space-y-5">
        <SubNavBar />
        <h2 className="text-xl font-bold text-[#0B2A4A]">Expense Categories</h2>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex gap-2">
            <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="New category name..." className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <button
              type="button"
              onClick={async () => {
                if (!newCatName.trim()) return;
                await apiPost('/api/expenses/categories', { name: newCatName.trim(), scope: 'trip' });
                setNewCatName('');
                showToast('Category added');
              }}
              className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold"
            >
              + Add
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {data.expenseCategories.map((c) => (
              <div key={c.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                <span className="font-semibold text-slate-800">{c.name}</span>
                <span className="text-slate-500 capitalize">{c.scope}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // S-55 Diesel Overview
  if (nav.subView === 'diesel') {
    return (
      <div className="space-y-5">
        <SubNavBar />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#0B2A4A]">Diesel &amp; Fuel Entries</h2>
          {can('diesel', 'add') && (
            <button type="button" onClick={() => navigate('fleet', 'add_diesel')} className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
              <Fuel className="w-4 h-4" /> + Add Diesel
            </button>
          )}
        </div>

        {dieselSummary && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Litres This Month</div>
              <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">{dieselSummary.totalLitres} L</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Diesel Spent</div>
              <div className="text-xl font-bold font-mono-num text-[#DC2626] mt-1">{formatINR(dieselSummary.totalSpent)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Avg Rate / Litre</div>
              <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">{formatINR(dieselSummary.avgRate, true)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Fleet Avg Mileage</div>
              <div className="text-xl font-bold font-mono-num text-[#16A34A] mt-1">{dieselSummary.avgMileage} km/l</div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {data.fuelEntries.map((f) => {
            const trk = data.trucks.find((t) => t.id === f.truck_id);
            const drv = data.drivers.find((d) => d.id === f.driver_id);
            return (
              <div key={f.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-sm text-[#0B2A4A]">
                    {trk?.reg_no} · {f.litres} L @ {formatINR(f.rate_paise, true)}/L
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {formatDateDDMMYYYY(f.fuel_date)} · Odo {f.odometer} km · {drv?.name || 'Owner'} · {f.payment_mode}
                    {f.mileage_calc ? ` · Mileage ${f.mileage_calc} km/l` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold font-mono-num text-slate-900">{formatINR(f.amount_paise)}</div>
                  <StatusText
                    tone={f.approval_status === 'approved' ? 'success' : f.approval_status === 'pending' ? 'warning' : 'danger'}
                    label={f.approval_status}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // S-63 Expense Overview (default)
  const approvedExps = data.expenses.filter((e) => e.approval_status === 'approved');
  const totalExpsPaise = approvedExps.reduce((s, e) => s + e.amount_paise, 0);
  const byCat: Record<string, number> = {};
  for (const e of approvedExps) {
    byCat[e.category_name] = (byCat[e.category_name] || 0) + e.amount_paise;
  }
  const palette = ['#0B2A4A', '#F59E0B', '#2563EB', '#16A34A', '#EA580C', '#6B7280'];
  const donutSegments = Object.entries(byCat)
    .sort((a, b) => b[1] - a[1])
    .map(([label, amountPaise], i) => ({ label, amountPaise, color: palette[i % palette.length] }));

  return (
    <div className="space-y-5">
      <SubNavBar />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#0B2A4A]">Expenses Overview</h2>
        {can('expenses', 'add') && (
          <button type="button" onClick={() => navigate('fleet', 'add_expense')} className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Add Expense
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-center">
          <div className="text-xs text-slate-500 font-semibold">Total Approved Non-Fuel Expenses</div>
          <div className="text-3xl font-bold font-mono-num text-[#0B2A4A] mt-1">{formatINR(totalExpsPaise)}</div>
          <div className="text-xs text-slate-500 mt-2">{approvedExps.length} entries across trips, trucks &amp; office</div>
        </div>
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <CategoryDonutChart segments={donutSegments} />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {data.expenses.map((e) => {
          const trk = data.trucks.find((t) => t.id === e.truck_id);
          return (
            <div key={e.id} className="p-4 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-sm text-slate-900">{e.category_name} {trk ? `· ${trk.reg_no}` : ''}</div>
                <div className="text-slate-500 mt-0.5">
                  {formatDateDDMMYYYY(e.exp_date)} · {e.scope} · Paid by {e.paid_by} · {e.notes || e.source}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold font-mono-num">{formatINR(e.amount_paise)}</div>
                <StatusText tone={e.approval_status === 'approved' ? 'success' : e.approval_status === 'pending' ? 'warning' : 'danger'} label={e.approval_status} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
