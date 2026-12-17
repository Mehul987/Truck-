import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Fuel,
  MapPin,
  Phone,
  Plus,
  Receipt,
  Route,
  Search,
  Share2,
  Trash2,
  Truck as TruckIcon,
  UserPlus,
} from 'lucide-react';
import {
  calculateBaseFreight,
  formatDateDDMMYYYY,
  formatINR,
  paiseToRupees,
  rupeesToPaise,
} from '../../shared/formulas';
import type { FreightType, TripStage, TripStatus } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { EmptyState, StatusText, VoiceInputButton } from './ChartsAndUI';

const CITIES = [
  'Morbi, Gujarat', 'Rajkot, Gujarat', 'Ahmedabad, Gujarat', 'Surat, Gujarat', 'Vadodara, Gujarat',
  'Mundra, Gujarat', 'Jamnagar, Gujarat', 'Delhi, Delhi', 'Mumbai, Maharashtra', 'Pune, Maharashtra',
  'Jaipur, Rajasthan', 'Bhilwara, Rajasthan', 'Udaipur, Rajasthan', 'Indore, Madhya Pradesh', 'Bengaluru, Karnataka',
];

const STAGES: TripStage[] = ['Loading', 'Loaded', 'In Transit', 'Reached', 'Unloading', 'Delivered'];

export const TripsModule: React.FC = () => {
  const { data, nav, navigate, apiPost, apiPatch, showToast, can } = useApp();

  const [statusTab, setStatusTab] = useState<TripStatus>('running');
  const [search, setSearch] = useState('');
  const [payFilter, setPayFilter] = useState<'all' | 'unpaid' | 'partial' | 'paid'>('all');

  // 5-Step Wizard state (S-38 to S-42)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [customerId, setCustomerId] = useState(nav.preFill?.customerId || '');
  const [quickCusOpen, setQuickCusOpen] = useState(false);
  const [quickCusName, setQuickCusName] = useState('');
  const [quickCusMobile, setQuickCusMobile] = useState('');
  const [quickCusCity, setQuickCusCity] = useState('Morbi');

  const [fromPlace, setFromPlace] = useState(nav.preFill?.fromPlace || 'Morbi');
  const [toPlace, setToPlace] = useState(nav.preFill?.toPlace || 'Delhi');
  const [stops, setStops] = useState<Array<{ place: string; drop_qty: string }>>([]);
  const [distanceKm, setDistanceKm] = useState('1080');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedDelivery, setExpectedDelivery] = useState(
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );

  const [truckId, setTruckId] = useState(nav.preFill?.truckId || '');
  const [driverId, setDriverId] = useState(nav.preFill?.driverId || '');
  const [helperName, setHelperName] = useState('');
  const [startOdometer, setStartOdometer] = useState('');

  const [material, setMaterial] = useState(nav.preFill?.material || 'Tiles');
  const [weightMt, setWeightMt] = useState(nav.preFill?.weightMt || '18');
  const [packages, setPackages] = useState('');
  const [consignorName, setConsignorName] = useState('');
  const [consigneeName, setConsigneeName] = useState('');
  const [ewayBillNo, setEwayBillNo] = useState('');
  const [goodsValue, setGoodsValue] = useState('');
  const [tripNotes, setTripNotes] = useState('');

  const [freightType, setFreightType] = useState<FreightType>('fixed');
  const [freightRate, setFreightRate] = useState('42000');
  const [loadingCharge, setLoadingCharge] = useState('0');
  const [unloadingCharge, setUnloadingCharge] = useState('0');
  const [detentionCharge, setDetentionCharge] = useState('0');
  const [otherCharge, setOtherCharge] = useState('0');
  const [commType, setCommType] = useState<'fixed' | 'percent'>('fixed');
  const [commValue, setCommValue] = useState('0');
  const [agentName, setAgentName] = useState('');
  const [customerAdvance, setCustomerAdvance] = useState('0');
  const [advanceMode, setAdvanceMode] = useState<'Cash' | 'UPI' | 'Bank transfer'>('UPI');
  const [driverCash, setDriverCash] = useState('5000');
  const [driverBatta, setDriverBatta] = useState('600');
  const [tdsPercent, setTdsPercent] = useState('0');
  const [generateBilty, setGenerateBilty] = useState(true);

  // Detail sub-tabs & modals (S-48 to S-54)
  const [detailTab, setDetailTab] = useState<'overview' | 'expenses' | 'diesel' | 'payments' | 'documents' | 'timeline'>('overview');
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [stageSelect, setStageSelect] = useState<TripStage>('In Transit');
  const [stageNote, setStageNote] = useState('');

  const [podModalOpen, setPodModalOpen] = useState(false);
  const [podDate, setPodDate] = useState(new Date().toISOString().slice(0, 10));
  const [podOdo, setPodOdo] = useState('');
  const [podShortageQty, setPodShortageQty] = useState('0');
  const [podShortageAmt, setPodShortageAmt] = useState('0');
  const [podDamageQty, setPodDamageQty] = useState('0');
  const [podDamageAmt, setPodDamageAmt] = useState('0');
  const [podDetentionDays, setPodDetentionDays] = useState('0');
  const [podDetentionAmt, setPodDetentionAmt] = useState('0');
  const [podReceiver, setPodReceiver] = useState('');
  const [podPhone, setPodPhone] = useState('');

  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeFinalPayment, setCloseFinalPayment] = useState('0');
  const [closeDriverSettle, setCloseDriverSettle] = useState('0');
  const [closeRemarks, setCloseRemarks] = useState('');

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Customer cancelled');
  const [cancelRefund, setCancelRefund] = useState('0');

  const [profitSummaryTripId, setProfitSummaryTripId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredTrips = useMemo(() => {
    if (!data) return [];
    return data.trips.filter((tr) => {
      if (tr.status !== statusTab) return false;
      const cus = data.customers.find((c) => c.id === tr.customer_id);
      const trk = data.trucks.find((t) => t.id === tr.truck_id);
      const drv = data.drivers.find((d) => d.id === tr.driver_id);
      const fin = data.tripFinancials[tr.id];
      if (payFilter !== 'all' && fin) {
        if (payFilter === 'paid' && fin.balanceDuePaise > 0) return false;
        if (payFilter === 'unpaid' && fin.receivedPaise > 0) return false;
        if (payFilter === 'partial' && (fin.receivedPaise === 0 || fin.balanceDuePaise === 0)) return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        tr.trip_no.toLowerCase().includes(q) ||
        tr.from_place.toLowerCase().includes(q) ||
        tr.to_place.toLowerCase().includes(q) ||
        (cus?.name.toLowerCase().includes(q) ?? false) ||
        (trk?.reg_no.toLowerCase().includes(q) ?? false) ||
        (drv?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [data, statusTab, search, payFilter]);

  if (!data) return null;

  const selectedTruck = data.trucks.find((t) => t.id === truckId);
  const selectedDriver = data.drivers.find((d) => d.id === driverId);
  const selectedCustomer = data.customers.find((c) => c.id === customerId);

  const freightQty =
    freightType === 'per_mt'
      ? Number(weightMt || 0)
      : freightType === 'per_km'
        ? Number(distanceKm || 0)
        : 1;
  const computedBaseFreightPaise = calculateBaseFreight(
    freightType,
    rupeesToPaise(Number(freightRate || 0)),
    freightQty
  );
  const computedExtrasPaise =
    rupeesToPaise(Number(loadingCharge || 0)) +
    rupeesToPaise(Number(unloadingCharge || 0)) +
    rupeesToPaise(Number(detentionCharge || 0)) +
    rupeesToPaise(Number(otherCharge || 0));
  const computedBalanceDuePaise =
    computedBaseFreightPaise + computedExtrasPaise - rupeesToPaise(Number(customerAdvance || 0));

  const truckExpiredDocs = selectedTruck
    ? data.documents.filter(
        (d) => d.owner_type === 'truck' && d.owner_id === selectedTruck.id && new Date(d.expiry_date).getTime() < Date.now()
      )
    : [];

  const handleQuickAddCustomer = async () => {
    if (!quickCusName.trim() || !quickCusMobile.trim()) {
      showToast('Name and mobile required', 'error');
      return;
    }
    const created = await apiPost('/api/customers', {
      name: quickCusName.trim(),
      mobile: quickCusMobile.trim(),
      city: quickCusCity.trim() || 'Morbi',
      state: 'Gujarat',
      type: 'Trader',
    });
    setCustomerId(created.id);
    setQuickCusOpen(false);
    setQuickCusName('');
    setQuickCusMobile('');
    showToast('Customer added');
  };

  const handleCreateTrip = async (status: 'running' | 'booked') => {
    if (!customerId || !truckId || !driverId || !fromPlace || !toPlace) {
      showToast('Please select Customer, Route, Truck, and Driver', 'error');
      return;
    }
    try {
      setSaving(true);
      const res = await apiPost('/api/trips', {
        booking_id: nav.preFill?.bookingId,
        parent_trip_id: nav.preFill?.parentTripId,
        customer_id: customerId,
        truck_id: truckId,
        driver_id: driverId,
        helper_name: helperName || undefined,
        from_place: fromPlace.split(',')[0].trim(),
        to_place: toPlace.split(',')[0].trim(),
        distance_km: Number(distanceKm || 0),
        start_date: startDate,
        expected_delivery: expectedDelivery || undefined,
        start_odometer: Number(startOdometer || selectedTruck?.current_odometer || 0),
        material,
        weight_mt: Number(weightMt || 0),
        packages: packages ? Number(packages) : undefined,
        consignor_name: consignorName || selectedCustomer?.name,
        consignee_name: consigneeName || undefined,
        eway_bill_no: ewayBillNo || undefined,
        goods_value_paise: goodsValue ? rupeesToPaise(Number(goodsValue)) : undefined,
        freight_type: freightType,
        freight_rate_paise: rupeesToPaise(Number(freightRate || 0)),
        freight_qty: freightQty,
        extra_charges_json: {
          loading_paise: rupeesToPaise(Number(loadingCharge || 0)),
          unloading_paise: rupeesToPaise(Number(unloadingCharge || 0)),
          detention_paise: rupeesToPaise(Number(detentionCharge || 0)),
          other_paise: rupeesToPaise(Number(otherCharge || 0)),
        },
        commission_type: commType,
        commission_value: commType === 'percent' ? Number(commValue || 0) : rupeesToPaise(Number(commValue || 0)),
        agent_name: agentName || undefined,
        customer_advance_paise: rupeesToPaise(Number(customerAdvance || 0)),
        advance_mode: advanceMode,
        driver_cash_given_paise: rupeesToPaise(Number(driverCash || 0)),
        driver_batta_per_day_paise: rupeesToPaise(Number(driverBatta || 0)),
        tds_percent: Number(tdsPercent || 0),
        stops: stops.map((s) => ({ place: s.place, drop_qty: Number(s.drop_qty || 0) })),
        status,
        generate_bilty: generateBilty,
        notes: tripNotes,
      });
      showToast(status === 'running' ? 'Trip shuru ho gayi' : 'Trip booked');
      if (generateBilty && res.bilty) {
        navigate('more', 'bilty_view', res.bilty.id);
      } else {
        navigate('trips', 'detail', res.trip.id);
      }
    } catch (e: any) {
      showToast(e.message || 'Failed to create trip', 'error');
    } finally {
      setSaving(false);
    }
  };

  // S-52 Trip Profit Summary Modal/Screen
  if (profitSummaryTripId) {
    const trip = data.trips.find((t) => t.id === profitSummaryTripId);
    const fin = trip ? data.tripFinancials[trip.id] : undefined;
    if (trip && fin) {
      const totalKm = Math.max(1, (trip.end_odometer || trip.start_odometer + trip.distance_km) - trip.start_odometer);
      const profitPerKm = Math.round(fin.netProfitPaise / totalKm);
      return (
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setProfitSummaryTripId(null);
                navigate('trips', 'main');
              }}
              className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]"
            >
              <ArrowLeft className="w-4 h-4" /> Done (Trips List)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500">Trip Profit Summary</div>
                <h2 className="text-xl font-bold text-[#0B2A4A] mt-0.5">
                  {trip.trip_no} · {trip.from_place} → {trip.to_place}
                </h2>
              </div>
              <StatusText tone="success" label="Closed" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Final Freight</div>
                <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">{formatINR(fin.totalFreightPaise)}</div>
              </div>
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-xs text-emerald-700 font-semibold">Cash Profit</div>
                <div className="text-xl font-bold font-mono-num text-[#16A34A] mt-1">{formatINR(fin.cashProfitPaise)}</div>
              </div>
              <div className="p-4 rounded-xl bg-[#0B2A4A] text-white col-span-2 sm:col-span-1">
                <div className="text-xs text-slate-300">True Net Profit</div>
                <div className="text-xl font-bold font-mono-num mt-1">{formatINR(fin.netProfitPaise)}</div>
              </div>
            </div>

            <div className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Base Freight + Extras + Detention − Deductions</span>
                <span className="font-mono-num font-semibold">{formatINR(fin.totalFreightPaise)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Diesel Expenses</span>
                <span className="font-mono-num text-[#DC2626]">-{formatINR(fin.dieselPaise)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Toll, Batta, Unloading &amp; Other Expenses</span>
                <span className="font-mono-num text-[#DC2626]">-{formatINR(fin.otherExpensesPaise)}</span>
              </div>
              <div className="py-2.5 flex justify-between font-bold">
                <span>Cash Profit</span>
                <span className="font-mono-num text-[#16A34A]">{formatINR(fin.cashProfitPaise)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Allocated Fixed Cost ({fin.tripDays} days: EMI + Insurance + Permit + Salary)</span>
                <span className="font-mono-num text-[#EA580C]">-{formatINR(fin.allocatedFixedCostPaise)}</span>
              </div>
              <div className="py-3 flex justify-between font-bold text-base">
                <span>Net Profit ({formatINR(profitPerKm)}/km)</span>
                <span className={`font-mono-num ${fin.netProfitPaise >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {formatINR(fin.netProfitPaise)}
                </span>
              </div>
            </div>
          </div>
        </div>
      );
    }
  }

  // S-38 to S-42 Create Trip 5-Step Wizard
  if (nav.subView === 'create') {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('trips', 'main')}
            className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Trips
          </button>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setWizardStep(s as any)}
                className={`w-7 h-7 rounded-full text-xs font-bold ${
                  wizardStep === s
                    ? 'bg-[#F59E0B] text-[#0B2A4A]'
                    : wizardStep > s
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-slate-200 text-slate-600'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          {wizardStep === 1 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0B2A4A]">Step 1: Customer &amp; Route</h2>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">Customer *</label>
                  <button
                    type="button"
                    onClick={() => setQuickCusOpen(!quickCusOpen)}
                    className="text-xs font-semibold text-[#2563EB] flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> + New Customer
                  </button>
                </div>
                <select
                  value={customerId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setCustomerId(cid);
                    const cus = data.customers.find((c) => c.id === cid);
                    if (cus?.rate_cards?.length) {
                      const match = cus.rate_cards.find(
                        (r) =>
                          r.from_place.toLowerCase() === fromPlace.split(',')[0].trim().toLowerCase() &&
                          r.to_place.toLowerCase() === toPlace.split(',')[0].trim().toLowerCase()
                      );
                      if (match) {
                        setFreightType(match.freight_type);
                        setFreightRate(String(paiseToRupees(match.rate_paise)));
                      }
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select customer...</option>
                  {data.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.city}) — Bal {formatINR(data.customerSummaries[c.id]?.outstandingPaise || 0)}
                    </option>
                  ))}
                </select>
              </div>

              {quickCusOpen && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    placeholder="Customer Name *"
                    value={quickCusName}
                    onChange={(e) => setQuickCusName(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                  <input
                    placeholder="Mobile *"
                    value={quickCusMobile}
                    onChange={(e) => setQuickCusMobile(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                  <div className="flex gap-2">
                    <input
                      placeholder="City"
                      value={quickCusCity}
                      onChange={(e) => setQuickCusCity(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleQuickAddCustomer}
                      className="px-3 py-2 rounded-lg bg-[#0B2A4A] text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">From *</label>
                  <input
                    list="tk-cities"
                    value={fromPlace}
                    onChange={(e) => setFromPlace(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">To *</label>
                  <input
                    list="tk-cities"
                    value={toPlace}
                    onChange={(e) => setToPlace(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <datalist id="tk-cities">
                  {CITIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              {/* Via Points (S-46) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Via Stops (Multi-drop)</span>
                  <button
                    type="button"
                    onClick={() => setStops([...stops, { place: '', drop_qty: '' }])}
                    className="text-xs font-semibold text-[#2563EB]"
                  >
                    + Add Stop
                  </button>
                </div>
                {stops.map((st, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      placeholder={`Stop ${idx + 1} city`}
                      value={st.place}
                      onChange={(e) => {
                        const copy = [...stops];
                        copy[idx].place = e.target.value;
                        setStops(copy);
                      }}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Drop MT"
                      value={st.drop_qty}
                      onChange={(e) => {
                        const copy = [...stops];
                        copy[idx].drop_qty = e.target.value;
                        setStops(copy);
                      }}
                      className="w-24 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setStops(stops.filter((_, i) => i !== idx))}
                      className="p-2 text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Distance (km)</label>
                  <input
                    type="number"
                    value={distanceKm}
                    onChange={(e) => setDistanceKm(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Trip Date *</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Delivery</label>
                  <input
                    type="date"
                    value={expectedDelivery}
                    onChange={(e) => setExpectedDelivery(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!customerId) {
                      showToast('Please select a customer', 'error');
                      return;
                    }
                    setWizardStep(2);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
                >
                  Next: Truck &amp; Driver
                </button>
              </div>
            </div>
          )}

          {wizardStep === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0B2A4A]">Step 2: Truck &amp; Driver</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Truck *</label>
                  <select
                    value={truckId}
                    onChange={(e) => {
                      const tid = e.target.value;
                      setTruckId(tid);
                      const trk = data.trucks.find((t) => t.id === tid);
                      if (trk) {
                        setStartOdometer(String(trk.current_odometer));
                        if (trk.default_driver_id && !driverId) setDriverId(trk.default_driver_id);
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Select truck...</option>
                    {data.trucks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.reg_no} · {t.body_type} ({t.capacity_mt} MT) — {t.status}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Driver *</label>
                  <select
                    value={driverId}
                    onChange={(e) => setDriverId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Select driver...</option>
                    {data.drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.status}) — Adv {formatINR(data.driverBalances[d.id] || 0)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(selectedTruck?.status === 'on_trip' || truckExpiredDocs.length > 0) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#EA580C] shrink-0" />
                  <span>
                    Warning: {selectedTruck?.status === 'on_trip' ? 'Truck is currently marked On Trip. ' : ''}
                    {truckExpiredDocs.length > 0 ? `${truckExpiredDocs.length} document(s) expired. ` : ''}
                    You can still continue anyway.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Starting Odometer *</label>
                  <input
                    type="number"
                    value={startOdometer}
                    onChange={(e) => setStartOdometer(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Helper Name (optional)</label>
                  <input
                    value={helperName}
                    onChange={(e) => setHelperName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setWizardStep(1)} className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold">
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!truckId || !driverId) {
                      showToast('Select Truck and Driver', 'error');
                      return;
                    }
                    setWizardStep(3);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
                >
                  Next: Load Details
                </button>
              </div>
            </div>
          )}

          {wizardStep === 3 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0B2A4A]">Step 3: Load Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Material *</label>
                  <select
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {['Tiles', 'Steel', 'Cement', 'Grain', 'Machinery', 'FMCG', 'Other'].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Weight (MT)</label>
                  <input
                    type="number"
                    value={weightMt}
                    onChange={(e) => setWeightMt(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Packages</label>
                  <input
                    type="number"
                    value={packages}
                    onChange={(e) => setPackages(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Consignor Name</label>
                  <input
                    value={consignorName}
                    onChange={(e) => setConsignorName(e.target.value)}
                    placeholder={selectedCustomer?.name || 'Sender'}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Consignee Name</label>
                  <input
                    value={consigneeName}
                    onChange={(e) => setConsigneeName(e.target.value)}
                    placeholder="Receiver"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">E-Way Bill / Invoice No</label>
                  <input
                    value={ewayBillNo}
                    onChange={(e) => setEwayBillNo(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Goods Value (₹)</label>
                  <input
                    type="number"
                    value={goodsValue}
                    onChange={(e) => setGoodsValue(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <div className="flex gap-2">
                  <input
                    value={tripNotes}
                    onChange={(e) => setTripNotes(e.target.value)}
                    placeholder="Loading instructions..."
                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                  <VoiceInputButton onTranscript={(txt) => setTripNotes(txt)} />
                </div>
              </div>
              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setWizardStep(2)} className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold">
                  Back
                </button>
                <button type="button" onClick={() => setWizardStep(4)} className="px-6 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm">
                  Next: Freight &amp; Advance
                </button>
              </div>
            </div>
          )}

          {wizardStep === 4 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0B2A4A]">Step 4: Freight &amp; Advance</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Freight Type *</label>
                  <select
                    value={freightType}
                    onChange={(e) => setFreightType(e.target.value as FreightType)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="fixed">Fixed</option>
                    <option value="per_mt">Per MT</option>
                    <option value="per_km">Per km</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rate (₹) *</label>
                  <input
                    type="number"
                    value={freightRate}
                    onChange={(e) => setFreightRate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Calculated Freight</label>
                  <div className="px-3 py-2.5 rounded-xl bg-slate-100 text-base font-bold font-mono-num text-[#0B2A4A]">
                    {formatINR(computedBaseFreightPaise)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loading (₹)</label>
                  <input type="number" value={loadingCharge} onChange={(e) => setLoadingCharge(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unloading (₹)</label>
                  <input type="number" value={unloadingCharge} onChange={(e) => setUnloadingCharge(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Detention (₹)</label>
                  <input type="number" value={detentionCharge} onChange={(e) => setDetentionCharge(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Other (₹)</label>
                  <input type="number" value={otherCharge} onChange={(e) => setOtherCharge(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Advance (₹)</label>
                  <input type="number" value={customerAdvance} onChange={(e) => setCustomerAdvance(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Advance Mode</label>
                  <select value={advanceMode} onChange={(e) => setAdvanceMode(e.target.value as any)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank transfer">Bank transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">TDS %</label>
                  <input type="number" value={tdsPercent} onChange={(e) => setTdsPercent(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cash Given to Driver (₹)</label>
                  <input type="number" value={driverCash} onChange={(e) => setDriverCash(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Driver Batta/Day (₹)</label>
                  <input type="number" value={driverBatta} onChange={(e) => setDriverBatta(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Agent Commission (₹)</label>
                  <div className="flex gap-1.5">
                    <select value={commType} onChange={(e) => setCommType(e.target.value as any)} className="px-2 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                      <option value="fixed">₹</option>
                      <option value="percent">%</option>
                    </select>
                    <input type="number" value={commValue} onChange={(e) => setCommValue(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
                  </div>
                </div>
              </div>

              {/* Live Summary Box */}
              <div className="p-4 rounded-xl bg-[#0B2A4A] text-white flex flex-wrap items-center justify-between gap-4 text-sm">
                <div>
                  Freight + Extras: <strong className="font-mono-num">{formatINR(computedBaseFreightPaise + computedExtrasPaise)}</strong>
                </div>
                <div>
                  Advance: <strong className="font-mono-num text-[#F59E0B]">-{formatINR(rupeesToPaise(Number(customerAdvance || 0)))}</strong>
                </div>
                <div>
                  Balance Due: <strong className="font-mono-num text-lg">{formatINR(computedBalanceDuePaise)}</strong>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setWizardStep(3)} className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold">
                  Back
                </button>
                <button type="button" onClick={() => setWizardStep(5)} className="px-6 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm">
                  Review &amp; Confirm
                </button>
              </div>
            </div>
          )}

          {wizardStep === 5 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0B2A4A]">Step 5: Review &amp; Confirm</h2>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="py-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500">Customer &amp; Route</div>
                    <div className="font-semibold text-slate-900">
                      {selectedCustomer?.name} · {fromPlace} → {toPlace} ({distanceKm} km)
                    </div>
                  </div>
                  <button type="button" onClick={() => setWizardStep(1)} className="text-xs font-semibold text-[#2563EB]">Edit</button>
                </div>
                <div className="py-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500">Truck &amp; Driver</div>
                    <div className="font-semibold text-slate-900">
                      {selectedTruck?.reg_no} · {selectedDriver?.name} (Odo: {startOdometer})
                    </div>
                  </div>
                  <button type="button" onClick={() => setWizardStep(2)} className="text-xs font-semibold text-[#2563EB]">Edit</button>
                </div>
                <div className="py-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500">Load</div>
                    <div className="font-semibold text-slate-900">{material} · {weightMt} MT</div>
                  </div>
                  <button type="button" onClick={() => setWizardStep(3)} className="text-xs font-semibold text-[#2563EB]">Edit</button>
                </div>
                <div className="py-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500">Freight &amp; Advance</div>
                    <div className="font-semibold text-slate-900 font-mono-num">
                      Total {formatINR(computedBaseFreightPaise + computedExtrasPaise)} · Adv {formatINR(rupeesToPaise(Number(customerAdvance || 0)))} · Driver Cash {formatINR(rupeesToPaise(Number(driverCash || 0)))}
                    </div>
                  </div>
                  <button type="button" onClick={() => setWizardStep(4)} className="text-xs font-semibold text-[#2563EB]">Edit</button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer pt-2">
                <input
                  type="checkbox"
                  checked={generateBilty}
                  onChange={(e) => setGenerateBilty(e.target.checked)}
                  className="w-4 h-4 accent-[#0B2A4A]"
                />
                Auto-generate Digital Bilty / LR after save
              </label>

              <div className="flex flex-col sm:flex-row gap-3 pt-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleCreateTrip('booked')}
                  className="px-5 py-3 rounded-xl border border-[#0B2A4A] text-[#0B2A4A] text-sm font-bold hover:bg-slate-50"
                >
                  Confirm as Booked (Start Later)
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleCreateTrip('running')}
                  className="flex-1 py-3 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-sm font-bold hover:bg-amber-400"
                >
                  {saving ? 'Starting Trip...' : 'Confirm & Start Trip'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // S-48 Trip Details Hub
  if (nav.subView === 'detail' && nav.selectedId) {
    const trip = data.trips.find((t) => t.id === nav.selectedId);
    if (!trip) return <EmptyState title="Trip not found" description="Select another trip from the list." actionLabel="All Trips" onAction={() => navigate('trips', 'main')} />;

    const truck = data.trucks.find((t) => t.id === trip.truck_id);
    const driver = data.drivers.find((d) => d.id === trip.driver_id);
    const customer = data.customers.find((c) => c.id === trip.customer_id);
    const fin = data.tripFinancials[trip.id];
    const tripExpenses = data.expenses.filter((e) => e.trip_id === trip.id);
    const tripFuel = data.fuelEntries.filter((f) => f.trip_id === trip.id);
    const tripLogs = data.tripStatusLogs.filter((l) => l.trip_id === trip.id);
    const tripBilty = data.bilties.find((b) => b.trip_id === trip.id);
    const tripAllocs = data.paymentAllocations.filter((a) => a.target_type === 'trip' && a.target_id === trip.id);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('trips', 'main')}
            className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]"
          >
            <ArrowLeft className="w-4 h-4" /> Trips
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {tripBilty ? (
              <button
                type="button"
                onClick={() => navigate('more', 'bilty_view', tripBilty.id)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" /> View LR ({tripBilty.lr_no})
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  const blt = await apiPost('/api/bilties', { trip_id: trip.id });
                  navigate('more', 'bilty_view', blt.id);
                }}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                + Generate LR/Bilty
              </button>
            )}
            <button
              type="button"
              onClick={() => setProfitSummaryTripId(trip.id)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B2A4A]"
            >
              Profit Summary
            </button>
            {trip.status !== 'closed' && trip.status !== 'cancelled' && can('trips', 'edit') && (
              <button
                type="button"
                onClick={() => setCancelModalOpen(true)}
                className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-[#DC2626]"
              >
                Cancel Trip
              </button>
            )}
          </div>
        </div>

        {/* Header & Route Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 font-mono-num">{trip.trip_no} · {formatDateDDMMYYYY(trip.start_date)}</div>
              <h2 className="text-xl font-bold text-[#0B2A4A] mt-0.5">
                {trip.from_place} → {trip.to_place}
              </h2>
              <div className="text-xs text-slate-600 mt-1">
                {customer?.name} · {truck?.reg_no} · {driver?.name} · {trip.material} ({trip.weight_mt} MT) · {trip.distance_km} km
              </div>
            </div>
            <StatusText
              tone={trip.status === 'closed' ? 'success' : trip.is_delayed ? 'danger' : 'info'}
              label={`${trip.status.toUpperCase()} · ${trip.current_stage}`}
            />
          </div>

          {/* Action Buttons by Status */}
          <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-100">
            {trip.status === 'booked' && (
              <button
                type="button"
                onClick={async () => {
                  await apiPatch(`/api/trips/${trip.id}`, { status: 'running' });
                  showToast('Trip started');
                }}
                className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold"
              >
                Start Trip Now (S-47)
              </button>
            )}
            {trip.status === 'running' && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('fleet', 'add_diesel', undefined, { truckId: trip.truck_id, tripId: trip.id })}
                  className="px-3.5 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Fuel className="w-3.5 h-3.5" /> Add Diesel
                </button>
                <button
                  type="button"
                  onClick={() => navigate('fleet', 'add_expense', undefined, { truckId: trip.truck_id, tripId: trip.id })}
                  className="px-3.5 py-2 rounded-xl border border-[#0B2A4A] text-[#0B2A4A] text-xs font-semibold flex items-center gap-1.5"
                >
                  <Receipt className="w-3.5 h-3.5" /> Add Expense
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStageSelect(trip.current_stage);
                    setStageModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Update Status
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPodOdo(String((trip.start_odometer || 0) + (trip.distance_km || 100)));
                    setPodModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold"
                >
                  Mark Delivered (POD)
                </button>
                <button
                  type="button"
                  onClick={() => navigate('more', 'gps')}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5" /> Track
                </button>
              </>
            )}
            {trip.status === 'delivered' && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('khata', 'receive_payment', undefined, { customerId: trip.customer_id })}
                  className="px-3.5 py-2 rounded-xl border border-[#0B2A4A] text-[#0B2A4A] text-xs font-semibold"
                >
                  Receive Payment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCloseFinalPayment(String(paiseToRupees(fin?.balanceDuePaise || 0)));
                    setCloseModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold"
                >
                  Close Trip &amp; Settle (S-51)
                </button>
              </>
            )}
            {trip.status === 'closed' && can('trips', 'edit') && (
              <button
                type="button"
                onClick={async () => {
                  await apiPatch(`/api/trips/${trip.id}`, { status: 'delivered' });
                  showToast('Trip reopened to Delivered');
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Reopen Trip (Owner)
              </button>
            )}
          </div>
        </div>

        {/* 3 Financial Summary Cards (Money, Expense, Live Profit) */}
        {fin && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
              <div className="text-xs text-slate-500 font-semibold">Money Card</div>
              <div className="text-xl font-bold font-mono-num text-slate-900">{formatINR(fin.totalFreightPaise)}</div>
              <div className="text-xs text-slate-500">
                Received: <span className="text-[#16A34A] font-mono-num font-semibold">{formatINR(fin.receivedPaise)}</span> · Due:{' '}
                <span className="text-[#DC2626] font-mono-num font-semibold">{formatINR(fin.balanceDuePaise)}</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
              <div className="text-xs text-slate-500 font-semibold">Expense Card</div>
              <div className="text-xl font-bold font-mono-num text-slate-900">{formatINR(fin.totalExpensesPaise)}</div>
              <div className="text-xs text-slate-500">
                Diesel: <span className="font-mono-num">{formatINR(fin.dieselPaise)}</span> · Other:{' '}
                <span className="font-mono-num">{formatINR(fin.otherExpensesPaise)}</span>
              </div>
            </div>

            <div
              className={`rounded-2xl border p-4 space-y-1.5 ${
                fin.cashProfitPaise >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'
              }`}
            >
              <div className="text-xs font-semibold text-slate-700">Live Trip Profit</div>
              <div
                className={`text-xl font-bold font-mono-num ${
                  fin.cashProfitPaise >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                }`}
              >
                {formatINR(fin.cashProfitPaise)} <span className="text-xs font-normal">(Cash)</span>
              </div>
              <div className="text-xs text-slate-600 font-mono-num">
                Net after fixed cost: <strong>{formatINR(fin.netProfitPaise)}</strong>
              </div>
            </div>
          </div>
        )}

        {/* Sub-Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="flex overflow-x-auto border-b border-slate-200 px-4 gap-5 text-xs font-semibold">
            {(['overview', 'expenses', 'diesel', 'payments', 'documents', 'timeline'] as const).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setDetailTab(tb)}
                className={`py-3 border-b-2 capitalize whitespace-nowrap ${
                  detailTab === tb ? 'border-[#F59E0B] text-[#0B2A4A]' : 'border-transparent text-slate-500'
                }`}
              >
                {tb}
              </button>
            ))}
          </div>

          <div className="p-5">
            {detailTab === 'overview' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="space-y-2">
                  <div><span className="text-slate-500">Consignor:</span> <strong>{trip.consignor_name || customer?.name}</strong></div>
                  <div><span className="text-slate-500">Consignee:</span> <strong>{trip.consignee_name || '—'}</strong></div>
                  <div><span className="text-slate-500">E-Way Bill:</span> <strong className="font-mono-num">{trip.eway_bill_no || '—'}</strong></div>
                  <div><span className="text-slate-500">Start Odometer:</span> <strong className="font-mono-num">{trip.start_odometer} km</strong></div>
                  <div><span className="text-slate-500">End Odometer:</span> <strong className="font-mono-num">{trip.end_odometer || '—'}</strong></div>
                </div>
                <div className="space-y-2">
                  <div><span className="text-slate-500">Driver Cash Given:</span> <strong className="font-mono-num">{formatINR(trip.driver_cash_given_paise)}</strong></div>
                  <div><span className="text-slate-500">Shortage Deduction:</span> <strong className="font-mono-num">{formatINR(trip.shortage_amount_paise)}</strong></div>
                  <div><span className="text-slate-500">Damage Deduction:</span> <strong className="font-mono-num">{formatINR(trip.damage_amount_paise)}</strong></div>
                  <div><span className="text-slate-500">Detention Added:</span> <strong className="font-mono-num">{formatINR(trip.detention_amount_paise)}</strong></div>
                  <div><span className="text-slate-500">POD Receiver:</span> <strong>{trip.pod_receiver_name || 'Pending'}</strong></div>
                </div>
              </div>
            )}

            {detailTab === 'expenses' && (
              <div className="divide-y divide-slate-100 text-sm">
                {tripExpenses.length === 0 ? (
                  <p className="text-slate-500 text-xs">No non-fuel expenses logged for this trip.</p>
                ) : (
                  tripExpenses.map((e) => (
                    <div key={e.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{e.category_name}</div>
                        <div className="text-xs text-slate-500">
                          {formatDateDDMMYYYY(e.exp_date)} · Paid by {e.paid_by} · {e.approval_status}
                        </div>
                      </div>
                      <span className="font-mono-num font-bold">{formatINR(e.amount_paise)}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'diesel' && (
              <div className="divide-y divide-slate-100 text-sm">
                {tripFuel.length === 0 ? (
                  <p className="text-slate-500 text-xs">No diesel fills linked to this trip.</p>
                ) : (
                  tripFuel.map((f) => (
                    <div key={f.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{f.litres} L @ {formatINR(f.rate_paise, true)}/L</div>
                        <div className="text-xs text-slate-500">
                          {formatDateDDMMYYYY(f.fuel_date)} · Odo {f.odometer} km · {f.approval_status}
                        </div>
                      </div>
                      <span className="font-mono-num font-bold">{formatINR(f.amount_paise)}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'payments' && (
              <div className="divide-y divide-slate-100 text-sm">
                {tripAllocs.length === 0 ? (
                  <p className="text-slate-500 text-xs">No payments allocated yet.</p>
                ) : (
                  tripAllocs.map((a) => {
                    const p = data.payments.find((x) => x.id === a.payment_id);
                    return (
                      <div key={a.id} className="py-2.5 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-slate-900">{p?.mode || 'Payment'} · {p?.reference || 'Allocated'}</div>
                          <div className="text-xs text-slate-500">{formatDateDDMMYYYY(p?.pay_date)}</div>
                        </div>
                        <span className="font-mono-num font-bold text-[#16A34A]">{formatINR(a.amount_paise)}</span>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {detailTab === 'documents' && (
              <div className="text-sm space-y-2">
                <div>Bilty / LR: <strong>{tripBilty?.lr_no || 'Not generated'}</strong></div>
                <div>POD Status: <strong>{trip.pod_url ? `Uploaded (${trip.pod_url})` : 'Pending delivery'}</strong></div>
              </div>
            )}

            {detailTab === 'timeline' && (
              <div className="space-y-3">
                {tripLogs.map((l) => (
                  <div key={l.id} className="flex items-start gap-3 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] mt-0.5 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">{l.status}</div>
                      <div className="text-slate-500">{l.note} · {l.logged_by} · {formatDateDDMMYYYY(l.logged_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* S-49 Update Stage Modal */}
        {stageModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
              <h3 className="font-bold text-base text-[#0B2A4A]">Update Trip Status</h3>
              <select value={stageSelect} onChange={(e) => setStageSelect(e.target.value as TripStage)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                {STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
              <input placeholder="Location / note..." value={stageNote} onChange={(e) => setStageNote(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setStageModalOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">Cancel</button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiPost(`/api/trips/${trip.id}/stage`, { stage: stageSelect, note: stageNote });
                    setStageModalOpen(false);
                    showToast(`Updated to ${stageSelect}`);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold"
                >
                  Update
                </button>
              </div>
            </div>
          </div>
        )}

        {/* S-50 Delivery Confirmation POD Modal */}
        {podModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
              <h3 className="font-bold text-base text-[#0B2A4A]">Confirm Delivery &amp; POD</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-semibold block mb-1">Delivery Date *</label>
                  <input type="date" value={podDate} onChange={(e) => setPodDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Ending Odometer * (≥ {trip.start_odometer})</label>
                  <input type="number" value={podOdo} onChange={(e) => setPodOdo(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Shortage Qty</label>
                  <input type="number" value={podShortageQty} onChange={(e) => setPodShortageQty(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Shortage Deduction (₹)</label>
                  <input type="number" value={podShortageAmt} onChange={(e) => setPodShortageAmt(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Damage Qty</label>
                  <input type="number" value={podDamageQty} onChange={(e) => setPodDamageQty(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Damage Deduction (₹)</label>
                  <input type="number" value={podDamageAmt} onChange={(e) => setPodDamageAmt(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Detention Days</label>
                  <input type="number" value={podDetentionDays} onChange={(e) => setPodDetentionDays(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Detention Charge (₹)</label>
                  <input type="number" value={podDetentionAmt} onChange={(e) => setPodDetentionAmt(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Receiver Name *</label>
                  <input value={podReceiver} onChange={(e) => setPodReceiver(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Receiver Phone</label>
                  <input value={podPhone} onChange={(e) => setPodPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPodModalOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">Cancel</button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiPost(`/api/trips/${trip.id}/deliver`, {
                        delivered_at: podDate,
                        end_odometer: Number(podOdo),
                        shortage_qty: Number(podShortageQty),
                        shortage_amount_paise: rupeesToPaise(Number(podShortageAmt || 0)),
                        damage_qty: Number(podDamageQty),
                        damage_amount_paise: rupeesToPaise(Number(podDamageAmt || 0)),
                        detention_days: Number(podDetentionDays),
                        detention_amount_paise: rupeesToPaise(Number(podDetentionAmt || 0)),
                        pod_receiver_name: podReceiver || 'Consignee',
                        pod_receiver_phone: podPhone,
                      });
                      setPodModalOpen(false);
                      showToast('Delivery confirmed & freight adjusted');
                    } catch (e: any) {
                      showToast(e.message, 'error');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold"
                >
                  Confirm Delivery
                </button>
              </div>
            </div>
          </div>
        )}

        {/* S-51 Close Trip Final Settlement Modal */}
        {closeModalOpen && fin && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
              <h3 className="font-bold text-base text-[#0B2A4A]">Close Trip — Final Settlement</h3>
              <div className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                <div className="flex justify-between"><span>Final Freight:</span><strong className="font-mono-num">{formatINR(fin.totalFreightPaise)}</strong></div>
                <div className="flex justify-between"><span>Balance Due from Customer:</span><strong className="font-mono-num text-[#DC2626]">{formatINR(fin.balanceDuePaise)}</strong></div>
                <div className="flex justify-between"><span>Driver Cash Given:</span><strong className="font-mono-num">{formatINR(trip.driver_cash_given_paise)}</strong></div>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold block mb-1">Final Payment Received Now (₹, optional)</label>
                  <input type="number" value={closeFinalPayment} onChange={(e) => setCloseFinalPayment(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Driver Cash Settlement Amount (₹)</label>
                  <input type="number" value={closeDriverSettle} onChange={(e) => setCloseDriverSettle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Closing Remarks</label>
                  <input value={closeRemarks} onChange={(e) => setCloseRemarks(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCloseModalOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">Cancel</button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiPost(`/api/trips/${trip.id}/close`, {
                      final_payment_paise: rupeesToPaise(Number(closeFinalPayment || 0)),
                      driver_settlement_paise: rupeesToPaise(Number(closeDriverSettle || 0)),
                      closing_remarks: closeRemarks,
                    });
                    setCloseModalOpen(false);
                    setProfitSummaryTripId(trip.id);
                    showToast('Trip closed & settled');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold"
                >
                  Close Trip
                </button>
              </div>
            </div>
          </div>
        )}

        {/* S-54 Cancel Trip Modal */}
        {cancelModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
              <h3 className="font-bold text-base text-[#DC2626]">Cancel Trip</h3>
              <select value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <option value="Customer cancelled">Customer cancelled</option>
                <option value="Truck breakdown">Truck breakdown</option>
                <option value="Other">Other</option>
              </select>
              <div>
                <label className="text-xs font-semibold block mb-1">Refund Advance Amount (₹)</label>
                <input type="number" value={cancelRefund} onChange={(e) => setCancelRefund(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCancelModalOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">Back</button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiPost(`/api/trips/${trip.id}/cancel`, {
                        reason: cancelReason,
                        refund_advance_paise: rupeesToPaise(Number(cancelRefund || 0)),
                      });
                      setCancelModalOpen(false);
                      navigate('trips', 'main');
                      showToast('Trip cancelled');
                    } catch (e: any) {
                      showToast(e.message, 'error');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold"
                >
                  Confirm Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // S-37 Trip List
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0B2A4A]">Trips ({data.trips.length})</h2>
          <p className="text-xs text-slate-500">Create, track stages, confirm POD, and close with true net profit.</p>
        </div>
        {can('trips', 'add') && (
          <button
            type="button"
            onClick={() => navigate('trips', 'create')}
            className="px-4 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold hover:bg-amber-400 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Trip
          </button>
        )}
      </div>

      {/* Status Segmented Tabs + Search + Payment Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
          {(['booked', 'running', 'delivered', 'closed', 'cancelled'] as TripStatus[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusTab(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                statusTab === st ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st} ({data.trips.filter((x) => x.status === st).length})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search trip, truck, route..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
          </div>
          <select
            value={payFilter}
            onChange={(e) => setPayFilter(e.target.value as any)}
            aria-label="Payment status filter"
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="all">All Payments</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </select>
        </div>
      </div>

      {filteredTrips.length === 0 ? (
        <EmptyState
          title={`No ${statusTab} trips`}
          description="Create a new trip or switch status tabs."
          actionLabel={can('trips', 'add') ? '+ New Trip' : undefined}
          onAction={() => navigate('trips', 'create')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTrips.map((trip) => {
            const truck = data.trucks.find((t) => t.id === trip.truck_id);
            const driver = data.drivers.find((d) => d.id === trip.driver_id);
            const customer = data.customers.find((c) => c.id === trip.customer_id);
            const fin = data.tripFinancials[trip.id];
            const isPaid = fin && fin.balanceDuePaise <= 0;

            return (
              <div key={trip.id} className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-slate-300 transition-colors flex flex-col justify-between gap-3">
                <button
                  type="button"
                  onClick={() => navigate('trips', 'detail', trip.id)}
                  className="text-left space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-num text-slate-500">
                      {trip.trip_no} · {formatDateDDMMYYYY(trip.start_date)}
                    </span>
                    <StatusText
                      tone={isPaid ? 'success' : trip.is_delayed ? 'danger' : 'warning'}
                      label={isPaid ? 'Paid' : `Due ${formatINR(fin?.balanceDuePaise || 0)}`}
                    />
                  </div>
                  <div className="text-base font-bold text-[#0B2A4A] flex items-center gap-1.5">
                    <Route className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span>{trip.from_place} → {trip.to_place}</span>
                  </div>
                  <div className="text-xs text-slate-600 flex flex-wrap gap-x-2 gap-y-1">
                    <span className="font-semibold text-slate-800">{customer?.name}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1"><TruckIcon className="w-3.5 h-3.5" />{truck?.reg_no}</span>
                    <span>·</span>
                    <span>{driver?.name}</span>
                    <span>·</span>
                    <span>{trip.current_stage}</span>
                  </div>
                </button>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div className="font-mono-num">
                    <span className="text-slate-500">Freight </span>
                    <strong className="text-slate-900 text-sm">{formatINR(fin?.totalFreightPaise || 0)}</strong>
                    {trip.status === 'closed' && fin && (
                      <span className="ml-2 text-[#16A34A] font-semibold">Profit {formatINR(fin.cashProfitPaise)}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('fleet', 'add_expense', undefined, { truckId: trip.truck_id, tripId: trip.id })}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
                    >
                      + Expense
                    </button>
                    {driver && (
                      <a
                        href={`tel:${driver.mobile}`}
                        className="p-1.5 rounded-lg border border-slate-200 text-[#0B2A4A] hover:bg-slate-50"
                        aria-label={`Call ${driver.name}`}
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
