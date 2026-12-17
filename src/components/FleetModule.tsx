import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Disc,
  Fuel,
  Phone,
  Plus,
  Receipt,
  Search,
  Trash2,
  Truck as TruckIcon,
  Users,
  Wrench,
} from 'lucide-react';
import {
  calculateDriverScore,
  formatDateDDMMYYYY,
  formatINR,
  rupeesToPaise,
} from '../../shared/formulas';
import { useApp } from '../context/AppContext';
import { EmptyState, StatusText } from './ChartsAndUI';
import { FuelExpensesModule } from './FuelExpensesModule';

export const FleetModule: React.FC = () => {
  const { data, nav, navigate, apiPost, apiPatch, apiDelete, askConfirm, showToast, can } = useApp();

  // Route into Diesel/Expenses module if subView belongs there
  if (
    nav.subView === 'diesel' ||
    nav.subView === 'add_diesel' ||
    nav.subView === 'mileage' ||
    nav.subView === 'pumps' ||
    nav.subView === 'depot_diesel' ||
    nav.subView === 'expenses' ||
    nav.subView === 'add_expense' ||
    nav.subView === 'fastag' ||
    nav.subView === 'categories'
  ) {
    return <FuelExpensesModule />;
  }

  const activeSection =
    nav.subView.includes('driver')
      ? 'drivers'
      : nav.subView.includes('maint') || nav.subView.includes('tyre') || nav.subView.includes('service') || nav.subView.includes('breakdown')
        ? 'maintenance'
        : 'trucks';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Add/Edit Truck 3-step form (S-14)
  const [truckStep, setTruckStep] = useState<1 | 2 | 3>(1);
  const [regNo, setRegNo] = useState('');
  const [nickname, setNickname] = useState('');
  const [make, setMake] = useState('Tata');
  const [model, setModel] = useState('Prima 5530.S');
  const [year, setYear] = useState('2024');
  const [bodyType, setBodyType] = useState('Open body');
  const [capacityMt, setCapacityMt] = useState('18');
  const [axles, setAxles] = useState('12');
  const [fuelType, setFuelType] = useState('Diesel');
  const [ownership, setOwnership] = useState('Own');
  const [purchasePrice, setPurchasePrice] = useState('3200000');
  const [emiAmount, setEmiAmount] = useState('42000');
  const [financer, setFinancer] = useState('');
  const [openingOdo, setOpeningOdo] = useState('0');
  const [benchmarkMileage, setBenchmarkMileage] = useState('4.0');
  const [tankCapacity, setTankCapacity] = useState('360');
  const [defaultDriverId, setDefaultDriverId] = useState('');

  // Truck Detail tab
  const [truckDetailTab, setTruckDetailTab] = useState<'overview' | 'trips' | 'diesel' | 'expenses' | 'docs' | 'profit'>('overview');
  const [odoModal, setOdoModal] = useState(false);
  const [newOdoVal, setNewOdoVal] = useState('');
  const [newOdoReason, setNewOdoReason] = useState('');

  // Add Driver form (S-28)
  const [drvName, setDrvName] = useState('');
  const [drvMobile, setDrvMobile] = useState('');
  const [drvLicenceNo, setDrvLicenceNo] = useState('');
  const [drvLicenceClass, setDrvLicenceClass] = useState('HMV');
  const [drvLicenceExpiry, setDrvLicenceExpiry] = useState('2028-12-31');
  const [drvPayType, setDrvPayType] = useState<'Monthly fixed' | 'Per trip' | 'Per km' | 'Daily'>('Monthly fixed');
  const [drvPayRate, setDrvPayRate] = useState('18000');
  const [drvBatta, setDrvBatta] = useState('600');
  const [drvOpenAdv, setDrvOpenAdv] = useState('0');
  const [drvEmergencyName, setDrvEmergencyName] = useState('');
  const [drvEmergencyPhone, setDrvEmergencyPhone] = useState('');
  const [drvTruckId, setDrvTruckId] = useState('');

  // Add Service / Maintenance form (S-70)
  const [svcTruckId, setSvcTruckId] = useState('');
  const [svcType, setSvcType] = useState('Regular service');
  const [svcDate, setSvcDate] = useState(new Date().toISOString().slice(0, 10));
  const [svcOdo, setSvcOdo] = useState('');
  const [svcSupplierId, setSvcSupplierId] = useState('');
  const [svcParts, setSvcParts] = useState<Array<{ part: string; qty: number; rate: number }>>([
    { part: 'Engine Oil & Filter', qty: 1, rate: 4500 },
  ]);
  const [svcLabour, setSvcLabour] = useState('1500');
  const [svcPayStatus, setSvcPayStatus] = useState<'Paid' | 'Credit'>('Paid');
  const [svcInWorkshop, setSvcInWorkshop] = useState(false);
  const [svcNotes, setSvcNotes] = useState('');

  // Add Tyre form (S-76)
  const [tyreSerial, setTyreSerial] = useState('');
  const [tyreBrand, setTyreBrand] = useState('MRF');
  const [tyreTruckId, setTyreTruckId] = useState('');
  const [tyrePos, setTyrePos] = useState('Front-Left');
  const [tyreCost, setTyreCost] = useState('22000');

  if (!data) return null;

  const FleetTopTabs = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'trucks', label: `Trucks (${data.trucks.length})`, sub: 'trucks' },
          { id: 'drivers', label: `Drivers (${data.drivers.length})`, sub: 'drivers' },
          { id: 'maintenance', label: 'Maintenance & Tyres', sub: 'maintenance' },
          { id: 'diesel', label: 'Diesel & Mileage', sub: 'diesel' },
          { id: 'expenses', label: 'Expenses & FASTag', sub: 'expenses' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => navigate('fleet', tab.sub)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
              activeSection === tab.id ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );

  // S-14 Add Truck 3-Step Form
  if (nav.subView === 'add_truck') {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <button type="button" onClick={() => navigate('fleet', 'trucks')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Back to Trucks
        </button>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0B2A4A]">Add Truck (Step {truckStep} of 3)</h2>
            <div className="flex gap-1.5">
              {[1, 2, 3].map((s) => (
                <span key={s} className={`w-2.5 h-2.5 rounded-full ${truckStep >= s ? 'bg-[#F59E0B]' : 'bg-slate-200'}`} />
              ))}
            </div>
          </div>

          {truckStep === 1 && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Registration Number *</label>
                  <input value={regNo} onChange={(e) => setRegNo(e.target.value.toUpperCase())} placeholder="GJ12AB1234" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nickname</label>
                  <input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="e.g. Highway King" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Make</label>
                  <select value={make} onChange={(e) => setMake(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                    {['Tata', 'Ashok Leyland', 'Eicher', 'BharatBenz', 'Mahindra', 'Other'].map((m) => <option key={m}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Model</label>
                  <input value={model} onChange={(e) => setModel(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Body Type *</label>
                  <select value={bodyType} onChange={(e) => setBodyType(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                    {['Open body', 'Container', 'Tipper', 'Trailer', 'Tanker', 'Mini truck'].map((b) => <option key={b}>{b}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Capacity (MT) *</label>
                  <input type="number" value={capacityMt} onChange={(e) => setCapacityMt(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Year</label>
                  <input type="number" value={year} onChange={(e) => setYear(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fuel Type</label>
                  <select value={fuelType} onChange={(e) => setFuelType(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                    <option>Diesel</option><option>CNG</option><option>EV</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button type="button" onClick={() => setTruckStep(2)} className="px-6 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm">
                  Next: Ownership &amp; Finance
                </button>
              </div>
            </div>
          )}

          {truckStep === 2 && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ownership</label>
                  <select value={ownership} onChange={(e) => setOwnership(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                    <option>Own</option><option>Attached</option><option>Leased</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Odometer (km) *</label>
                  <input type="number" value={openingOdo} onChange={(e) => setOpeningOdo(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Price (₹)</label>
                  <input type="number" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly EMI (₹)</label>
                  <input type="number" value={emiAmount} onChange={(e) => setEmiAmount(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Benchmark Mileage (km/l)</label>
                  <input type="number" step="0.1" value={benchmarkMileage} onChange={(e) => setBenchmarkMileage(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fuel Tank Capacity (L)</label>
                  <input type="number" value={tankCapacity} onChange={(e) => setTankCapacity(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
              </div>
              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setTruckStep(1)} className="px-4 py-2.5 rounded-xl border text-sm font-semibold">Back</button>
                <button type="button" onClick={() => setTruckStep(3)} className="px-6 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm">Next: Defaults</button>
              </div>
            </div>
          )}

          {truckStep === 3 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Driver</label>
                <select value={defaultDriverId} onChange={(e) => setDefaultDriverId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                  <option value="">None</option>
                  {data.drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Financer</label>
                <input value={financer} onChange={(e) => setFinancer(e.target.value)} placeholder="e.g. HDFC Bank" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setTruckStep(2)} className="px-4 py-2.5 rounded-xl border text-sm font-semibold">Back</button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const trk = await apiPost('/api/trucks', {
                        reg_no: regNo,
                        nickname,
                        make,
                        model,
                        year: Number(year),
                        body_type: bodyType,
                        capacity_mt: Number(capacityMt),
                        axles: Number(axles),
                        fuel_type: fuelType,
                        ownership,
                        purchase_price_paise: rupeesToPaise(Number(purchasePrice || 0)),
                        emi_amount_paise: rupeesToPaise(Number(emiAmount || 0)),
                        financer,
                        opening_odometer: Number(openingOdo || 0),
                        benchmark_mileage: Number(benchmarkMileage || 4),
                        tank_capacity: Number(tankCapacity || 350),
                        default_driver_id: defaultDriverId || undefined,
                      });
                      showToast('Truck add ho gaya');
                      navigate('fleet', 'truck_detail', trk.id);
                    } catch (e: any) {
                      showToast(e.message, 'error');
                    }
                  }}
                  className="px-6 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
                >
                  Save Truck
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // S-15 Truck Details Hub
  if (nav.subView === 'truck_detail' && nav.selectedId) {
    const truck = data.trucks.find((t) => t.id === nav.selectedId);
    if (!truck) return <EmptyState title="Truck not found" description="Go back to trucks list." actionLabel="Trucks" onAction={() => navigate('fleet', 'trucks')} />;

    const driver = data.drivers.find((d) => d.id === truck.default_driver_id);
    const truckTrips = data.trips.filter((t) => t.truck_id === truck.id);
    const truckFuel = data.fuelEntries.filter((f) => f.truck_id === truck.id);
    const truckExpenses = data.expenses.filter((e) => e.truck_id === truck.id);
    const truckDocs = data.documents.filter((d) => d.owner_type === 'truck' && d.owner_id === truck.id);
    const totalIncome = truckTrips.reduce((s, t) => s + (data.tripFinancials[t.id]?.totalFreightPaise || 0), 0);
    const totalExp =
      truckFuel.reduce((s, f) => s + f.amount_paise, 0) +
      truckExpenses.reduce((s, e) => s + e.amount_paise, 0);

    const docTypes = ['RC', 'Insurance', 'Fitness', 'National Permit', 'PUC', 'Road Tax'];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => navigate('fleet', 'trucks')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
            <ArrowLeft className="w-4 h-4" /> All Trucks
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { setNewOdoVal(String(truck.current_odometer)); setOdoModal(true); }} className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold">
              Odometer Correction
            </button>
            {can('trucks', 'delete') && (
              <button
                type="button"
                onClick={() =>
                  askConfirm({
                    title: 'Archive / Delete Truck',
                    message: 'Are you sure? Trucks with trips will be archived.',
                    onConfirm: async () => {
                      await apiDelete(`/api/trucks/${truck.id}`);
                      showToast('Truck updated');
                      navigate('fleet', 'trucks');
                    },
                  })
                }
                className="p-2 rounded-xl border border-red-200 text-[#DC2626]"
                aria-label="Delete truck"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">{truck.make} {truck.model} · {truck.body_type} · {truck.capacity_mt} MT</div>
              <h2 className="text-2xl font-bold font-mono-num text-[#0B2A4A]">{truck.reg_no}</h2>
              <div className="text-xs text-slate-600 mt-1">
                Odometer: <strong className="font-mono-num">{truck.current_odometer.toLocaleString('en-IN')} km</strong> · Driver: <strong>{driver?.name || 'Unassigned'}</strong>
              </div>
            </div>
            <StatusText tone={truck.status === 'available' ? 'success' : truck.status === 'in_workshop' ? 'danger' : 'info'} label={truck.status.replace('_', ' ')} />
          </div>

          {/* 6 Document Status Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2">
            {docTypes.map((dt) => {
              const doc = truckDocs.find((d) => d.doc_type.toLowerCase().includes(dt.toLowerCase().split(' ')[0]));
              const expired = doc ? new Date(doc.expiry_date).getTime() < Date.now() : false;
              const soon = doc && !expired && (new Date(doc.expiry_date).getTime() - Date.now()) / 86400000 <= 30;
              return (
                <button
                  key={dt}
                  type="button"
                  onClick={() => navigate('more', 'documents')}
                  className={`p-2 rounded-xl border text-left text-xs ${
                    expired ? 'bg-red-50 border-red-200 text-[#DC2626]' : soon ? 'bg-amber-50 border-amber-200 text-[#EA580C]' : doc ? 'bg-emerald-50 border-emerald-200 text-[#16A34A]' : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  <div className="font-bold truncate">{dt}</div>
                  <div className="text-[10px] mt-0.5">{doc ? formatDateDDMMYYYY(doc.expiry_date) : 'Missing'}</div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => navigate('trips', 'create', undefined, { truckId: truck.id, driverId: truck.default_driver_id })} className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">
              Start Trip
            </button>
            <button type="button" onClick={() => navigate('fleet', 'add_diesel', undefined, { truckId: truck.id })} className="px-3.5 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-semibold">
              + Add Diesel
            </button>
            <button type="button" onClick={() => navigate('fleet', 'add_expense', undefined, { truckId: truck.id })} className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              + Add Expense
            </button>
            {driver && (
              <a href={`tel:${driver.mobile}`} className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" /> Call Driver
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Income</div>
            <div className="text-lg font-bold font-mono-num text-slate-900 mt-0.5">{formatINR(totalIncome)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Expenses</div>
            <div className="text-lg font-bold font-mono-num text-[#DC2626] mt-0.5">{formatINR(totalExp)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Cash Profit</div>
            <div className="text-lg font-bold font-mono-num text-[#16A34A] mt-0.5">{formatINR(totalIncome - totalExp)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Trips / Benchmark</div>
            <div className="text-lg font-bold font-mono-num text-slate-900 mt-0.5">{truckTrips.length} · {truck.benchmark_mileage} km/l</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="flex border-b border-slate-200 px-4 gap-5 text-xs font-semibold overflow-x-auto">
            {(['overview', 'trips', 'diesel', 'expenses', 'docs', 'profit'] as const).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setTruckDetailTab(tb)}
                className={`py-3 border-b-2 capitalize ${truckDetailTab === tb ? 'border-[#F59E0B] text-[#0B2A4A]' : 'border-transparent text-slate-500'}`}
              >
                {tb}
              </button>
            ))}
          </div>
          <div className="p-5 text-sm">
            {truckDetailTab === 'overview' && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>Ownership: <strong>{truck.ownership}</strong></div>
                <div>Monthly EMI: <strong className="font-mono-num">{formatINR(truck.emi_amount_paise)}</strong></div>
                <div>Financer: <strong>{truck.financer || '—'}</strong></div>
                <div>Tank Capacity: <strong className="font-mono-num">{truck.tank_capacity} L</strong></div>
              </div>
            )}
            {truckDetailTab === 'trips' && (
              <div className="divide-y divide-slate-100">
                {truckTrips.map((tr) => (
                  <button key={tr.id} type="button" onClick={() => navigate('trips', 'detail', tr.id)} className="w-full py-2.5 flex justify-between text-left hover:bg-slate-50 px-2 rounded">
                    <span className="font-semibold">{tr.trip_no} · {tr.from_place} → {tr.to_place}</span>
                    <span className="font-mono-num font-bold">{formatINR(data.tripFinancials[tr.id]?.cashProfitPaise || 0)}</span>
                  </button>
                ))}
              </div>
            )}
            {truckDetailTab === 'diesel' && (
              <div className="divide-y divide-slate-100">
                {truckFuel.map((f) => (
                  <div key={f.id} className="py-2 flex justify-between text-xs">
                    <span>{formatDateDDMMYYYY(f.fuel_date)} · {f.litres}L · Odo {f.odometer} {f.mileage_calc ? `· ${f.mileage_calc} km/l` : ''}</span>
                    <strong className="font-mono-num">{formatINR(f.amount_paise)}</strong>
                  </div>
                ))}
              </div>
            )}
            {truckDetailTab === 'expenses' && (
              <div className="divide-y divide-slate-100">
                {truckExpenses.map((e) => (
                  <div key={e.id} className="py-2 flex justify-between text-xs">
                    <span>{formatDateDDMMYYYY(e.exp_date)} · {e.category_name}</span>
                    <strong className="font-mono-num">{formatINR(e.amount_paise)}</strong>
                  </div>
                ))}
              </div>
            )}
            {truckDetailTab === 'docs' && (
              <div className="divide-y divide-slate-100">
                {truckDocs.map((d) => (
                  <div key={d.id} className="py-2 flex justify-between text-xs">
                    <span>{d.doc_type} ({d.doc_no})</span>
                    <span>Exp: {formatDateDDMMYYYY(d.expiry_date)}</span>
                  </div>
                ))}
              </div>
            )}
            {truckDetailTab === 'profit' && (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between"><span>Total Trip Freight:</span><strong className="font-mono-num">{formatINR(totalIncome)}</strong></div>
                <div className="flex justify-between"><span>Total Fuel &amp; Expenses:</span><strong className="font-mono-num text-[#DC2626]">-{formatINR(totalExp)}</strong></div>
                <div className="flex justify-between"><span>Monthly Fixed Cost (EMI):</span><strong className="font-mono-num text-[#EA580C]">-{formatINR(truck.emi_amount_paise)}</strong></div>
                <div className="flex justify-between text-sm font-bold pt-2 border-t"><span>Net Truck Contribution:</span><span className="font-mono-num">{formatINR(totalIncome - totalExp - truck.emi_amount_paise)}</span></div>
              </div>
            )}
          </div>
        </div>

        {odoModal && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3">
              <h3 className="font-bold text-sm text-[#0B2A4A]">Truck Odometer Correction</h3>
              <input type="number" value={newOdoVal} onChange={(e) => setNewOdoVal(e.target.value)} placeholder="New reading" className="w-full px-3 py-2 rounded-xl border text-sm font-mono-num" />
              <input value={newOdoReason} onChange={(e) => setNewOdoReason(e.target.value)} placeholder="Mandatory reason..." className="w-full px-3 py-2 rounded-xl border text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOdoModal(false)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">Cancel</button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!newOdoReason.trim()) return showToast('Reason is mandatory', 'error');
                    await apiPatch(`/api/trucks/${truck.id}`, { current_odometer: Number(newOdoVal) });
                    setOdoModal(false);
                    showToast('Odometer updated');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0B2A4A] text-white text-xs font-semibold"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // S-28 Add Driver
  if (nav.subView === 'add_driver') {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <button type="button" onClick={() => navigate('fleet', 'drivers')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Back to Drivers
        </button>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B2A4A]">Add Driver</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-semibold block mb-1">Full Name *</label>
              <input value={drvName} onChange={(e) => setDrvName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Mobile (Driver Login) *</label>
              <input maxLength={10} value={drvMobile} onChange={(e) => setDrvMobile(e.target.value.replace(/\D/g, ''))} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Licence Number *</label>
              <input value={drvLicenceNo} onChange={(e) => setDrvLicenceNo(e.target.value.toUpperCase())} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Licence Class / Expiry *</label>
              <div className="flex gap-2">
                <select value={drvLicenceClass} onChange={(e) => setDrvLicenceClass(e.target.value)} className="px-2 py-2.5 rounded-xl border border-slate-300 bg-white">
                  <option>HMV</option><option>HGMV</option><option>HPMV</option><option>LMV</option>
                </select>
                <input type="date" value={drvLicenceExpiry} onChange={(e) => setDrvLicenceExpiry(e.target.value)} className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300" />
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Pay Type *</label>
              <select value={drvPayType} onChange={(e) => setDrvPayType(e.target.value as any)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option>Monthly fixed</option><option>Per trip</option><option>Per km</option><option>Daily</option>
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Rate / Amount (₹) *</label>
              <input type="number" value={drvPayRate} onChange={(e) => setDrvPayRate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Batta per Day (₹)</label>
              <input type="number" value={drvBatta} onChange={(e) => setDrvBatta(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Opening Advance Balance (₹)</label>
              <input type="number" value={drvOpenAdv} onChange={(e) => setDrvOpenAdv(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Emergency Contact Name *</label>
              <input value={drvEmergencyName} onChange={(e) => setDrvEmergencyName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Emergency Phone *</label>
              <input value={drvEmergencyPhone} onChange={(e) => setDrvEmergencyPhone(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold block mb-1">Assigned Truck</label>
              <select value={drvTruckId} onChange={(e) => setDrvTruckId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">None</option>
                {data.trucks.map((t) => <option key={t.id} value={t.id}>{t.reg_no}</option>)}
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                const drv = await apiPost('/api/drivers', {
                  name: drvName,
                  mobile: drvMobile,
                  licence_no: drvLicenceNo,
                  licence_class: drvLicenceClass,
                  licence_expiry: drvLicenceExpiry,
                  pay_type: drvPayType,
                  pay_rate_paise: rupeesToPaise(Number(drvPayRate || 0)),
                  batta_per_day_paise: rupeesToPaise(Number(drvBatta || 0)),
                  opening_advance_paise: rupeesToPaise(Number(drvOpenAdv || 0)),
                  emergency_contact_name: drvEmergencyName || 'Family',
                  emergency_contact_phone: drvEmergencyPhone || drvMobile,
                  assigned_truck_id: drvTruckId || undefined,
                });
                showToast('Driver add ho gaya');
                navigate('fleet', 'driver_detail', drv.id);
              } catch (e: any) {
                showToast(e.message, 'error');
              }
            }}
            className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
          >
            Save Driver
          </button>
        </div>
      </div>
    );
  }

  // S-29 Driver Profile Hub (including S-32 Ledger, S-33 Performance, S-35 Attendance)
  if (nav.subView === 'driver_detail' && nav.selectedId) {
    const drv = data.drivers.find((d) => d.id === nav.selectedId);
    if (!drv) return <EmptyState title="Driver not found" description="Return to driver list." actionLabel="Drivers" onAction={() => navigate('fleet', 'drivers')} />;
    const trk = data.trucks.find((t) => t.id === drv.assigned_truck_id);
    const ledger = data.driverLedger.filter((l) => l.driver_id === drv.id);
    const advBal = data.driverBalances[drv.id] || 0;
    const drvTrips = data.trips.filter((t) => t.driver_id === drv.id);
    const score = calculateDriverScore({
      actualMileage: 4.1,
      benchmarkMileage: trk?.benchmark_mileage || 4.0,
      onTimeRatio: drvTrips.some((t) => t.is_delayed) ? 0.75 : 1,
      cleanTripRatio: drvTrips.some((t) => t.damage_amount_paise > 0) ? 0.8 : 1,
      docDisciplineRatio: new Date(drv.licence_expiry).getTime() > Date.now() ? 1 : 0.4,
      attendanceRatio: 0.92,
    });

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate('fleet', 'drivers')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
            <ArrowLeft className="w-4 h-4" /> All Drivers
          </button>
          {can('drivers', 'delete') && (
            <button
              type="button"
              onClick={() =>
                askConfirm({
                  title: 'Final Settlement & Deactivate (S-36)',
                  message: `Pending Advance: ${formatINR(advBal)}. Settle & deactivate ${drv.name}?`,
                  confirmLabel: 'Settle & Deactivate',
                  onConfirm: async () => {
                    await apiPost(`/api/drivers/${drv.id}/settle-deactivate`, { settlement_amount_paise: advBal });
                    showToast('Driver settled & deactivated');
                    navigate('fleet', 'drivers');
                  },
                })
              }
              className="px-3 py-1.5 rounded-xl border border-red-200 text-xs font-semibold text-[#DC2626]"
            >
              Settle &amp; Deactivate
            </button>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#0B2A4A]">{drv.name}</h2>
            <div className="text-xs text-slate-600 mt-1">
              +91 {drv.mobile} · Truck: <strong>{trk?.reg_no || 'Unassigned'}</strong> · Licence: <span className="font-mono-num">{drv.licence_no}</span> (Exp {formatDateDDMMYYYY(drv.licence_expiry)})
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[11px] text-slate-500">Performance Score</div>
              <div className="text-xl font-bold font-mono-num text-[#16A34A]">{score}/100</div>
            </div>
            <button type="button" onClick={() => navigate('khata', 'driver_advance', undefined, { driverId: drv.id })} className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">
              Give Advance
            </button>
            <button type="button" onClick={() => navigate('khata', 'payroll')} className="px-3.5 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">
              Pay Salary
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Driver Ledger (S-32) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Driver Ledger</h3>
              <span className={`font-mono-num text-sm font-bold ${advBal > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                Advance Bal: {formatINR(advBal)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 text-xs max-h-64 overflow-y-auto">
              <div className="py-2 flex justify-between text-slate-500">
                <span>Opening Advance</span>
                <span className="font-mono-num font-semibold">{formatINR(drv.opening_advance_paise)}</span>
              </div>
              {ledger.map((l) => (
                <div key={l.id} className="py-2 flex justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">{l.description}</div>
                    <div className="text-slate-400">{formatDateDDMMYYYY(l.entry_date)} · {l.entry_type}</div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className={l.amount_paise >= 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}>
                      {l.amount_paise >= 0 ? '+' : ''}{formatINR(l.amount_paise)}
                    </div>
                    <div className="text-slate-400">Bal {formatINR(l.balance_after_paise)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Attendance Quick Mark (S-35) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#F59E0B]" /> Attendance
              </h3>
              <span className="text-xs text-slate-500">Tap to mark today</span>
            </div>
            <div className="flex gap-2">
              {(['present', 'half', 'absent', 'on_trip'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={async () => {
                    await apiPost(`/api/drivers/${drv.id}/attendance`, { att_date: new Date().toISOString().slice(0, 10), status: st });
                    showToast(`Marked ${st}`);
                  }}
                  className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold capitalize hover:bg-slate-50"
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div className="divide-y divide-slate-100 text-xs pt-2">
              {data.attendance.filter((a) => a.person_id === drv.id).slice(0, 6).map((a) => (
                <div key={a.id} className="py-1.5 flex justify-between">
                  <span>{formatDateDDMMYYYY(a.att_date)}</span>
                  <strong className="capitalize">{a.status.replace('_', ' ')}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // S-70 Add Service / Repair
  if (nav.subView === 'add_service') {
    const partsTotal = svcParts.reduce((s, p) => s + p.qty * p.rate, 0);
    const total = partsTotal + Number(svcLabour || 0);
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <button type="button" onClick={() => navigate('fleet', 'maintenance')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Back to Maintenance
        </button>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B2A4A]">Add Service / Repair</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-semibold block mb-1">Truck *</label>
              <select value={svcTruckId} onChange={(e) => {
                setSvcTruckId(e.target.value);
                const t = data.trucks.find((x) => x.id === e.target.value);
                if (t) setSvcOdo(String(t.current_odometer));
              }} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Select truck...</option>
                {data.trucks.map((t) => <option key={t.id} value={t.id}>{t.reg_no}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Type *</label>
              <select value={svcType} onChange={(e) => setSvcType(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {['Regular service', 'Engine', 'Gearbox', 'Clutch', 'Brake', 'Electrical', 'Body work', 'Battery', 'Breakdown', 'Other'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Date *</label>
              <input type="date" value={svcDate} onChange={(e) => setSvcDate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Odometer *</label>
              <input type="number" value={svcOdo} onChange={(e) => setSvcOdo(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Garage / Supplier</label>
              <select value={svcSupplierId} onChange={(e) => setSvcSupplierId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Select garage...</option>
                {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Payment Status</label>
              <select value={svcPayStatus} onChange={(e) => setSvcPayStatus(e.target.value as any)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="Paid">Paid</option>
                <option value="Credit">Credit (Add to Garage Payable)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span>Parts Used</span>
              <button type="button" onClick={() => setSvcParts([...svcParts, { part: '', qty: 1, rate: 0 }])} className="text-[#2563EB]">+ Add Part</button>
            </div>
            {svcParts.map((p, idx) => (
              <div key={idx} className="grid grid-cols-6 gap-2 text-xs">
                <input placeholder="Part name" value={p.part} onChange={(e) => { const c = [...svcParts]; c[idx].part = e.target.value; setSvcParts(c); }} className="col-span-3 px-2.5 py-2 rounded-lg border border-slate-300" />
                <input type="number" placeholder="Qty" value={p.qty} onChange={(e) => { const c = [...svcParts]; c[idx].qty = Number(e.target.value); setSvcParts(c); }} className="px-2.5 py-2 rounded-lg border border-slate-300 font-mono-num" />
                <input type="number" placeholder="Rate ₹" value={p.rate} onChange={(e) => { const c = [...svcParts]; c[idx].rate = Number(e.target.value); setSvcParts(c); }} className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-300 font-mono-num" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-semibold block mb-1">Labour Charge (₹)</label>
              <input type="number" value={svcLabour} onChange={(e) => setSvcLabour(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div className="flex items-end">
              <div className="w-full p-2.5 rounded-xl bg-slate-100 font-bold text-sm font-mono-num flex justify-between">
                <span>Total:</span>
                <span>{formatINR(rupeesToPaise(total))}</span>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={svcInWorkshop} onChange={(e) => setSvcInWorkshop(e.target.checked)} className="w-4 h-4 accent-[#0B2A4A]" />
            Set truck status to "In Workshop"
          </label>
          <input placeholder="Notes..." value={svcNotes} onChange={(e) => setSvcNotes(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />

          <button
            type="button"
            onClick={async () => {
              if (!svcTruckId || total <= 0) return showToast('Select truck and total > 0', 'error');
              await apiPost('/api/maintenance', {
                truck_id: svcTruckId,
                type: svcType,
                service_date: svcDate,
                odometer: Number(svcOdo || 0),
                supplier_id: svcSupplierId || undefined,
                parts_json: svcParts.map((p) => ({ part: p.part, qty: p.qty, rate_paise: rupeesToPaise(p.rate) })),
                labour_amount_paise: rupeesToPaise(Number(svcLabour || 0)),
                total_amount_paise: rupeesToPaise(total),
                payment_status: svcPayStatus,
                in_workshop: svcInWorkshop,
                notes: svcNotes,
              });
              showToast('Service record saved');
              navigate('fleet', 'maintenance');
            }}
            className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
          >
            Save Service Record
          </button>
        </div>
      </div>
    );
  }

  // S-76 Fit Tyre
  if (nav.subView === 'add_tyre') {
    return (
      <div className="max-w-lg mx-auto space-y-5">
        <button type="button" onClick={() => navigate('fleet', 'maintenance')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Back to Maintenance
        </button>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B2A4A]">Fit Tyre</h2>
          <div className="space-y-3 text-xs">
            <select value={tyreTruckId} onChange={(e) => setTyreTruckId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="">Select Truck *</option>
              {data.trucks.map((t) => <option key={t.id} value={t.id}>{t.reg_no}</option>)}
            </select>
            <input placeholder="Serial Number *" value={tyreSerial} onChange={(e) => setTyreSerial(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            <input placeholder="Brand (MRF / Apollo / CEAT)" value={tyreBrand} onChange={(e) => setTyreBrand(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <input placeholder="Position (e.g. Front-Left, Rear-Outer-2)" value={tyrePos} onChange={(e) => setTyrePos(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <input type="number" placeholder="Cost ₹" value={tyreCost} onChange={(e) => setTyreCost(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            <button
              type="button"
              onClick={async () => {
                if (!tyreTruckId || !tyreSerial) return showToast('Truck and Serial required', 'error');
                await apiPost('/api/tyres', {
                  truck_id: tyreTruckId,
                  serial_no: tyreSerial,
                  brand: tyreBrand,
                  position: tyrePos,
                  cost_paise: rupeesToPaise(Number(tyreCost || 0)),
                });
                showToast('Tyre fitted');
                navigate('fleet', 'maintenance');
              }}
              className="w-full h-11 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
            >
              Save Tyre
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Maintenance & Tyres Dashboard (S-69, S-75, S-77)
  if (activeSection === 'maintenance') {
    const maintCost = data.maintenanceRecords.reduce((s, m) => s + m.total_amount_paise, 0);
    const inWorkshop = data.trucks.filter((t) => t.status === 'in_workshop');
    return (
      <div className="space-y-5">
        <FleetTopTabs />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#0B2A4A]">Maintenance &amp; Tyres</h2>
          <div className="flex gap-2">
            <button type="button" onClick={() => navigate('fleet', 'add_tyre')} className="px-3.5 py-2 rounded-xl border border-[#0B2A4A] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
              <Disc className="w-4 h-4" /> + Fit Tyre
            </button>
            <button type="button" onClick={() => navigate('fleet', 'add_service')} className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
              <Wrench className="w-4 h-4" /> + Add Service
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Maintenance Cost</div>
            <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">{formatINR(maintCost)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Trucks in Workshop</div>
            <div className="text-xl font-bold font-mono-num text-[#DC2626] mt-1">{inWorkshop.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Service Schedules</div>
            <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">{data.serviceSchedules.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Running Tyres Tracked</div>
            <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">{data.tyres.length}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Service &amp; Repair Records</h3>
            <div className="divide-y divide-slate-100 text-xs">
              {data.maintenanceRecords.map((m) => {
                const trk = data.trucks.find((t) => t.id === m.truck_id);
                return (
                  <div key={m.id} className="py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{trk?.reg_no} · {m.type}</div>
                      <div className="text-slate-500">{formatDateDDMMYYYY(m.service_date)} · Odo {m.odometer} km · {m.notes}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-num font-bold">{formatINR(m.total_amount_paise)}</div>
                      {m.workshop_from && !m.workshop_to && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiPost(`/api/maintenance/${m.id}/back-on-road`);
                            showToast('Truck marked back on road');
                          }}
                          className="mt-1 text-[11px] font-semibold text-[#16A34A] underline"
                        >
                          Mark Back on Road
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Tyres &amp; Service Schedules</h3>
            <div className="divide-y divide-slate-100 text-xs">
              {data.tyres.map((ty) => {
                const trk = data.trucks.find((t) => t.id === ty.truck_id);
                const kmRun = Math.max(1, (trk?.current_odometer || ty.fitted_odometer) - ty.fitted_odometer);
                const costPerKm = (ty.cost_paise / 100 / kmRun).toFixed(2);
                return (
                  <div key={ty.id} className="py-2.5 flex justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{trk?.reg_no} · {ty.position} ({ty.brand})</div>
                      <div className="text-slate-500 font-mono-num">{ty.serial_no} · {ty.condition} · Retreads: {ty.retread_count}</div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="font-bold">{formatINR(ty.cost_paise)}</div>
                      <div className="text-slate-500">₹{costPerKm}/km</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // S-27 Drivers List
  if (activeSection === 'drivers') {
    const driversFiltered = data.drivers.filter((d) =>
      !search.trim() || d.name.toLowerCase().includes(search.toLowerCase()) || d.mobile.includes(search)
    );
    return (
      <div className="space-y-5">
        <FleetTopTabs />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#0B2A4A]">Drivers ({data.drivers.length})</h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search driver..." className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs" />
            </div>
            {can('drivers', 'add') && (
              <button type="button" onClick={() => navigate('fleet', 'add_driver')} className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Add Driver
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {driversFiltered.map((d) => {
            const trk = data.trucks.find((t) => t.id === d.assigned_truck_id);
            const adv = data.driverBalances[d.id] || 0;
            const licExpired = new Date(d.licence_expiry).getTime() < Date.now();
            return (
              <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
                <button type="button" onClick={() => navigate('fleet', 'driver_detail', d.id)} className="text-left space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-base text-[#0B2A4A]">{d.name}</span>
                    <StatusText tone={d.status === 'on_trip' ? 'info' : d.status === 'on_leave' ? 'warning' : 'success'} label={d.status.replace('_', ' ')} />
                  </div>
                  <div className="text-xs text-slate-600 font-mono-num">+91 {d.mobile} · {trk?.reg_no || 'Unassigned'}</div>
                  <div className="text-xs flex items-center justify-between pt-1">
                    <span className={licExpired ? 'text-[#DC2626] font-semibold' : 'text-slate-500'}>
                      Lic Exp: {formatDateDDMMYYYY(d.licence_expiry)}
                    </span>
                    <span className={`font-mono-num font-bold ${adv > 0 ? 'text-[#DC2626]' : 'text-slate-700'}`}>
                      Adv: {formatINR(adv)}
                    </span>
                  </div>
                </button>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">{d.pay_type} ({formatINR(d.pay_rate_paise)})</span>
                  <a href={`tel:${d.mobile}`} className="px-2.5 py-1 rounded-lg border border-slate-200 text-[#0B2A4A] font-semibold flex items-center gap-1">
                    <Phone className="w-3 h-3" /> Call
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // S-13 Truck List (default)
  const trucksFiltered = data.trucks.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (!search.trim()) return true;
    return t.reg_no.toLowerCase().includes(search.toLowerCase()) || (t.nickname?.toLowerCase().includes(search.toLowerCase()) ?? false);
  });

  return (
    <div className="space-y-5">
      <FleetTopTabs />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#0B2A4A]">Trucks ({data.trucks.length})</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reg no..." className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Truck status filter" className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold">
            <option value="all">All Status</option>
            <option value="on_trip">On trip</option>
            <option value="available">Available</option>
            <option value="in_workshop">In workshop</option>
            <option value="inactive">Inactive</option>
          </select>
          {can('trucks', 'add') && (
            <button type="button" onClick={() => navigate('fleet', 'add_truck')} className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Add Truck
            </button>
          )}
        </div>
      </div>

      {trucksFiltered.length === 0 ? (
        <EmptyState title="Abhi koi truck nahi" description="Add your first truck to start tracking trips & mileage." actionLabel="Add Truck" onAction={() => navigate('fleet', 'add_truck')} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {trucksFiltered.map((trk) => {
            const drv = data.drivers.find((d) => d.id === trk.default_driver_id);
            const hasExpiredDoc = data.documents.some((d) => d.owner_id === trk.id && new Date(d.expiry_date).getTime() < Date.now());
            const profit = data.trips
              .filter((tr) => tr.truck_id === trk.id && tr.status !== 'cancelled')
              .reduce((s, tr) => s + (data.tripFinancials[tr.id]?.cashProfitPaise || 0), 0);

            return (
              <button
                key={trk.id}
                type="button"
                onClick={() => navigate('fleet', 'truck_detail', trk.id)}
                className="text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-[#0B2A4A] transition-colors space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold font-mono-num text-base text-[#0B2A4A]">{trk.reg_no}</span>
                  <StatusText
                    tone={trk.status === 'available' ? 'success' : trk.status === 'in_workshop' ? 'danger' : 'info'}
                    label={trk.status.replace('_', ' ')}
                  />
                </div>
                <div className="text-xs text-slate-600">
                  {trk.make} {trk.model} · {trk.body_type} ({trk.capacity_mt} MT)
                </div>
                <div className="text-xs text-slate-500 flex items-center justify-between">
                  <span>Driver: <strong className="text-slate-800">{drv?.name || 'Unassigned'}</strong></span>
                  <span className="font-mono-num">{trk.current_odometer.toLocaleString('en-IN')} km</span>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  {hasExpiredDoc ? (
                    <span className="text-[#DC2626] font-semibold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> Doc Expired
                    </span>
                  ) : (
                    <span className="text-[#16A34A] font-semibold">Docs OK</span>
                  )}
                  <span className={`font-mono-num font-bold ${profit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                    {formatINR(profit)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
