import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  CheckSquare,
  Download,
  FileBarChart2,
  FileText,
  History,
  LayoutGrid,
  LogOut,
  MapPin,
  Navigation,
  Package,
  Phone,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Route,
  Settings,
  Shield,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  calculateTotalFreight,
  formatDateDDMMYYYY,
  formatINR,
  rupeesToPaise,
} from '../../shared/formulas';
import { ROLE_PERMISSION_MATRIX } from '../../shared/permissions';
import type { LanguageCode, UserRole } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { EmptyState, IncomeExpenseBarChart, SkeletonCards, StatusText } from './ChartsAndUI';

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const csv = [headers, ...rows]
    .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function docStatus(expiry: string): 'expired' | 'expiring' | 'ok' {
  const diffDays = Math.ceil((new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'expired';
  if (diffDays <= 30) return 'expiring';
  return 'ok';
}

export const MoreModules: React.FC = () => {
  const {
    data,
    loading,
    nav,
    navigate,
    apiPost,
    apiPatch,
    showToast,
    can,
    language,
    setLanguage,
    largeText,
    setLargeText,
    setAuthenticated,
    t,
  } = useApp();

  const sub = nav.subView || 'main';

  // Local state
  const [bookingTab, setBookingTab] = useState<'enquiry' | 'confirmed' | 'assigned' | 'cancelled'>('enquiry');
  const [showNewBooking, setShowNewBooking] = useState(false);
  const [bkForm, setBkForm] = useState({
    customer_id: '',
    from_place: 'Morbi',
    to_place: 'Delhi',
    material: 'Tiles',
    weight_mt: '18',
    truck_type: 'Open body',
    pickup_date: new Date().toISOString().slice(0, 10),
    quoted_freight: '42000',
  });

  const [docTab, setDocTab] = useState<'truck' | 'driver' | 'business' | 'challans'>('truck');
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [docForm, setDocForm] = useState({
    owner_type: 'truck' as 'truck' | 'driver' | 'business',
    owner_id: '',
    doc_type: 'National Permit',
    doc_no: '',
    issue_date: new Date().toISOString().slice(0, 10),
    expiry_date: '2027-06-30',
    renewal_cost: '',
    record_as_expense: true,
  });
  const [showAddChallan, setShowAddChallan] = useState(false);
  const [chlForm, setChlForm] = useState({
    truck_id: '',
    driver_id: '',
    challan_no: '',
    challan_date: new Date().toISOString().slice(0, 10),
    amount: '',
    status: 'Pending',
    borne_by: 'Driver',
    reason: 'Overload / Highway speed camera',
  });

  const [invTab, setInvTab] = useState<'bilties' | 'invoices'>(sub === 'bilty_view' ? 'bilties' : 'invoices');
  const [selectedBiltyId, setSelectedBiltyId] = useState<string | null>(nav.selectedId || null);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [showNewInvoice, setShowNewInvoice] = useState(false);
  const [invCustId, setInvCustId] = useState('');
  const [invTripIds, setInvTripIds] = useState<string[]>([]);
  const [invGstMode, setInvGstMode] = useState<'RCM' | '5%' | '12%' | 'None'>('RCM');

  const [selectedReport, setSelectedReport] = useState<string>('Trip Register');
  const [rejectId, setRejectId] = useState<{ kind: 'fuel' | 'expense'; id: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('Slip photo unclear');
  const [editApproveAmount, setEditApproveAmount] = useState<Record<string, string>>({});

  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffForm, setStaffForm] = useState({ name: '', mobile: '', role: 'manager' as UserRole });
  const [selectedGpsTruckId, setSelectedGpsTruckId] = useState<string>('');
  const [playbackActive, setPlaybackActive] = useState(false);
  const [notifTab, setNotifTab] = useState<'all' | 'alert' | 'reminder' | 'activity'>('all');

  const [bizEdit, setBizEdit] = useState({
    name: data?.activeBusiness?.name || '',
    gstin: data?.activeBusiness?.gstin || '',
    address: data?.activeBusiness?.address || '',
    bilty_prefix: data?.activeBusiness?.bilty_prefix || 'PR',
  });

  if (loading || !data) return <SkeletonCards count={4} />;

  const pendingFuel = data.fuelEntries.filter((f) => f.approval_status === 'pending' && !f.is_deleted);
  const pendingExp = data.expenses.filter((e) => e.approval_status === 'pending' && !e.is_deleted);
  const pendingCount = pendingFuel.length + pendingExp.length;

  const menuTiles = [
    { id: 'bookings', title: 'Load Booking & Return Loads', desc: 'Enquiries, quotes & empty-km control', icon: <Package className="w-5 h-5 text-[#F59E0B]" />, show: true },
    { id: 'invoices', title: 'Invoices & Digital Bilty (LR)', desc: 'GST invoices, LR slips & tracking links', icon: <FileText className="w-5 h-5 text-[#2563EB]" />, show: can('invoice_bilty', 'view') },
    { id: 'documents', title: 'Document Vault & Challans', desc: 'RC, Permit, Insurance, RTO challans', icon: <Shield className="w-5 h-5 text-[#16A34A]" />, show: can('truck_documents', 'view') },
    { id: 'approvals', title: `Approvals Queue (${pendingCount})`, desc: 'Verify driver diesel & expense entries', icon: <CheckSquare className="w-5 h-5 text-[#EA580C]" />, show: can('approvals', 'view') },
    { id: 'reports', title: 'Reports & Tally Export', desc: 'Trip, truck, ageing & CSV voucher export', icon: <FileBarChart2 className="w-5 h-5 text-[#0B2A4A]" />, show: can('reports', 'view') },
    { id: 'gps', title: 'GPS Live Fleet Map', desc: 'Truck pins, speed, stops & playback', icon: <MapPin className="w-5 h-5 text-[#DC2626]" />, show: can('gps', 'view') },
    { id: 'staff', title: 'Staff & Role Permissions', desc: 'Managers, accountants & access matrix', icon: <Users className="w-5 h-5 text-[#0B2A4A]" />, show: can('staff_roles', 'view') },
    { id: 'audit', title: 'Activity & Audit Log', desc: 'Before/after trail for edits & deletes', icon: <History className="w-5 h-5 text-slate-600" />, show: can('audit_log', 'view') },
    { id: 'notifications', title: 'Notifications & Alerts', desc: 'Expiry, service, low mileage alerts', icon: <Bell className="w-5 h-5 text-[#F59E0B]" />, show: true },
    { id: 'settings', title: 'Settings & Cloud Backup', desc: 'Business profile, language & JSON export', icon: <Settings className="w-5 h-5 text-slate-700" />, show: true },
  ];

  // ==================== HUB MENU ====================
  if (sub === 'main') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#0B2A4A]">{t('navMore')}</h2>
          <p className="text-xs text-slate-500">All transport office tools, compliance, billing &amp; controls</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {menuTiles.filter((m) => m.show).map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => navigate('more', tile.id)}
              className="bg-white rounded-2xl border border-slate-200 p-5 text-left hover:border-[#0B2A4A] transition-colors flex items-start gap-3.5"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                {tile.icon}
              </div>
              <div>
                <div className="text-sm font-bold text-[#0B2A4A]">{tile.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{tile.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const backHeader = (title: string) => (
    <div className="flex items-center justify-between gap-3 mb-4">
      <button type="button" onClick={() => navigate('more', 'main')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
        <ArrowLeft className="w-4 h-4" /> All Tools
      </button>
      <h2 className="text-lg font-bold text-[#0B2A4A]">{title}</h2>
    </div>
  );

  // ==================== S-89 TO S-96 LOAD BOOKING & RETURN LOADS ====================
  if (sub === 'bookings' || sub === 'return_loads') {
    const runningTrips = data.trips.filter((t) => t.status === 'running' && !t.is_deleted);
    const totalKm = data.trips.reduce((s, t) => s + (t.distance_km || 0), 0);
    const emptyKm = data.emptyRuns.reduce((s, e) => s + e.empty_km, 0);
    const emptyLostPaise = data.emptyRuns.reduce((s, e) => s + e.estimated_fuel_cost_paise, 0);

    return (
      <div className="space-y-5">
        {backHeader('Load Booking & Return Load Board')}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => navigate('more', 'bookings')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${sub === 'bookings' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}
            >
              Load Bookings ({data.bookings.length})
            </button>
            <button
              type="button"
              onClick={() => navigate('more', 'return_loads')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${sub === 'return_loads' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}
            >
              Return Load Board ({runningTrips.length})
            </button>
          </div>
          <button type="button" onClick={() => setShowNewBooking(!showNewBooking)} className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> New Booking
          </button>
        </div>

        {showNewBooking && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost('/api/bookings', {
                customer_id: bkForm.customer_id || data.customers[0]?.id,
                from_place: bkForm.from_place,
                to_place: bkForm.to_place,
                material: bkForm.material,
                weight_mt: Number(bkForm.weight_mt || 0),
                truck_type: bkForm.truck_type,
                pickup_date: bkForm.pickup_date,
                quoted_freight_paise: rupeesToPaise(Number(bkForm.quoted_freight || 0)),
                status: 'enquiry',
              });
              showToast('Booking enquiry saved');
              setShowNewBooking(false);
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3"
          >
            <select value={bkForm.customer_id || data.customers[0]?.id} onChange={(e) => setBkForm({ ...bkForm, customer_id: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              {data.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input value={bkForm.from_place} onChange={(e) => setBkForm({ ...bkForm, from_place: e.target.value })} placeholder="From *" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <input value={bkForm.to_place} onChange={(e) => setBkForm({ ...bkForm, to_place: e.target.value })} placeholder="To *" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <input type="number" value={bkForm.quoted_freight} onChange={(e) => setBkForm({ ...bkForm, quoted_freight: e.target.value })} placeholder="Quoted Freight (₹)" className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            <input value={bkForm.material} onChange={(e) => setBkForm({ ...bkForm, material: e.target.value })} placeholder="Material" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <input type="number" value={bkForm.weight_mt} onChange={(e) => setBkForm({ ...bkForm, weight_mt: e.target.value })} placeholder="Weight (MT)" className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            <input type="date" value={bkForm.pickup_date} onChange={(e) => setBkForm({ ...bkForm, pickup_date: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Save Enquiry</button>
          </form>
        )}

        {sub === 'bookings' && (
          <div className="space-y-4">
            <div className="flex gap-1.5 flex-wrap">
              {(['enquiry', 'confirmed', 'assigned', 'cancelled'] as const).map((tb) => (
                <button
                  key={tb}
                  type="button"
                  onClick={() => setBookingTab(tb)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border capitalize ${
                    bookingTab === tb ? 'bg-[#0B2A4A] text-white border-[#0B2A4A]' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {tb}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.bookings
                .filter((b) => (bookingTab === 'assigned' ? b.status === 'assigned' || b.status === 'converted' : b.status === bookingTab))
                .map((bk) => {
                  const cust = data.customers.find((c) => c.id === bk.customer_id);
                  return (
                    <div key={bk.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-[#0B2A4A]">{bk.from_place} → {bk.to_place}</div>
                          <div className="text-xs text-slate-500">{cust?.name} · {bk.material} ({bk.weight_mt} MT) · {formatDateDDMMYYYY(bk.pickup_date)}</div>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-[#16A34A]">{formatINR(bk.quoted_freight_paise)}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {bk.status === 'enquiry' && (
                          <button type="button" onClick={() => apiPatch(`/api/bookings/${bk.id}`, { status: 'confirmed' })} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">
                            Confirm
                          </button>
                        )}
                        {bk.status !== 'cancelled' && bk.status !== 'converted' && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate('trips', 'create', undefined, {
                                bookingId: bk.id,
                                customerId: bk.customer_id,
                                fromPlace: bk.from_place,
                                toPlace: bk.to_place,
                                material: bk.material,
                                weightMt: bk.weight_mt,
                                quotedFreight: bk.quoted_freight_paise / 100,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold"
                          >
                            Convert to Trip
                          </button>
                        )}
                        {bk.status !== 'cancelled' && bk.status !== 'converted' && (
                          <button type="button" onClick={() => apiPatch(`/api/bookings/${bk.id}`, { status: 'cancelled' })} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#DC2626]">
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {sub === 'return_loads' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Empty Return Km (This Month)</div>
                <div className="text-xl font-bold font-mono-num text-[#EA580C] mt-1">{emptyKm.toLocaleString('en-IN')} km</div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Estimated Fuel Wasted</div>
                <div className="text-xl font-bold font-mono-num text-[#DC2626] mt-1">{formatINR(emptyLostPaise)}</div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Empty-Run %</div>
                <div className="text-xl font-bold font-mono-num text-[#0B2A4A] mt-1">{totalKm > 0 ? ((emptyKm / totalKm) * 100).toFixed(1) : '0.0'}%</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {runningTrips.map((tr) => {
                const trk = data.trucks.find((x) => x.id === tr.truck_id);
                return (
                  <div key={tr.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#0B2A4A]">{trk?.reg_no} · Nearing {tr.to_place}</div>
                      <div className="text-xs text-slate-500">Current trip: {tr.trip_no} ({tr.from_place} → {tr.to_place}) · ETA {formatDateDDMMYYYY(tr.expected_delivery)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        navigate('trips', 'create', undefined, {
                          truckId: tr.truck_id,
                          driverId: tr.driver_id,
                          fromPlace: tr.to_place,
                          toPlace: tr.from_place,
                          parentTripId: tr.id,
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold"
                    >
                      Add Return Load ({tr.to_place} → {tr.from_place})
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== S-131 TO S-136 DOCUMENT VAULT & CHALLANS ====================
  if (sub === 'documents' || sub === 'challans') {
    const docs = data.documents;
    const expiredCount = docs.filter((d) => docStatus(d.expiry_date) === 'expired').length;
    const expiringCount = docs.filter((d) => docStatus(d.expiry_date) === 'expiring').length;
    const okCount = docs.filter((d) => docStatus(d.expiry_date) === 'ok').length;

    return (
      <div className="space-y-5">
        {backHeader('Document Vault & RTO Challan Tracker')}

        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Valid (OK)</div>
            <div className="text-2xl font-bold font-mono-num text-[#16A34A]">{okCount}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Expiring (&le;30d)</div>
            <div className="text-2xl font-bold font-mono-num text-[#EA580C]">{expiringCount}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Expired</div>
            <div className="text-2xl font-bold font-mono-num text-[#DC2626]">{expiredCount}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
            {[
              { id: 'truck', label: 'Truck Docs' },
              { id: 'driver', label: 'Driver Docs' },
              { id: 'business', label: 'Business Docs' },
              { id: 'challans', label: `RTO Challans (${data.challans.length})` },
            ].map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setDocTab(tb.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${docTab === tb.id ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}
              >
                {tb.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {docTab !== 'challans' ? (
              <button type="button" onClick={() => setShowAddDoc(!showAddDoc)} className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Upload / Renew Doc
              </button>
            ) : (
              <button type="button" onClick={() => setShowAddChallan(!showAddChallan)} className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Add Challan
              </button>
            )}
          </div>
        </div>

        {showAddDoc && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost('/api/documents', {
                owner_type: docForm.owner_type,
                owner_id: docForm.owner_id || (docForm.owner_type === 'truck' ? data.trucks[0]?.id : docForm.owner_type === 'driver' ? data.drivers[0]?.id : data.activeBusiness.id),
                doc_type: docForm.doc_type,
                doc_no: docForm.doc_no,
                issue_date: docForm.issue_date,
                expiry_date: docForm.expiry_date,
                renewal_cost_paise: rupeesToPaise(Number(docForm.renewal_cost || 0)),
                record_as_expense: docForm.record_as_expense,
              });
              showToast('Document saved');
              setShowAddDoc(false);
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <select value={docForm.owner_id || data.trucks[0]?.id} onChange={(e) => setDocForm({ ...docForm, owner_id: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              {data.trucks.map((trk) => <option key={trk.id} value={trk.id}>Truck: {trk.reg_no}</option>)}
            </select>
            <select value={docForm.doc_type} onChange={(e) => setDocForm({ ...docForm, doc_type: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              {['RC', 'Insurance', 'Fitness', 'National Permit', 'State Permit', 'PUC', 'Road Tax'].map((dt) => (
                <option key={dt} value={dt}>{dt}</option>
              ))}
            </select>
            <input required value={docForm.doc_no} onChange={(e) => setDocForm({ ...docForm, doc_no: e.target.value })} placeholder="Document No *" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <input type="date" value={docForm.expiry_date} onChange={(e) => setDocForm({ ...docForm, expiry_date: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <input type="number" value={docForm.renewal_cost} onChange={(e) => setDocForm({ ...docForm, renewal_cost: e.target.value })} placeholder="Renewal Cost (₹)" className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Save Document</button>
          </form>
        )}

        {showAddChallan && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost('/api/challans', {
                truck_id: chlForm.truck_id || data.trucks[0]?.id,
                driver_id: chlForm.driver_id || data.drivers[0]?.id,
                challan_no: chlForm.challan_no,
                challan_date: chlForm.challan_date,
                amount_paise: rupeesToPaise(Number(chlForm.amount || 0)),
                status: chlForm.status,
                borne_by: chlForm.borne_by,
                reason: chlForm.reason,
              });
              showToast('Challan saved');
              setShowAddChallan(false);
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <select value={chlForm.truck_id || data.trucks[0]?.id} onChange={(e) => setChlForm({ ...chlForm, truck_id: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              {data.trucks.map((trk) => <option key={trk.id} value={trk.id}>{trk.reg_no}</option>)}
            </select>
            <input required value={chlForm.challan_no} onChange={(e) => setChlForm({ ...chlForm, challan_no: e.target.value })} placeholder="Challan No *" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <input required type="number" value={chlForm.amount} onChange={(e) => setChlForm({ ...chlForm, amount: e.target.value })} placeholder="Amount (₹) *" className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            <select value={chlForm.borne_by} onChange={(e) => setChlForm({ ...chlForm, borne_by: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              <option value="Driver">Driver (Recover via Ledger)</option>
              <option value="Owner">Owner</option>
            </select>
            <input value={chlForm.reason} onChange={(e) => setChlForm({ ...chlForm, reason: e.target.value })} placeholder="Reason" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Save Challan</button>
          </form>
        )}

        {docTab !== 'challans' ? (
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {docs
              .filter((d) => d.owner_type === docTab)
              .map((doc) => {
                const st = docStatus(doc.expiry_date);
                const ownerLabel =
                  doc.owner_type === 'truck'
                    ? data.trucks.find((x) => x.id === doc.owner_id)?.reg_no
                    : doc.owner_type === 'driver'
                      ? data.drivers.find((x) => x.id === doc.owner_id)?.name
                      : data.activeBusiness.name;
                return (
                  <div key={doc.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#0B2A4A]">{ownerLabel} · {doc.doc_type}</div>
                      <div className="text-xs text-slate-500">No: {doc.doc_no} · Expires {formatDateDDMMYYYY(doc.expiry_date)}</div>
                    </div>
                    <StatusText tone={st === 'expired' ? 'danger' : st === 'expiring' ? 'warning' : 'success'} label={st === 'expired' ? 'Expired' : st === 'expiring' ? 'Expiring Soon' : 'Valid'} />
                  </div>
                );
              })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {data.challans.map((c) => {
              const trk = data.trucks.find((x) => x.id === c.truck_id);
              const drv = data.drivers.find((x) => x.id === c.driver_id);
              return (
                <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[#0B2A4A]">{c.challan_no} · {trk?.reg_no}</div>
                    <div className="text-xs text-slate-500">{formatDateDDMMYYYY(c.challan_date)} · {c.reason} · Borne by: <strong>{c.borne_by}</strong> {drv ? `(${drv.name})` : ''}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold font-mono-num text-[#DC2626]">{formatINR(c.amount_paise)}</div>
                    <div className="text-[11px] font-semibold text-slate-600">{c.status}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ==================== S-137 TO S-142 INVOICES & DIGITAL BILTY ====================
  if (sub === 'invoices' || sub === 'bilty_view') {
    const activeBilty = data.bilties.find((b) => b.id === (selectedBiltyId || nav.selectedId)) || data.bilties[0];
    const activeInvoice = data.invoices.find((i) => i.id === selectedInvoiceId);

    const eligibleCustId = invCustId || data.customers[0]?.id || '';
    const unbilledTrips = data.trips.filter(
      (t) =>
        t.customer_id === eligibleCustId &&
        !t.is_deleted &&
        t.status !== 'cancelled' &&
        !data.invoiceTrips.some((it) => it.trip_id === t.id)
    );

    return (
      <div className="space-y-5">
        {backHeader('Invoices & Digital Bilty (LR)')}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button type="button" onClick={() => setInvTab('invoices')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${invTab === 'invoices' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>
              Tax Invoices ({data.invoices.length})
            </button>
            <button type="button" onClick={() => setInvTab('bilties')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${invTab === 'bilties' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}>
              Digital Bilty / LR ({data.bilties.length})
            </button>
          </div>
          {can('invoice_bilty', 'add') && (
            <button type="button" onClick={() => setShowNewInvoice(!showNewInvoice)} className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Create Invoice
            </button>
          )}
        </div>

        {showNewInvoice && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (invTripIds.length === 0) {
                showToast('Select at least one unbilled trip', 'error');
                return;
              }
              const created = await apiPost('/api/invoices', {
                customer_id: eligibleCustId,
                trip_ids: invTripIds,
                gst_mode: invGstMode,
              });
              showToast('GST Invoice generated');
              setShowNewInvoice(false);
              setInvTripIds([]);
              setSelectedInvoiceId(created.id);
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#0B2A4A]">Create Invoice from Unbilled Trips</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={eligibleCustId} onChange={(e) => { setInvCustId(e.target.value); setInvTripIds([]); }} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                {data.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={invGstMode} onChange={(e) => setInvGstMode(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                <option value="RCM">GST: Reverse Charge (RCM 0%)</option>
                <option value="5%">GST: 5% Forward Charge</option>
                <option value="12%">GST: 12% Forward Charge</option>
                <option value="None">No GST</option>
              </select>
            </div>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {unbilledTrips.length === 0 ? (
                <div className="text-xs text-slate-500">No unbilled trips for selected customer.</div>
              ) : (
                unbilledTrips.map((tr) => (
                  <label key={tr.id} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 text-xs cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={invTripIds.includes(tr.id)}
                        onChange={(e) =>
                          setInvTripIds(e.target.checked ? [...invTripIds, tr.id] : invTripIds.filter((id) => id !== tr.id))
                        }
                      />
                      <strong>{tr.trip_no}</strong> ({tr.from_place} → {tr.to_place})
                    </span>
                    <span className="font-mono-num font-bold">{formatINR(calculateTotalFreight(tr))}</span>
                  </label>
                ))
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewInvoice(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Generate Invoice</button>
            </div>
          </form>
        )}

        {invTab === 'invoices' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {data.invoices.map((inv) => {
                const cust = data.customers.find((c) => c.id === inv.customer_id);
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setSelectedInvoiceId(inv.id)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#0B2A4A]">{inv.invoice_no}</div>
                      <div className="text-xs text-slate-500">{cust?.name} · {formatDateDDMMYYYY(inv.invoice_date)} · GST: {inv.gst_mode}</div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="text-sm font-bold text-[#0B2A4A]">{formatINR(inv.total_paise)}</div>
                      <div className="text-[11px] font-semibold uppercase text-slate-500">{inv.status}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeInvoice && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-[#0B2A4A]">{data.activeBusiness.name}</h3>
                    <p className="text-xs text-slate-500">Tax Invoice #{activeInvoice.invoice_no} · {formatDateDDMMYYYY(activeInvoice.invoice_date)}</p>
                  </div>
                  <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold flex items-center gap-1">
                    <Printer className="w-3.5 h-3.5" /> Print PDF
                  </button>
                </div>
                <div className="space-y-1.5 text-xs font-mono-num">
                  <div className="flex justify-between"><span>Subtotal</span><strong>{formatINR(activeInvoice.subtotal_paise)}</strong></div>
                  <div className="flex justify-between"><span>GST ({activeInvoice.gst_mode})</span><strong>{formatINR(activeInvoice.gst_amount_paise)}</strong></div>
                  <div className="flex justify-between text-sm font-bold text-[#0B2A4A] pt-2 border-t border-slate-200">
                    <span>Grand Total</span><span>{formatINR(activeInvoice.total_paise)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {invTab === 'bilties' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {data.bilties.map((b) => {
                const tr = data.trips.find((t) => t.id === b.trip_id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBiltyId(b.id)}
                    className={`w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 ${activeBilty?.id === b.id ? 'bg-amber-50/50' : ''}`}
                  >
                    <div>
                      <div className="text-sm font-bold text-[#0B2A4A]">LR #{b.lr_no}</div>
                      <div className="text-xs text-slate-500">{tr ? `${tr.trip_no} · ${tr.from_place} → ${tr.to_place}` : b.trip_id}</div>
                    </div>
                    <span className="text-xs font-semibold text-[#16A34A]">{b.freight_terms}</span>
                  </button>
                );
              })}
            </div>

            {activeBilty && (() => {
              const tr = data.trips.find((t) => t.id === activeBilty.trip_id);
              const cust = data.customers.find((c) => c.id === tr?.customer_id);
              const trk = data.trucks.find((t) => t.id === tr?.truck_id);
              return (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-base font-bold text-[#0B2A4A]">{data.activeBusiness.name} — Lorry Receipt (Bilty)</h3>
                      <p className="text-xs text-slate-500">LR No: <strong>{activeBilty.lr_no}</strong> · Date: {formatDateDDMMYYYY(activeBilty.issued_at)}</p>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-center">
                      <QrCode className="w-6 h-6 text-[#0B2A4A] mx-auto" />
                      <div className="text-[9px] font-mono-num text-slate-500">{activeBilty.tracking_token}</div>
                    </div>
                  </div>
                  {tr && (
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div><span className="text-slate-500">Consignor:</span> <strong>{tr.consignor_name || cust?.name}</strong></div>
                      <div><span className="text-slate-500">Consignee:</span> <strong>{tr.consignee_name || 'Buyer'}</strong></div>
                      <div><span className="text-slate-500">Route:</span> <strong>{tr.from_place} → {tr.to_place}</strong></div>
                      <div><span className="text-slate-500">Truck:</span> <strong>{trk?.reg_no}</strong></div>
                      <div><span className="text-slate-500">Material:</span> <strong>{tr.material} ({tr.weight_mt} MT)</strong></div>
                      <div><span className="text-slate-500">Terms:</span> <strong>{activeBilty.freight_terms} (GST: {activeBilty.gst_payer})</strong></div>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                    <span className="text-[11px] text-slate-500">Tracking Link: /track/{activeBilty.tracking_token}</span>
                    <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded-lg bg-[#0B2A4A] text-white text-xs font-semibold flex items-center gap-1">
                      <Printer className="w-3.5 h-3.5" /> Print Bilty
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    );
  }

  // ==================== S-145 APPROVALS QUEUE ====================
  if (sub === 'approvals') {
    return (
      <div className="space-y-5">
        {backHeader(`Approvals Queue (${pendingCount})`)}

        {pendingCount === 0 ? (
          <EmptyState title="All entries approved" description="Driver-submitted diesel and expense entries needing review will appear here." />
        ) : (
          <div className="space-y-3">
            {pendingFuel.map((f) => {
              const trk = data.trucks.find((x) => x.id === f.truck_id);
              const drv = data.drivers.find((x) => x.id === f.driver_id);
              return (
                <div key={f.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-[#0B2A4A]">Diesel Slip · {trk?.reg_no} ({f.litres} L)</div>
                    <div className="text-xs text-slate-500">Driver: {drv?.name || f.created_by} · Odo {f.odometer} km · {formatDateDDMMYYYY(f.fuel_date)}</div>
                    <div className="text-xs text-[#2563EB] mt-1">Slip attached: {f.slip_url || 'Yes'}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      placeholder={String(f.amount_paise / 100)}
                      value={editApproveAmount[f.id] ?? ''}
                      onChange={(e) => setEditApproveAmount({ ...editApproveAmount, [f.id]: e.target.value })}
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono-num"
                      title="Edit amount before approving (optional)"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const edited = editApproveAmount[f.id] ? rupeesToPaise(Number(editApproveAmount[f.id])) : undefined;
                        await apiPost(`/api/approvals/fuel/${f.id}`, { decision: 'approve', editedAmountPaise: edited });
                        showToast('Diesel entry approved & posted');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectId({ kind: 'fuel', id: f.id })}
                      className="px-3 py-2 rounded-xl border border-red-200 text-[#DC2626] text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}

            {pendingExp.map((e) => {
              const trk = data.trucks.find((x) => x.id === e.truck_id);
              const drv = data.drivers.find((x) => x.id === e.driver_id);
              return (
                <div key={e.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-[#0B2A4A]">{e.category_name} · {trk?.reg_no || 'Trip Expense'}</div>
                    <div className="text-xs text-slate-500">Driver: {drv?.name || e.created_by} · {formatDateDDMMYYYY(e.exp_date)} · {e.notes}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-sm font-bold text-[#0B2A4A] mr-2">{formatINR(e.amount_paise)}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiPost(`/api/approvals/expense/${e.id}`, { decision: 'approve' });
                        showToast('Expense approved & posted');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectId({ kind: 'expense', id: e.id })}
                      className="px-3 py-2 rounded-xl border border-red-200 text-[#DC2626] text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {rejectId && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-3">
              <h3 className="text-base font-bold text-[#0B2A4A]">Reject Reason</h3>
              <input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRejectId(null)} className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiPost(`/api/approvals/${rejectId.kind}/${rejectId.id}`, { decision: 'reject', reason: rejectReason });
                    showToast('Entry rejected', 'info');
                    setRejectId(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold"
                >
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== S-125 TO S-130 REPORTS & TALLY EXPORT ====================
  if (sub === 'reports') {
    const reportsList = [
      'Trip Register',
      'Truck-wise Profit',
      'Driver Performance',
      'Customer Outstanding',
      'Diesel Register',
      'Tally Voucher Export',
    ];
    return (
      <div className="space-y-5">
        {backHeader('Reports, Analytics & Tally Export')}

        <div className="flex flex-wrap gap-2">
          {reportsList.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setSelectedReport(r)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                selectedReport === r ? 'bg-[#0B2A4A] text-white border-[#0B2A4A]' : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold text-[#0B2A4A]">{selectedReport}</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (selectedReport === 'Tally Voucher Export') {
                    downloadCsv(
                      'tally-vouchers.csv',
                      ['Date', 'Voucher Type', 'Ledger Account', 'Party / Category', 'Debit (INR)', 'Credit (INR)', 'Narration'],
                      data.accountEntries.map((ae) => [
                        formatDateDDMMYYYY(ae.entry_date),
                        ae.direction === 'in' ? 'Receipt' : 'Payment',
                        data.accounts.find((a) => a.id === ae.account_id)?.name || 'Cash',
                        ae.party_name || ae.category,
                        ae.direction === 'in' ? (ae.amount_paise / 100).toFixed(2) : '',
                        ae.direction === 'out' ? (ae.amount_paise / 100).toFixed(2) : '',
                        ae.notes || ae.category,
                      ])
                    );
                  } else {
                    downloadCsv(
                      `${selectedReport.toLowerCase().replace(/\s+/g, '-')}.csv`,
                      ['Trip No', 'Date', 'Route', 'Customer', 'Truck', 'Freight (INR)', 'Expenses (INR)', 'Cash Profit (INR)'],
                      data.trips.map((tr) => {
                        const fin = data.tripFinancials[tr.id];
                        return [
                          tr.trip_no,
                          formatDateDDMMYYYY(tr.start_date),
                          `${tr.from_place} -> ${tr.to_place}`,
                          data.customers.find((c) => c.id === tr.customer_id)?.name || '',
                          data.trucks.find((t) => t.id === tr.truck_id)?.reg_no || '',
                          ((fin?.totalFreightPaise || 0) / 100).toFixed(2),
                          ((fin?.totalExpensesPaise || 0) / 100).toFixed(2),
                          ((fin?.cashProfitPaise || 0) / 100).toFixed(2),
                        ];
                      })
                    );
                  }
                  showToast('CSV exported');
                }}
                className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Export CSV / Excel
              </button>
              <button type="button" onClick={() => window.print()} className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold flex items-center gap-1.5">
                <Printer className="w-4 h-4" /> Print PDF
              </button>
            </div>
          </div>

          <IncomeExpenseBarChart
            series={[
              { label: 'Jul', incomePaise: 32000000, expensePaise: 21500000 },
              { label: 'Aug', incomePaise: 36500000, expensePaise: 24200000 },
              { label: 'Sep', incomePaise: 34100000, expensePaise: 22900000 },
              { label: 'Oct', incomePaise: 41000000, expensePaise: 26800000 },
              { label: 'Nov', incomePaise: 39200000, expensePaise: 25400000 },
              { label: 'Dec', incomePaise: 45800000, expensePaise: 28900000 },
            ]}
          />
        </div>
      </div>
    );
  }

  // ==================== S-160 TO S-162 GPS LIVE MAP ====================
  if (sub === 'gps') {
    const selectedPos = data.gpsPositions.find((g) => g.truck_id === selectedGpsTruckId) || data.gpsPositions[0];
    const selectedTrk = data.trucks.find((t) => t.id === selectedPos?.truck_id);
    const selectedTrip = data.trips.find((tr) => tr.truck_id === selectedTrk?.id && tr.status === 'running');

    return (
      <div className="space-y-5">
        {backHeader('GPS Live Fleet Map & Playback')}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-[#0B2A4A] rounded-2xl p-5 text-white relative overflow-hidden min-h-[340px]">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-semibold text-amber-300">Western &amp; Northern Freight Corridor (Live Telemetry)</div>
              <span className="text-[11px] text-slate-300">Auto-refresh 30s</span>
            </div>

            <svg viewBox="0 0 600 320" className="w-full h-64 bg-[#082039] rounded-xl border border-white/10">
              {/* Highway corridor line */}
              <path d="M 65 230 Q 190 190 290 140 T 485 65" fill="none" stroke="#334155" strokeWidth="4" strokeDasharray="6 4" />
              <path d="M 140 260 L 210 210 L 185 170" fill="none" stroke="#334155" strokeWidth="3" />
              {/* City labels */}
              {[
                { name: 'Morbi', x: 65, y: 245 },
                { name: 'Ahmedabad', x: 155, y: 205 },
                { name: 'Jaipur', x: 350, y: 120 },
                { name: 'Delhi NCR', x: 485, y: 55 },
                { name: 'Mumbai', x: 145, y: 280 },
              ].map((c) => (
                <g key={c.name}>
                  <circle cx={c.x} cy={c.y - 12} r="3" fill="#94A3B8" />
                  <text x={c.x + 6} y={c.y - 8} fill="#CBD5E1" fontSize="10">{c.name}</text>
                </g>
              ))}

              {/* Truck pins */}
              {data.gpsPositions.map((pos, idx) => {
                const x = Math.min(540, Math.max(45, (pos.lng - 69.5) * 45 + 60));
                const y = Math.min(285, Math.max(35, (29.5 - pos.lat) * 24 + 45));
                const color =
                  pos.status === 'moving' ? '#16A34A' : pos.status === 'idle' ? '#F59E0B' : pos.status === 'stopped' ? '#DC2626' : '#94A3B8';
                const trk = data.trucks.find((t) => t.id === pos.truck_id);
                return (
                  <g key={pos.id} className="cursor-pointer" onClick={() => setSelectedGpsTruckId(pos.truck_id)}>
                    <circle cx={x} cy={y} r="11" fill={color} opacity="0.25" />
                    <circle cx={x} cy={y} r="6" fill={color} stroke="#fff" strokeWidth="2" />
                    <text x={x + 10} y={y + 4} fill="#F8FAFC" fontSize="10" fontWeight="bold">
                      {trk?.reg_no || `T${idx + 1}`}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="flex flex-wrap gap-4 mt-3 text-[11px] text-slate-300">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" /> Moving</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Idle</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Stopped &gt;2h</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Offline</span>
            </div>
          </div>

          {/* S-161 Truck Live Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            {selectedPos && selectedTrk ? (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-base font-bold text-[#0B2A4A]">{selectedTrk.reg_no}</div>
                    <div className="text-xs text-slate-500">{selectedPos.address}</div>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-[#16A34A]">{selectedPos.speed} km/h</span>
                </div>
                {selectedTrip && (
                  <div className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                    <div className="font-bold text-[#0B2A4A]">{selectedTrip.trip_no}: {selectedTrip.from_place} → {selectedTrip.to_place}</div>
                    <div className="text-slate-500">ETA: {formatDateDDMMYYYY(selectedTrip.expected_delivery)}</div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => showToast('24-hour public live link copied', 'info')} className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
                    Share Live Link
                  </button>
                  <button type="button" onClick={() => setPlaybackActive(!playbackActive)} className="px-3 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">
                    {playbackActive ? 'Hide Playback' : 'Route Playback'}
                  </button>
                </div>
                {playbackActive && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                    <div className="font-bold text-[#0B2A4A]">Geofence &amp; Stop Log (Today)</div>
                    <div>• 06:15 Departed Morbi Loading Geofence</div>
                    <div>• 11:40 Tea Halt — Shamlaji (25 min)</div>
                    <div>• 16:20 Crossed Udaipur Bypass (58 km/h)</div>
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-slate-500">Select a truck pin on the map.</div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== S-146 TO S-148 STAFF & ROLES ====================
  if (sub === 'staff') {
    return (
      <div className="space-y-5">
        {backHeader('Staff & Role Permissions Matrix')}

        <div className="flex justify-end">
          <button type="button" onClick={() => setShowAddStaff(!showAddStaff)} className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Add Staff Member
          </button>
        </div>

        {showAddStaff && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost('/api/staff', staffForm);
              showToast('Staff invite sent');
              setShowAddStaff(false);
              setStaffForm({ name: '', mobile: '', role: 'manager' });
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3"
          >
            <input required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} placeholder="Full Name *" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <input required value={staffForm.mobile} onChange={(e) => setStaffForm({ ...staffForm, mobile: e.target.value })} placeholder="Mobile *" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as UserRole })} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              <option value="manager">Manager</option>
              <option value="accountant">Accountant</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Send Invite</button>
          </form>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {data.staff.map((st) => (
            <div key={st.id} className="px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-[#0B2A4A]">{st.name}</div>
                <div className="text-xs text-slate-500">{st.mobile} · Role: <strong className="capitalize">{st.role}</strong></div>
              </div>
              <StatusText tone="success" label={st.status} />
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-bold text-[#0B2A4A]">Part 10 Role Permissions Matrix</div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="text-left px-4 py-2 font-semibold">Module</th>
                <th className="text-center px-4 py-2 font-semibold">Owner</th>
                <th className="text-center px-4 py-2 font-semibold">Manager</th>
                <th className="text-center px-4 py-2 font-semibold">Accountant</th>
                <th className="text-center px-4 py-2 font-semibold">Driver</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Object.keys(ROLE_PERMISSION_MATRIX.owner).map((mod) => {
                const fmt = (r: UserRole) => {
                  const p = (ROLE_PERMISSION_MATRIX[r] as any)[mod];
                  return [p.view && 'V', p.add && 'A', p.edit && 'E', p.delete && 'D'].filter(Boolean).join(' ') || '—';
                };
                return (
                  <tr key={mod}>
                    <td className="px-4 py-2 font-semibold capitalize text-slate-800">{mod.replace('_', ' ')}</td>
                    <td className="px-4 py-2 text-center font-mono-num">{fmt('owner')}</td>
                    <td className="px-4 py-2 text-center font-mono-num">{fmt('manager')}</td>
                    <td className="px-4 py-2 text-center font-mono-num">{fmt('accountant')}</td>
                    <td className="px-4 py-2 text-center font-mono-num">{fmt('driver')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ==================== S-149 AUDIT LOG ====================
  if (sub === 'audit') {
    return (
      <div className="space-y-5">
        {backHeader('Activity & Audit Log')}
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {data.auditLogs.map((log) => (
            <div key={log.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-[#0B2A4A]">{log.summary}</div>
                <div className="text-slate-500">{log.user_name} ({log.user_role}) · {log.entity} · {log.action}</div>
              </div>
              <span className="font-mono-num text-slate-400 shrink-0">{formatDateDDMMYYYY(log.ts)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ==================== S-143 NOTIFICATIONS ====================
  if (sub === 'notifications') {
    return (
      <div className="space-y-5">
        {backHeader('Notifications & Reminders')}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5">
            {(['all', 'alert', 'reminder', 'activity'] as const).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setNotifTab(tb)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border ${
                  notifTab === tb ? 'bg-[#0B2A4A] text-white border-[#0B2A4A]' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {tb}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={async () => {
              await apiPost('/api/notifications/read-all', {});
              showToast('All notifications marked read');
            }}
            className="text-xs font-semibold text-[#0B2A4A] hover:underline"
          >
            Mark all read
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {data.notifications
            .filter((n) => notifTab === 'all' || n.category === notifTab)
            .map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (n.ref_type === 'approvals') navigate('more', 'approvals');
                  else if (n.ref_type === 'truck') navigate('fleet', 'truck_detail', n.ref_id);
                  else if (n.ref_type === 'customer') navigate('khata', 'customer_detail', n.ref_id);
                  else if (n.ref_type === 'trip') navigate('trips', 'detail', n.ref_id);
                }}
                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 ${!n.is_read ? 'bg-amber-50/40' : ''}`}
              >
                <div>
                  <div className="text-sm font-bold text-[#0B2A4A]">{n.title}</div>
                  <div className="text-xs text-slate-600">{n.body}</div>
                </div>
                {!n.is_read && <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] shrink-0" />}
              </button>
            ))}
        </div>
      </div>
    );
  }

  // ==================== S-163 TO S-170 SETTINGS & BACKUP ====================
  return (
    <div className="space-y-5 max-w-3xl">
      {backHeader('Settings, Language & Cloud Backup')}

      {can('settings', 'edit') && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiPatch(`/api/businesses/${data.activeBusiness.id}`, bizEdit);
            showToast('Business profile updated');
          }}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-[#0B2A4A]">Business Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={bizEdit.name} onChange={(e) => setBizEdit({ ...bizEdit, name: e.target.value })} placeholder="Business Name" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <input value={bizEdit.gstin} onChange={(e) => setBizEdit({ ...bizEdit, gstin: e.target.value.toUpperCase() })} placeholder="GSTIN" className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
            <input value={bizEdit.address} onChange={(e) => setBizEdit({ ...bizEdit, address: e.target.value })} placeholder="Office Address" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <input value={bizEdit.bilty_prefix} onChange={(e) => setBizEdit({ ...bizEdit, bilty_prefix: e.target.value.toUpperCase() })} placeholder="Bilty Prefix" className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
          </div>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Save Business Profile</button>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h3 className="text-sm font-bold text-[#0B2A4A]">Language &amp; Display</h3>
        <div className="flex flex-wrap gap-2">
          {([
            { code: 'en', label: 'English' },
            { code: 'hi', label: 'हिन्दी' },
            { code: 'gu', label: 'ગુજરાતી' },
          ] as const).map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLanguage(l.code)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border ${language === l.code ? 'bg-[#F59E0B] text-[#0B2A4A] border-amber-400' : 'bg-white text-slate-700 border-slate-200'}`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input type="checkbox" checked={largeText} onChange={(e) => setLargeText(e.target.checked)} />
          Large Text Accessibility Mode
        </label>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#0B2A4A]">Cloud Backup &amp; Session</h3>
          <p className="text-xs text-slate-500">Download full JSON snapshot of all businesses, trips, ledgers &amp; accounts.</p>
        </div>
        <div className="flex gap-2">
          <a
            href="/api/backup/export"
            className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2A4A] flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Backup Now (JSON)
          </a>
          <button
            type="button"
            onClick={() => {
              setAuthenticated(false);
              showToast('Logged out');
            }}
            className="px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </div>
    </div>
  );
};
