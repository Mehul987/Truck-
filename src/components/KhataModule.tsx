import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  Receipt,
  Search,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  calculateAllocatedFixedCost,
  calculateCustomerAgeing,
  calculateSalaryPayable,
  calculateTotalFreight,
  calculateTripBalanceDue,
  formatDateDDMMYYYY,
  formatINR,
  rupeesToPaise,
} from '../../shared/formulas';
import type { Customer, Driver, Payment, PaymentMode, Supplier } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { EmptyState, SkeletonCards, StatusText } from './ChartsAndUI';

const INDIAN_STATES = [
  'Gujarat', 'Maharashtra', 'Rajasthan', 'Delhi', 'Haryana', 'Uttar Pradesh',
  'Madhya Pradesh', 'Karnataka', 'Tamil Nadu', 'Telangana', 'Punjab', 'West Bengal',
];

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

export const KhataModule: React.FC = () => {
  const { data, loading, nav, navigate, apiPost, apiPatch, showToast, can, language, t } = useApp();

  const [search, setSearch] = useState('');
  const [custFilter, setCustFilter] = useState<'all' | 'outstanding' | 'overdue'>('all');
  const [payTab, setPayTab] = useState<'received' | 'paid' | 'pending' | 'cheques'>('received');
  const [supCategoryFilter, setSupCategoryFilter] = useState<string>('all');
  const [pnlView, setPnlView] = useState<'business' | 'truck' | 'route'>('business');
  const [dayBookDate, setDayBookDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [statementPreviewCustId, setStatementPreviewCustId] = useState<string | null>(null);
  const [reminderCustId, setReminderCustId] = useState<string | null>(null);
  const [reminderText, setReminderText] = useState<string>('');
  const [salarySlipRecord, setSalarySlipRecord] = useState<any | null>(null);

  // Add Customer state (S-80)
  const [custForm, setCustForm] = useState({
    name: '',
    company: '',
    type: 'Factory' as Customer['type'],
    mobile: '',
    email: '',
    city: '',
    state: 'Gujarat',
    gstin: '',
    pan: '',
    credit_days: 30,
    credit_limit: '',
    opening_balance: '',
    opening_type: 'receivable' as 'receivable' | 'advance',
    default_rate_notes: '',
  });
  const [custErr, setCustErr] = useState('');

  // Add Supplier state (S-98)
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [supForm, setSupForm] = useState({
    name: '',
    category: 'Fuel pump' as Supplier['category'],
    mobile: '',
    city: '',
    gstin: '',
    credit_days: 15,
    opening_balance: '',
    bank_upi: '',
  });

  // Receive / Make Payment state (S-104 / S-105)
  const [rcvForm, setRcvForm] = useState({
    customer_id: (nav.preFill?.customerId as string) || '',
    amount: '',
    pay_date: new Date().toISOString().slice(0, 10),
    mode: 'UPI' as PaymentMode,
    reference: '',
    account_id: '',
    tds: '',
    deduction: '',
    deduction_reason: '',
    notes: '',
  });
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});

  const [paySupForm, setPaySupForm] = useState({
    supplier_id: (nav.preFill?.supplierId as string) || '',
    amount: '',
    pay_date: new Date().toISOString().slice(0, 10),
    mode: 'Bank transfer' as PaymentMode,
    reference: '',
    account_id: '',
    notes: '',
  });

  // Driver Advance state (S-112)
  const [advForm, setAdvForm] = useState({
    driver_id: (nav.preFill?.driverId as string) || '',
    amount: '',
    entry_date: new Date().toISOString().slice(0, 10),
    purpose: 'Trip cash',
    trip_id: '',
    mode: 'Cash' as PaymentMode,
    account_id: '',
    recovery_plan: 'From trip',
    notes: '',
  });

  // Salary Calc state (S-110)
  const [salMonth, setSalMonth] = useState(new Date().toISOString().slice(0, 7));
  const [salDriverId, setSalDriverId] = useState<string>('');
  const [salUnits, setSalUnits] = useState<string>('26');
  const [salBatta, setSalBatta] = useState<string>('3600');
  const [salBonus, setSalBonus] = useState<string>('0');
  const [salDeduction, setSalDeduction] = useState<string>('0');
  const [salAdvRecovery, setSalAdvRecovery] = useState<string>('0');
  const [salMode, setSalMode] = useState<PaymentMode>('Bank transfer');
  const [salNotes, setSalNotes] = useState('');

  // Accounting modal states (S-119 / S-120 / S-121)
  const [cashEntryModal, setCashEntryModal] = useState<'in' | 'out' | null>(null);
  const [cashEntryForm, setCashEntryForm] = useState({
    amount: '',
    entry_date: new Date().toISOString().slice(0, 10),
    category: 'Owner Capital',
    account_id: '',
    party_name: '',
    notes: '',
  });
  const [transferModal, setTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({
    from_account_id: '',
    to_account_id: '',
    amount: '',
    entry_date: new Date().toISOString().slice(0, 10),
  });
  const [newAccountModal, setNewAccountModal] = useState(false);
  const [newAccForm, setNewAccForm] = useState({ name: '', bank_name: '', type: 'bank' as 'cash' | 'bank', opening: '' });

  // Sub-view grouping
  const sub = nav.subView || 'main';
  const activeSection = useMemo(() => {
    if (['suppliers', 'make_payment'].includes(sub)) return 'suppliers';
    if (['payments', 'receive_payment', 'cheques'].includes(sub)) return 'payments';
    if (['payroll', 'driver_advance'].includes(sub)) return 'payroll';
    if (['cashbook', 'daybook', 'pnl', 'balance_sheet', 'accounts'].includes(sub)) return 'accounts';
    return 'customers';
  }, [sub]);

  if (loading || !data) return <SkeletonCards count={4} />;

  const customers = data.customers;
  const suppliers = data.suppliers;
  const trips = data.trips;
  const payments = data.payments;
  const allocations = data.paymentAllocations;
  const drivers = data.drivers;
  const accounts = data.accounts;
  const defaultAccountId = accounts[0]?.id || '';

  const totalReceivablePaise = customers.reduce(
    (s, c) => s + Math.max(0, data.customerSummaries[c.id]?.outstandingPaise || 0),
    0
  );
  const totalOverduePaise = customers.reduce((s, c) => {
    const ag = data.customerSummaries[c.id]?.ageing;
    return s + (ag ? ag.b31_60 + ag.b61_90 + ag.b90_plus : 0);
  }, 0);
  const totalPayablePaise = suppliers.reduce(
    (s, sup) => s + Math.max(0, data.supplierPayables[sup.id] || 0),
    0
  );

  // Open reminder helper (S-86)
  const openReminder = (cust: Customer) => {
    const summary = data.customerSummaries[cust.id];
    const out = summary?.outstandingPaise || 0;
    const msg =
      language === 'hi'
        ? `नमस्ते ${cust.name}, ${data.activeBusiness.name} की ओर से बकाया राशि ${formatINR(out)} का विनम्र अनुस्मारक। कृपया भुगतान करें। धन्यवाद।`
        : language === 'gu'
          ? `નમસ્તે ${cust.name}, ${data.activeBusiness.name} તરફથી બાકી રકમ ${formatINR(out)} ની વિનંતી. કૃપા કરીને ચુકવણી કરો. આભાર.`
          : `Namaste ${cust.name}, gentle reminder from ${data.activeBusiness.name} for pending freight balance ${formatINR(out)}. Please arrange payment at the earliest. Thank you.`;
    setReminderText(msg);
    setReminderCustId(cust.id);
  };

  // Sub-navigation Bar
  const renderSectionTabs = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl">
        {can('customers', 'view') && (
          <button
            type="button"
            onClick={() => navigate('khata', 'customers')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeSection === 'customers' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Customers &amp; Ageing
          </button>
        )}
        {can('suppliers', 'view') && (
          <button
            type="button"
            onClick={() => navigate('khata', 'suppliers')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeSection === 'suppliers' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Suppliers
          </button>
        )}
        {can('payments', 'view') && (
          <button
            type="button"
            onClick={() => navigate('khata', 'payments')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeSection === 'payments' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Payments &amp; Cheques
          </button>
        )}
        {can('salary_advance', 'view') && (
          <button
            type="button"
            onClick={() => navigate('khata', 'payroll')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeSection === 'payroll' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Salary &amp; Advances
          </button>
        )}
        {can('accounting', 'view') && (
          <button
            type="button"
            onClick={() => navigate('khata', 'cashbook')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeSection === 'accounts' ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Cashbook &amp; P&amp;L
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        {can('payments', 'add') && (
          <button
            type="button"
            onClick={() => navigate('khata', 'receive_payment')}
            className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold hover:bg-amber-400 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Receive Payment
          </button>
        )}
      </div>
    </div>
  );

  // ==================== S-80 ADD CUSTOMER ====================
  if (sub === 'add_customer') {
    const handleSaveCustomer = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!custForm.name.trim() || !/^[6-9]\d{9}$/.test(custForm.mobile.trim())) {
        setCustErr('Enter customer name and valid 10-digit mobile number.');
        return;
      }
      if (custForm.gstin && custForm.gstin.trim().length !== 15) {
        setCustErr('GSTIN must be 15 characters when provided.');
        return;
      }
      setCustErr('');
      const openPaise = rupeesToPaise(Number(custForm.opening_balance || 0));
      try {
        const created = await apiPost<Customer>('/api/customers', {
          name: custForm.name.trim(),
          company: custForm.company.trim() || undefined,
          type: custForm.type,
          mobile: custForm.mobile.trim(),
          email: custForm.email.trim() || undefined,
          city: custForm.city.trim() || 'Morbi',
          state: custForm.state,
          gstin: custForm.gstin.trim() || undefined,
          pan: custForm.pan.trim() || undefined,
          credit_days: Number(custForm.credit_days || 30),
          credit_limit_paise: rupeesToPaise(Number(custForm.credit_limit || 0)),
          opening_balance_paise: custForm.opening_type === 'advance' ? -openPaise : openPaise,
          default_rate_notes: custForm.default_rate_notes || undefined,
        });
        showToast('Customer added');
        navigate('khata', 'customer_detail', created.id);
      } catch (err: any) {
        setCustErr(err.message || 'Failed to save customer');
      }
    };

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <button type="button" onClick={() => navigate('khata', 'customers')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Customers
        </button>
        <form onSubmit={handleSaveCustomer} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B2A4A]">Add Customer / Party</h2>
          {custErr && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-[#DC2626]">{custErr}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Party Name *</label>
              <input value={custForm.name} onChange={(e) => setCustForm({ ...custForm, name: e.target.value })} required placeholder="e.g. Simpolo Ceramics Pvt Ltd" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Party Type</label>
              <select value={custForm.type} onChange={(e) => setCustForm({ ...custForm, type: e.target.value as any })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {['Factory', 'Trader', 'Transporter', 'Agent', 'Individual'].map((tp) => (
                  <option key={tp} value={tp}>{tp}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile *</label>
              <input value={custForm.mobile} onChange={(e) => setCustForm({ ...custForm, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })} required placeholder="10-digit mobile" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
              <input value={custForm.city} onChange={(e) => setCustForm({ ...custForm, city: e.target.value })} required placeholder="Morbi" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
              <select value={custForm.state} onChange={(e) => setCustForm({ ...custForm, state: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN (15-char optional)</label>
              <input value={custForm.gstin} onChange={(e) => setCustForm({ ...custForm, gstin: e.target.value.toUpperCase() })} maxLength={15} placeholder="24AABCS1429B1Z5" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Credit Period (Days)</label>
              <input type="number" value={custForm.credit_days} onChange={(e) => setCustForm({ ...custForm, credit_days: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Credit Limit (₹)</label>
              <input type="number" value={custForm.credit_limit} onChange={(e) => setCustForm({ ...custForm, credit_limit: e.target.value })} placeholder="500000" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Balance (₹)</label>
              <input type="number" value={custForm.opening_balance} onChange={(e) => setCustForm({ ...custForm, opening_balance: e.target.value })} placeholder="0" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Type</label>
              <select value={custForm.opening_type} onChange={(e) => setCustForm({ ...custForm, opening_type: e.target.value as any })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="receivable">They owe you (Receivable)</option>
                <option value="advance">You owe / Advance</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Default Rate Notes</label>
            <input value={custForm.default_rate_notes} onChange={(e) => setCustForm({ ...custForm, default_rate_notes: e.target.value })} placeholder="e.g. Morbi–Delhi ₹2,350/MT" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => navigate('khata', 'customers')} className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">
              Save Customer
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ==================== S-82 / S-83 / S-84 CUSTOMER PROFILE & RUNNING LEDGER ====================
  if (sub === 'customer_detail') {
    const cust = customers.find((c) => c.id === nav.selectedId) || customers[0];
    if (!cust) {
      return <EmptyState title="No customer found" description="Add a customer to view ledger." actionLabel="Add Customer" onAction={() => navigate('khata', 'add_customer')} />;
    }
    const summary = data.customerSummaries[cust.id] || {
      totalBilledPaise: 0,
      totalAllocatedPaise: 0,
      totalDeductionsPaise: 0,
      unallocatedAdvancePaise: 0,
      outstandingPaise: 0,
      ageing: { b0_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0, total: 0 },
    };
    const custTrips = trips.filter((t) => t.customer_id === cust.id && !t.is_deleted && t.status !== 'cancelled');
    const custPayments = payments.filter((p) => p.party_type === 'customer' && p.party_id === cust.id && !p.is_deleted);

    // Build chronological running ledger (S-83)
    const ledgerRows: Array<{
      id: string;
      date: string;
      particulars: string;
      debitPaise: number;
      creditPaise: number;
      refType: 'trip' | 'payment' | 'opening';
      refId?: string;
    }> = [];

    if (cust.opening_balance_paise !== 0) {
      ledgerRows.push({
        id: 'open',
        date: cust.created_at.slice(0, 10),
        particulars: 'Opening Balance',
        debitPaise: cust.opening_balance_paise > 0 ? cust.opening_balance_paise : 0,
        creditPaise: cust.opening_balance_paise < 0 ? Math.abs(cust.opening_balance_paise) : 0,
        refType: 'opening',
      });
    }

    custTrips.forEach((tr) => {
      ledgerRows.push({
        id: tr.id,
        date: tr.start_date,
        particulars: `Trip ${tr.trip_no} freight (${tr.from_place} → ${tr.to_place})`,
        debitPaise: calculateTotalFreight(tr),
        creditPaise: 0,
        refType: 'trip',
        refId: tr.id,
      });
    });

    custPayments.forEach((p) => {
      const credit = p.cheque_status === 'Bounced' ? 0 : p.amount_paise + p.tds_amount_paise + p.deduction_amount_paise;
      ledgerRows.push({
        id: p.id,
        date: p.pay_date,
        particulars: `Payment (${p.mode}${p.reference ? ` · ${p.reference}` : ''})${p.tds_amount_paise ? ` incl. TDS ${formatINR(p.tds_amount_paise)}` : ''}${p.cheque_status === 'Bounced' ? ' [CHQ BOUNCED]' : ''}`,
        debitPaise: 0,
        creditPaise: credit,
        refType: 'payment',
        refId: p.id,
      });
    });

    ledgerRows.sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    const ledgerWithBalance = ledgerRows.map((r) => {
      running += r.debitPaise - r.creditPaise;
      return { ...r, balancePaise: running };
    });

    const overdue = summary.ageing.b31_60 + summary.ageing.b61_90 + summary.ageing.b90_plus;
    const rating = overdue > 5000000 ? 'Risky' : overdue > 0 ? 'Slow' : 'Good';

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => navigate('khata', 'customers')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
            <ArrowLeft className="w-4 h-4" /> All Customers
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => openReminder(cust)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B2A4A] flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-[#16A34A]" /> Send Reminder
            </button>
            <button type="button" onClick={() => setStatementPreviewCustId(cust.id)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B2A4A] flex items-center gap-1.5">
              <Printer className="w-4 h-4" /> Statement PDF
            </button>
            {can('payments', 'add') && (
              <button
                type="button"
                onClick={() => {
                  setRcvForm((f) => ({ ...f, customer_id: cust.id }));
                  navigate('khata', 'receive_payment', undefined, { customerId: cust.id });
                }}
                className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold"
              >
                Receive Payment
              </button>
            )}
          </div>
        </div>

        {/* Profile Summary Card (S-82) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-[#0B2A4A]">{cust.name}</h2>
              <StatusText
                tone={rating === 'Good' ? 'success' : rating === 'Slow' ? 'warning' : 'danger'}
                label={`Rating: ${rating}`}
              />
            </div>
            <p className="text-xs text-slate-500">
              {cust.type} · {cust.city}, {cust.state} · Mobile: {cust.mobile} {cust.gstin ? `· GSTIN: ${cust.gstin}` : ''}
            </p>
            {cust.default_rate_notes && <p className="text-xs text-slate-600 font-medium">Rate note: {cust.default_rate_notes}</p>}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Outstanding</div>
              <div className={`text-lg font-bold font-mono-num ${summary.outstandingPaise > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                {formatINR(summary.outstandingPaise)}
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Total Billed</div>
              <div className="text-lg font-bold font-mono-num text-[#0B2A4A]">{formatINR(summary.totalBilledPaise)}</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Trips Count</div>
              <div className="text-lg font-bold font-mono-num text-[#0B2A4A]">{custTrips.length}</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Credit Limit</div>
              <div className="text-lg font-bold font-mono-num text-slate-700">{cust.credit_limit_paise ? formatINR(cust.credit_limit_paise) : 'No limit'}</div>
            </div>
          </div>
        </div>

        {/* S-83 Running Ledger Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[#0B2A4A]">Running Ledger Statement</h3>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `${cust.name.replace(/\s+/g, '_')}_ledger.csv`,
                  ['Date', 'Particulars', 'Debit (INR)', 'Credit (INR)', 'Balance (INR)'],
                  ledgerWithBalance.map((r) => [
                    formatDateDDMMYYYY(r.date),
                    r.particulars,
                    (r.debitPaise / 100).toFixed(2),
                    (r.creditPaise / 100).toFixed(2),
                    (r.balancePaise / 100).toFixed(2),
                  ])
                )
              }
              className="text-xs font-semibold text-[#0B2A4A] flex items-center gap-1 hover:underline"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Date</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Particulars</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Debit (+)</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Credit (-)</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerWithBalance.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => row.refType === 'trip' && row.refId && navigate('trips', 'detail', row.refId)}
                    className={row.refType === 'trip' ? 'hover:bg-slate-50 cursor-pointer' : ''}
                  >
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap font-mono-num">{formatDateDDMMYYYY(row.date)}</td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-800">{row.particulars}</td>
                    <td className="px-4 py-2.5 text-right text-xs font-mono-num text-slate-900">
                      {row.debitPaise > 0 ? formatINR(row.debitPaise) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs font-mono-num text-[#16A34A]">
                      {row.creditPaise > 0 ? formatINR(row.creditPaise) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs font-bold font-mono-num text-[#0B2A4A]">
                      {formatINR(row.balancePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-right text-xs font-bold text-slate-700">Closing Balance</td>
                  <td className="px-4 py-3 text-right text-sm font-bold font-mono-num text-[#DC2626]">{formatINR(summary.outstandingPaise)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* S-84 Customer Trips */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0B2A4A]">Trip History ({custTrips.length})</h3>
          <div className="divide-y divide-slate-100">
            {custTrips.map((tr) => {
              const due = calculateTripBalanceDue(tr, allocations);
              const total = calculateTotalFreight(tr);
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => navigate('trips', 'detail', tr.id)}
                  className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 px-2 rounded-lg"
                >
                  <div>
                    <div className="text-xs font-bold text-[#0B2A4A]">{tr.trip_no} · {tr.from_place} → {tr.to_place}</div>
                    <div className="text-[11px] text-slate-500">{formatDateDDMMYYYY(tr.start_date)} · {tr.material} ({tr.weight_mt} MT)</div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-xs font-bold text-slate-900">Freight {formatINR(total)}</div>
                    <div className={`text-[11px] font-semibold ${due > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                      {due > 0 ? `Due ${formatINR(due)}` : 'Paid'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== S-104 RECEIVE PAYMENT (WITH AUTO-ALLOCATE OLDEST FIRST) ====================
  if (sub === 'receive_payment') {
    const selectedCustId = rcvForm.customer_id || customers[0]?.id || '';
    const unpaidTrips = trips
      .filter((t) => t.customer_id === selectedCustId && !t.is_deleted && t.status !== 'cancelled')
      .map((t) => ({ trip: t, duePaise: calculateTripBalanceDue(t, allocations) }))
      .filter((x) => x.duePaise > 0)
      .sort((a, b) => a.trip.start_date.localeCompare(b.trip.start_date));

    const amountPaise = rupeesToPaise(Number(rcvForm.amount || 0));
    const tdsPaise = rupeesToPaise(Number(rcvForm.tds || 0));
    const dedPaise = rupeesToPaise(Number(rcvForm.deduction || 0));
    const totalSettlingPaise = amountPaise + tdsPaise + dedPaise;

    const totalAllocatedPaise = unpaidTrips.reduce(
      (s, x) => s + rupeesToPaise(Number(allocMap[x.trip.id] || 0)),
      0
    );
    const unallocatedAdvancePaise = Math.max(0, totalSettlingPaise - totalAllocatedPaise);

    const autoAllocateOldest = () => {
      let rem = totalSettlingPaise;
      const next: Record<string, string> = {};
      for (const item of unpaidTrips) {
        if (rem <= 0) break;
        const take = Math.min(rem, item.duePaise);
        next[item.trip.id] = String(take / 100);
        rem -= take;
      }
      setAllocMap(next);
    };

    const handleReceiveSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedCustId || amountPaise <= 0) {
        showToast('Select customer and enter valid amount', 'error');
        return;
      }
      if (totalAllocatedPaise > totalSettlingPaise) {
        showToast('Allocated total cannot exceed Amount + TDS + Deduction', 'error');
        return;
      }
      if (rcvForm.mode === 'Cheque' && !rcvForm.reference.trim()) {
        showToast('Cheque number is required', 'error');
        return;
      }
      const allocList = unpaidTrips
        .map((x) => ({
          target_type: 'trip' as const,
          target_id: x.trip.id,
          amount_paise: rupeesToPaise(Number(allocMap[x.trip.id] || 0)),
        }))
        .filter((a) => a.amount_paise > 0);

      try {
        const pay = await apiPost<Payment>('/api/payments', {
          direction: 'in',
          party_type: 'customer',
          party_id: selectedCustId,
          amount_paise: amountPaise,
          pay_date: rcvForm.pay_date,
          mode: rcvForm.mode,
          reference: rcvForm.reference || undefined,
          account_id: rcvForm.account_id || defaultAccountId,
          tds_amount_paise: tdsPaise,
          deduction_amount_paise: dedPaise,
          deduction_reason: rcvForm.deduction_reason || undefined,
          notes: rcvForm.notes || undefined,
          allocations: allocList,
        });
        showToast(t('paymentReceived'));
        setSelectedReceiptId(pay.id);
        setAllocMap({});
        setRcvForm((f) => ({ ...f, amount: '', tds: '', deduction: '', reference: '', notes: '' }));
        navigate('khata', 'payments');
      } catch (err: any) {
        showToast(err.message || 'Payment failed', 'error');
      }
    };

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <button type="button" onClick={() => navigate('khata', 'payments')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Payments
        </button>

        <form onSubmit={handleReceiveSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0B2A4A]">Receive Payment (Paisa Aaya)</h2>
            <span className="text-xs font-semibold text-[#16A34A]">Updates Ledger &amp; Cashbook</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer *</label>
              <select
                value={selectedCustId}
                onChange={(e) => {
                  setRcvForm({ ...rcvForm, customer_id: e.target.value });
                  setAllocMap({});
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Due {formatINR(data.customerSummaries[c.id]?.outstandingPaise || 0)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount Received (₹) *</label>
              <input
                type="number"
                required
                min="1"
                value={rcvForm.amount}
                onChange={(e) => setRcvForm({ ...rcvForm, amount: e.target.value })}
                placeholder="e.g. 32400"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date *</label>
              <input type="date" value={rcvForm.pay_date} onChange={(e) => setRcvForm({ ...rcvForm, pay_date: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode *</label>
              <select value={rcvForm.mode} onChange={(e) => setRcvForm({ ...rcvForm, mode: e.target.value as PaymentMode })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {['UPI', 'Bank transfer', 'NEFT/RTGS', 'Cash', 'Cheque'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {rcvForm.mode === 'Cheque' ? 'Cheque Number *' : 'UTR / Reference No.'}
              </label>
              <input value={rcvForm.reference} onChange={(e) => setRcvForm({ ...rcvForm, reference: e.target.value })} placeholder={rcvForm.mode === 'Cheque' ? 'Cheque #442190' : 'UTR / IMPS ref'} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Deposit To Account</label>
              <select value={rcvForm.account_id || defaultAccountId} onChange={(e) => setRcvForm({ ...rcvForm, account_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({formatINR(data.accountBalances[a.id] || 0)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">TDS Deducted (₹)</label>
              <input type="number" min="0" value={rcvForm.tds} onChange={(e) => setRcvForm({ ...rcvForm, tds: e.target.value })} placeholder="0" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Other Deduction (₹)</label>
              <input type="number" min="0" value={rcvForm.deduction} onChange={(e) => setRcvForm({ ...rcvForm, deduction: e.target.value })} placeholder="0" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
          </div>

          {/* Allocation section */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B2A4A]">Allocate to Unpaid Trips</h3>
                <p className="text-xs text-slate-500">Unallocated amount stays as customer advance balance.</p>
              </div>
              <button
                type="button"
                onClick={autoAllocateOldest}
                className="px-3 py-1.5 rounded-lg bg-[#0B2A4A] text-white text-xs font-semibold hover:bg-slate-800"
              >
                Auto-Allocate (Oldest First)
              </button>
            </div>

            {unpaidTrips.length === 0 ? (
              <div className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3">No unpaid trips for this customer. Full amount will be stored as advance.</div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {unpaidTrips.map(({ trip, duePaise }) => (
                  <div key={trip.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white">
                    <div>
                      <div className="text-xs font-bold text-[#0B2A4A]">{trip.trip_no} · {trip.from_place} → {trip.to_place}</div>
                      <div className="text-[11px] text-slate-500">{formatDateDDMMYYYY(trip.start_date)} · Balance due: <span className="font-mono-num font-semibold text-[#DC2626]">{formatINR(duePaise)}</span></div>
                    </div>
                    <input
                      type="number"
                      min="0"
                      max={duePaise / 100}
                      value={allocMap[trip.id] || ''}
                      onChange={(e) => setAllocMap({ ...allocMap, [trip.id]: e.target.value })}
                      placeholder="0"
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 text-right text-xs font-mono-num font-semibold"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between text-xs bg-slate-50 rounded-xl px-4 py-2.5 font-mono-num">
              <span>Settling Total: <strong>{formatINR(totalSettlingPaise)}</strong></span>
              <span>Allocated: <strong>{formatINR(totalAllocatedPaise)}</strong></span>
              <span className="text-[#16A34A]">Advance Balance: <strong>{formatINR(unallocatedAdvancePaise)}</strong></span>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => navigate('khata', 'payments')} className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold hover:bg-amber-400">
              Save Receipt
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ==================== S-112 GIVE DRIVER ADVANCE ====================
  if (sub === 'driver_advance') {
    const drvId = advForm.driver_id || drivers[0]?.id || '';
    const drv = drivers.find((d) => d.id === drvId);
    const currentAdv = data.driverBalances[drvId] || 0;
    const amtPaise = rupeesToPaise(Number(advForm.amount || 0));
    const projectedBalance = currentAdv + amtPaise;
    const exceedsOneMonthSalary = drv && drv.pay_rate_paise > 0 && projectedBalance > drv.pay_rate_paise;

    const handleAdvanceSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!drvId || amtPaise <= 0) {
        showToast('Select driver and enter valid advance amount', 'error');
        return;
      }
      try {
        await apiPost('/api/driver-advances', {
          driver_id: drvId,
          amount_paise: amtPaise,
          entry_date: advForm.entry_date,
          purpose: advForm.purpose,
          trip_id: advForm.trip_id || undefined,
          mode: advForm.mode,
          account_id: advForm.account_id || defaultAccountId,
          notes: `${advForm.recovery_plan}${advForm.notes ? ` · ${advForm.notes}` : ''}`,
        });
        showToast('Driver advance saved');
        navigate('khata', 'payroll');
      } catch (err: any) {
        showToast(err.message || 'Failed to save advance', 'error');
      }
    };

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <button type="button" onClick={() => navigate('khata', 'payroll')} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B2A4A]">
          <ArrowLeft className="w-4 h-4" /> Salary &amp; Advances
        </button>

        <form onSubmit={handleAdvanceSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B2A4A]">Give Driver Advance / Kharch</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Driver *</label>
              <select value={drvId} onChange={(e) => setAdvForm({ ...advForm, driver_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} (Bal {formatINR(data.driverBalances[d.id] || 0)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
              <input type="number" required min="1" value={advForm.amount} onChange={(e) => setAdvForm({ ...advForm, amount: e.target.value })} placeholder="5000" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num font-bold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
              <input type="date" value={advForm.entry_date} onChange={(e) => setAdvForm({ ...advForm, entry_date: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose</label>
              <select value={advForm.purpose} onChange={(e) => setAdvForm({ ...advForm, purpose: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {['Trip cash', 'Personal', 'Emergency', 'Festival'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
              <select value={advForm.mode} onChange={(e) => setAdvForm({ ...advForm, mode: e.target.value as PaymentMode })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {['Cash', 'UPI', 'Bank transfer'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Recovery Plan</label>
              <select value={advForm.recovery_plan} onChange={(e) => setAdvForm({ ...advForm, recovery_plan: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="From trip">Recover from Trip settlement</option>
                <option value="From salary">Recover from Monthly Salary</option>
                <option value="2 Instalments">2 Monthly Instalments</option>
              </select>
            </div>
          </div>

          {exceedsOneMonthSalary && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-[#EA580C] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Warning: Projected advance balance ({formatINR(projectedBalance)}) exceeds 1 month salary ({formatINR(drv.pay_rate_paise)}).
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => navigate('khata', 'payroll')} className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">
              Save Advance
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ==================== MAIN SECTION RENDERERS ====================
  return (
    <div className="space-y-6">
      {renderSectionTabs()}

      {/* SECTION 1: CUSTOMERS & AGEING (S-79, S-87, S-108) */}
      {activeSection === 'customers' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-medium">Total Receivable (Lena)</div>
              <div className="text-2xl font-bold font-mono-num text-[#DC2626] mt-1">{formatINR(totalReceivablePaise)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-medium">Overdue (&gt;30 Days)</div>
              <div className="text-2xl font-bold font-mono-num text-[#EA580C] mt-1">{formatINR(totalOverduePaise)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 font-medium">Active Customers</div>
                <div className="text-2xl font-bold font-mono-num text-[#0B2A4A] mt-1">{customers.length}</div>
              </div>
              {can('customers', 'add') && (
                <button
                  type="button"
                  onClick={() => navigate('khata', 'add_customer')}
                  className="px-3.5 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" /> Add Customer
                </button>
              )}
            </div>
          </div>

          {/* Search & Filter */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, city, GSTIN, mobile..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-white border border-slate-200 text-sm"
              />
            </div>
            <div className="flex gap-1.5">
              {[
                { id: 'all', label: 'All Parties' },
                { id: 'outstanding', label: 'With Balance' },
                { id: 'overdue', label: 'Overdue' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCustFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    custFilter === f.id ? 'bg-[#0B2A4A] text-white border-[#0B2A4A]' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Customer Cards (S-79) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {customers
              .filter((c) => {
                const q = search.toLowerCase();
                if (q && !`${c.name} ${c.city} ${c.mobile} ${c.gstin || ''}`.toLowerCase().includes(q)) return false;
                const sum = data.customerSummaries[c.id];
                if (custFilter === 'outstanding' && (sum?.outstandingPaise || 0) <= 0) return false;
                if (custFilter === 'overdue' && ((sum?.ageing.b31_60 || 0) + (sum?.ageing.b61_90 || 0) + (sum?.ageing.b90_plus || 0)) <= 0) return false;
                return true;
              })
              .map((c) => {
                const sum = data.customerSummaries[c.id];
                const out = sum?.outstandingPaise || 0;
                const overdueAmt = (sum?.ageing.b31_60 || 0) + (sum?.ageing.b61_90 || 0) + (sum?.ageing.b90_plus || 0);
                return (
                  <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-4 hover:border-slate-300 transition-colors">
                    <button
                      type="button"
                      onClick={() => navigate('khata', 'customer_detail', c.id)}
                      className="text-left flex-1 min-w-0 space-y-1"
                    >
                      <div className="text-sm font-bold text-[#0B2A4A] truncate">{c.name}</div>
                      <div className="text-xs text-slate-500">{c.type} · {c.city} · {c.mobile}</div>
                      <div className="flex items-center gap-3 pt-1">
                        {overdueAmt > 0 && <StatusText tone="danger" label={`Overdue ${formatINR(overdueAmt)}`} />}
                        {overdueAmt === 0 && out > 0 && <StatusText tone="info" label={`Credit ${c.credit_days}d`} />}
                        {out <= 0 && <StatusText tone="success" label="Settled" />}
                      </div>
                    </button>
                    <div className="text-right space-y-2 shrink-0">
                      <div className={`text-base font-bold font-mono-num ${out > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                        {formatINR(out)}
                      </div>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openReminder(c)}
                          title="Send WhatsApp Reminder"
                          className="p-1.5 rounded-lg border border-slate-200 text-[#16A34A] hover:bg-emerald-50"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </button>
                        {can('payments', 'add') && out > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setRcvForm((f) => ({ ...f, customer_id: c.id, amount: String(Math.round(out / 100)) }));
                              navigate('khata', 'receive_payment', undefined, { customerId: c.id });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#F59E0B] text-[#0B2A4A] text-[11px] font-bold"
                          >
                            Receive
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* S-87 Outstanding Ageing Report */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B2A4A]">Outstanding Ageing Report (0–30 / 31–60 / 61–90 / 90+ Days)</h3>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'customer-ageing.csv',
                    ['Customer', '0-30 Days', '31-60 Days', '61-90 Days', '90+ Days', 'Total Due'],
                    customers.map((c) => {
                      const ag = data.customerSummaries[c.id]?.ageing || { b0_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0, total: 0 };
                      return [c.name, ag.b0_30 / 100, ag.b31_60 / 100, ag.b61_90 / 100, ag.b90_plus / 100, ag.total / 100];
                    })
                  )
                }
                className="text-xs font-semibold text-[#0B2A4A] flex items-center gap-1 hover:underline"
              >
                <Download className="w-3.5 h-3.5" /> Export
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Customer</th>
                    <th className="text-right px-4 py-2.5 font-semibold">0–30 Days</th>
                    <th className="text-right px-4 py-2.5 font-semibold">31–60 Days</th>
                    <th className="text-right px-4 py-2.5 font-semibold">61–90 Days</th>
                    <th className="text-right px-4 py-2.5 font-semibold">90+ Days</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-num">
                  {customers.map((c) => {
                    const ag = data.customerSummaries[c.id]?.ageing || { b0_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0, total: 0 };
                    return (
                      <tr key={c.id} onClick={() => navigate('khata', 'customer_detail', c.id)} className="hover:bg-slate-50 cursor-pointer">
                        <td className="px-4 py-2.5 font-sans font-semibold text-[#0B2A4A]">{c.name}</td>
                        <td className="px-4 py-2.5 text-right">{formatINR(ag.b0_30)}</td>
                        <td className="px-4 py-2.5 text-right text-[#EA580C]">{formatINR(ag.b31_60)}</td>
                        <td className="px-4 py-2.5 text-right text-[#DC2626]">{formatINR(ag.b61_90)}</td>
                        <td className="px-4 py-2.5 text-right text-[#DC2626] font-bold">{formatINR(ag.b90_plus)}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-[#0B2A4A]">{formatINR(ag.total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: SUPPLIERS (S-97 to S-102) */}
      {activeSection === 'suppliers' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0B2A4A]">Suppliers &amp; Fuel Pumps (Dena)</h2>
              <p className="text-xs text-slate-500">Total Payable: <strong className="font-mono-num text-[#DC2626]">{formatINR(totalPayablePaise)}</strong></p>
            </div>
            <div className="flex gap-2">
              {can('suppliers', 'add') && (
                <button type="button" onClick={() => setShowAddSupplier(!showAddSupplier)} className="px-3.5 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> Add Supplier
                </button>
              )}
              {can('payments', 'add') && (
                <button type="button" onClick={() => navigate('khata', 'make_payment')} className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">
                  Pay Supplier
                </button>
              )}
            </div>
          </div>

          {showAddSupplier && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiPost('/api/suppliers', {
                  ...supForm,
                  opening_balance_paise: rupeesToPaise(Number(supForm.opening_balance || 0)),
                });
                showToast('Supplier added');
                setShowAddSupplier(false);
                setSupForm({ name: '', category: 'Fuel pump', mobile: '', city: '', gstin: '', credit_days: 15, opening_balance: '', bank_upi: '' });
              }}
              className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} placeholder="Supplier Name *" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              <select value={supForm.category} onChange={(e) => setSupForm({ ...supForm, category: e.target.value as any })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
                {['Fuel pump', 'Garage', 'Tyre shop', 'Spare parts', 'Agent/Broker', 'Other'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input value={supForm.city} onChange={(e) => setSupForm({ ...supForm, city: e.target.value })} placeholder="City" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              <input value={supForm.mobile} onChange={(e) => setSupForm({ ...supForm, mobile: e.target.value })} placeholder="Mobile" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              <input type="number" value={supForm.opening_balance} onChange={(e) => setSupForm({ ...supForm, opening_balance: e.target.value })} placeholder="Opening Payable (₹)" className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">Save Supplier</button>
            </form>
          )}

          {/* Make Payment to Supplier Form (S-105) */}
          {sub === 'make_payment' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const supId = paySupForm.supplier_id || suppliers[0]?.id;
                const amt = rupeesToPaise(Number(paySupForm.amount || 0));
                if (!supId || amt <= 0) return;
                await apiPost('/api/payments', {
                  direction: 'out',
                  party_type: 'supplier',
                  party_id: supId,
                  amount_paise: amt,
                  pay_date: paySupForm.pay_date,
                  mode: paySupForm.mode,
                  reference: paySupForm.reference || undefined,
                  account_id: paySupForm.account_id || defaultAccountId,
                  notes: paySupForm.notes || 'Supplier settlement',
                });
                showToast('Supplier payment recorded');
                setPaySupForm({ ...paySupForm, amount: '', reference: '', notes: '' });
                navigate('khata', 'suppliers');
              }}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#0B2A4A]">Make Payment to Supplier / Pump / Agent</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={paySupForm.supplier_id || suppliers[0]?.id} onChange={(e) => setPaySupForm({ ...paySupForm, supplier_id: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} (Payable {formatINR(data.supplierPayables[s.id] || 0)})</option>
                  ))}
                </select>
                <input required type="number" min="1" value={paySupForm.amount} onChange={(e) => setPaySupForm({ ...paySupForm, amount: e.target.value })} placeholder="Amount (₹) *" className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
                <select value={paySupForm.mode} onChange={(e) => setPaySupForm({ ...paySupForm, mode: e.target.value as PaymentMode })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
                  {['Bank transfer', 'UPI', 'Cash', 'Cheque', 'NEFT/RTGS'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => navigate('khata', 'suppliers')} className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">Pay Now</button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap gap-1.5">
            {['all', 'Fuel pump', 'Garage', 'Tyre shop', 'Spare parts', 'Agent/Broker'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSupCategoryFilter(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                  supCategoryFilter === cat ? 'bg-[#0B2A4A] text-white border-[#0B2A4A]' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {cat === 'all' ? 'All Categories' : cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suppliers
              .filter((s) => supCategoryFilter === 'all' || s.category === supCategoryFilter)
              .map((sup) => {
                const payable = data.supplierPayables[sup.id] || 0;
                return (
                  <div key={sup.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#0B2A4A]">{sup.name}</div>
                      <div className="text-xs text-slate-500">{sup.category} · {sup.city} {sup.mobile ? `· ${sup.mobile}` : ''}</div>
                    </div>
                    <div className="text-right space-y-1.5">
                      <div className={`text-base font-bold font-mono-num ${payable > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                        {formatINR(payable)}
                      </div>
                      <div className="flex gap-1.5 justify-end">
                        <button
                          type="button"
                          onClick={() => setSelectedSupplierId(sup.id === selectedSupplierId ? null : sup.id)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700"
                        >
                          Ledger
                        </button>
                        {payable > 0 && can('payments', 'add') && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaySupForm((f) => ({ ...f, supplier_id: sup.id, amount: String(Math.round(payable / 100)) }));
                              navigate('khata', 'make_payment');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#F59E0B] text-[#0B2A4A] text-[11px] font-bold"
                          >
                            Settle
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Supplier Ledger Drawer (S-100 / S-101) */}
          {selectedSupplierId && (() => {
            const sup = suppliers.find((s) => s.id === selectedSupplierId);
            if (!sup) return null;
            const supFuel = data.fuelEntries.filter((f) => f.supplier_id === sup.id && !f.is_deleted && f.payment_mode === 'Credit at pump');
            const supMaint = data.maintenanceRecords.filter((m) => m.supplier_id === sup.id && !m.is_deleted && m.payment_status === 'Credit');
            const supPays = payments.filter((p) => p.party_type === 'supplier' && p.party_id === sup.id && !p.is_deleted);
            return (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0B2A4A]">{sup.name} — Credit Bills &amp; Payments</h3>
                  <button type="button" onClick={() => setSelectedSupplierId(null)} className="text-xs font-semibold text-slate-500">Close</button>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {supFuel.map((f) => (
                    <div key={f.id} className="py-2 flex justify-between">
                      <span>{formatDateDDMMYYYY(f.fuel_date)} · Credit Diesel ({f.litres}L)</span>
                      <span className="font-mono-num font-bold text-[#DC2626]">+{formatINR(f.amount_paise)}</span>
                    </div>
                  ))}
                  {supMaint.map((m) => (
                    <div key={m.id} className="py-2 flex justify-between">
                      <span>{formatDateDDMMYYYY(m.service_date)} · {m.type}</span>
                      <span className="font-mono-num font-bold text-[#DC2626]">+{formatINR(m.total_amount_paise)}</span>
                    </div>
                  ))}
                  {supPays.map((p) => (
                    <div key={p.id} className="py-2 flex justify-between">
                      <span>{formatDateDDMMYYYY(p.pay_date)} · Paid ({p.mode})</span>
                      <span className="font-mono-num font-bold text-[#16A34A]">-{formatINR(p.amount_paise)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* SECTION 3: PAYMENTS & CHEQUES (S-103 to S-108) */}
      {activeSection === 'payments' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Received (Paisa Aaya)</div>
              <div className="text-xl font-bold font-mono-num text-[#16A34A] mt-1">
                {formatINR(payments.filter((p) => p.direction === 'in' && p.cheque_status !== 'Bounced').reduce((s, p) => s + p.amount_paise, 0))}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Paid Out (Paisa Gaya)</div>
              <div className="text-xl font-bold font-mono-num text-[#0B2A4A] mt-1">
                {formatINR(payments.filter((p) => p.direction === 'out').reduce((s, p) => s + p.amount_paise, 0))}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Total Receivable</div>
              <div className="text-xl font-bold font-mono-num text-[#DC2626] mt-1">{formatINR(totalReceivablePaise)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Total Payable</div>
              <div className="text-xl font-bold font-mono-num text-[#EA580C] mt-1">{formatINR(totalPayablePaise)}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'received', label: 'Received' },
              { id: 'paid', label: 'Paid' },
              { id: 'pending', label: 'Pending Receivables' },
              { id: 'cheques', label: 'Cheque Tracker' },
            ].map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setPayTab(tb.id as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  payTab === tb.id ? 'bg-[#0B2A4A] text-white border-[#0B2A4A]' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>

          {(payTab === 'received' || payTab === 'paid') && (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {payments
                .filter((p) => (payTab === 'received' ? p.direction === 'in' : p.direction === 'out'))
                .map((p) => {
                  const party =
                    p.party_type === 'customer'
                      ? customers.find((c) => c.id === p.party_id)?.name
                      : p.party_type === 'supplier'
                        ? suppliers.find((s) => s.id === p.party_id)?.name
                        : drivers.find((d) => d.id === p.party_id)?.name;
                  return (
                    <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-[#0B2A4A]">{party || p.party_type}</div>
                        <div className="text-xs text-slate-500">
                          {formatDateDDMMYYYY(p.pay_date)} · {p.mode} {p.reference ? `· ${p.reference}` : ''} {p.cheque_status ? `· Cheque: ${p.cheque_status}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-sm font-bold font-mono-num ${p.direction === 'in' ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                          {p.direction === 'in' ? '+' : '-'}{formatINR(p.amount_paise)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedReceiptId(p.id)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700"
                        >
                          Receipt
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {payTab === 'pending' && (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {customers
                .filter((c) => (data.customerSummaries[c.id]?.outstandingPaise || 0) > 0)
                .map((c) => {
                  const out = data.customerSummaries[c.id]?.outstandingPaise || 0;
                  return (
                    <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-[#0B2A4A]">{c.name}</div>
                        <div className="text-xs text-slate-500">{c.city} · {c.mobile}</div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-num text-sm font-bold text-[#DC2626]">{formatINR(out)}</span>
                        <button type="button" onClick={() => openReminder(c)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#16A34A]">Remind</button>
                        <button
                          type="button"
                          onClick={() => {
                            setRcvForm((f) => ({ ...f, customer_id: c.id, amount: String(Math.round(out / 100)) }));
                            navigate('khata', 'receive_payment');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold"
                        >
                          Receive
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {payTab === 'cheques' && (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {payments.filter((p) => p.mode === 'Cheque').length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">No cheque entries yet.</div>
              ) : (
                payments
                  .filter((p) => p.mode === 'Cheque')
                  .map((p) => {
                    const party = customers.find((c) => c.id === p.party_id)?.name || 'Party';
                    return (
                      <div key={p.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-[#0B2A4A]">{party} · {p.reference || 'Cheque'}</div>
                          <div className="text-xs text-slate-500">
                            {formatDateDDMMYYYY(p.pay_date)} · <span className="font-mono-num font-semibold">{formatINR(p.amount_paise)}</span> · Status: <strong>{p.cheque_status || 'Received'}</strong>
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          {(['Deposited', 'Cleared', 'Bounced'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={async () => {
                                await apiPatch(`/api/payments/${p.id}/cheque`, {
                                  cheque_status: st,
                                  bounce_charge_paise: st === 'Bounced' ? 50000 : 0,
                                });
                                showToast(`Cheque marked ${st}`);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                                p.cheque_status === st
                                  ? st === 'Bounced'
                                    ? 'bg-red-50 border-red-300 text-[#DC2626]'
                                    : 'bg-emerald-50 border-emerald-300 text-[#16A34A]'
                                  : 'border-slate-200 text-slate-600'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: DRIVER SALARY & ADVANCES (S-109 to S-116) */}
      {activeSection === 'payroll' && (() => {
        const activeDrv = drivers.find((d) => d.id === salDriverId) || drivers[0];
        const drvId = activeDrv?.id || '';
        const drvAdvBal = data.driverBalances[drvId] || 0;
        const salCalc = activeDrv
          ? calculateSalaryPayable({
              payType: activeDrv.pay_type,
              payRatePaise: activeDrv.pay_rate_paise,
              payableUnits: Number(salUnits || 0),
              battaPaise: rupeesToPaise(Number(salBatta || 0)),
              bonusPaise: rupeesToPaise(Number(salBonus || 0)),
              deductionsPaise: rupeesToPaise(Number(salDeduction || 0)),
              advanceRecoveryPaise: rupeesToPaise(Number(salAdvRecovery || 0)),
            })
          : { grossPaise: 0, netPayablePaise: 0 };

        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0B2A4A]">Driver Salary &amp; Advances</h2>
                <p className="text-xs text-slate-500">
                  Total Advances Outstanding: <strong className="font-mono-num text-[#DC2626]">{formatINR(drivers.reduce((s, d) => s + Math.max(0, data.driverBalances[d.id] || 0), 0))}</strong>
                </p>
              </div>
              {can('salary_advance', 'add') && (
                <button
                  type="button"
                  onClick={() => navigate('khata', 'driver_advance')}
                  className="px-3.5 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Give Driver Advance
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* S-110 / S-111 Salary Calculator & Pay */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!activeDrv) return;
                  const saved = await apiPost('/api/salaries/pay', {
                    driver_id: activeDrv.id,
                    month: salMonth,
                    gross_paise: salCalc.grossPaise,
                    batta_paise: rupeesToPaise(Number(salBatta || 0)),
                    bonus_paise: rupeesToPaise(Number(salBonus || 0)),
                    deductions_paise: rupeesToPaise(Number(salDeduction || 0)),
                    advance_recovery_paise: rupeesToPaise(Number(salAdvRecovery || 0)),
                    net_payable_paise: salCalc.netPayablePaise,
                    mode: salMode,
                    account_id: defaultAccountId,
                    notes: salNotes,
                  });
                  showToast('Salary paid & slip generated');
                  setSalarySlipRecord({ ...saved, driverName: activeDrv.name, truckReg: data.trucks.find((t) => t.id === activeDrv.assigned_truck_id)?.reg_no });
                }}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0B2A4A]">Calculate &amp; Pay Salary</h3>
                  <input type="month" value={salMonth} onChange={(e) => setSalMonth(e.target.value)} className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Driver</label>
                    <select
                      value={drvId}
                      onChange={(e) => {
                        setSalDriverId(e.target.value);
                        const d = drivers.find((x) => x.id === e.target.value);
                        if (d) {
                          setSalUnits(d.pay_type === 'Monthly fixed' ? '26' : d.pay_type === 'Per trip' ? '4' : '2500');
                          const bal = Math.max(0, data.driverBalances[d.id] || 0);
                          setSalAdvRecovery(String(Math.min(Math.round(bal / 100), 3000)));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                    >
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>{d.name} ({d.pay_type})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {activeDrv?.pay_type === 'Monthly fixed' ? 'Days Present' : activeDrv?.pay_type === 'Per trip' ? 'Trips Completed' : 'Km / Days'}
                    </label>
                    <input type="number" value={salUnits} onChange={(e) => setSalUnits(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Batta Earned (₹)</label>
                    <input type="number" value={salBatta} onChange={(e) => setSalBatta(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Bonus (₹)</label>
                    <input type="number" value={salBonus} onChange={(e) => setSalBonus(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Deductions / Fine (₹)</label>
                    <input type="number" value={salDeduction} onChange={(e) => setSalDeduction(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Advance Recovery (Bal {formatINR(drvAdvBal)})
                    </label>
                    <input type="number" value={salAdvRecovery} onChange={(e) => setSalAdvRecovery(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
                  </div>
                </div>

                <div className="bg-slate-50 rounded-xl p-3.5 flex items-center justify-between text-xs font-mono-num">
                  <div>
                    <div className="text-slate-500 font-sans">Gross Pay</div>
                    <div className="font-bold text-slate-900">{formatINR(salCalc.grossPaise)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-sans">Net Payable</div>
                    <div className="text-lg font-bold text-[#16A34A]">{formatINR(salCalc.netPayablePaise)}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <select value={salMode} onChange={(e) => setSalMode(e.target.value as PaymentMode)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                    <option value="Bank transfer">Bank transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                  </select>
                  <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">
                    Pay Now &amp; Generate Slip
                  </button>
                </div>
              </form>

              {/* S-114 Advance Register & S-115 Trip Cash Wallet */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#0B2A4A]">Driver Advance Register &amp; Wallet Balances</h3>
                <div className="divide-y divide-slate-100">
                  {drivers.map((d) => {
                    const bal = data.driverBalances[d.id] || 0;
                    const paidThisMonth = data.salaries.some((s) => s.person_id === d.id && s.month === salMonth);
                    return (
                      <div key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                        <button type="button" onClick={() => navigate('fleet', 'driver_detail', d.id)} className="text-left">
                          <div className="text-xs font-bold text-[#0B2A4A]">{d.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {d.pay_type} · {formatINR(d.pay_rate_paise)} · {paidThisMonth ? 'Salary Paid' : 'Salary Unpaid'}
                          </div>
                        </button>
                        <div className="text-right font-mono-num">
                          <div className={`text-xs font-bold ${bal > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                            Adv Bal: {formatINR(bal)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SECTION 5: CASHBOOK, DAYBOOK, P&L, BALANCE SHEET (S-117 to S-124) */}
      {activeSection === 'accounts' && (() => {
        const cashBalance = accounts
          .filter((a) => a.type === 'cash')
          .reduce((s, a) => s + (data.accountBalances[a.id] || 0), 0);
        const bankBalance = accounts
          .filter((a) => a.type === 'bank')
          .reduce((s, a) => s + (data.accountBalances[a.id] || 0), 0);

        // P&L calculations (excluding transfers and advances per Part 9.3)
        const nonCancelledTrips = trips.filter((t) => !t.is_deleted && t.status !== 'cancelled');
        const freightIncomePaise = nonCancelledTrips.reduce((s, t) => s + calculateTotalFreight(t), 0);
        const approvedExpenses = data.expenses.filter((e) => !e.is_deleted && e.approval_status === 'approved');
        const approvedFuel = data.fuelEntries.filter((f) => !f.is_deleted && f.approval_status === 'approved');
        const dieselTotalPaise = approvedFuel.reduce((s, f) => s + f.amount_paise, 0);
        const directCats = ['Toll / FASTag', 'Driver batta', 'Loading', 'Unloading', 'Food / khurak'];
        const directExpPaise =
          dieselTotalPaise +
          approvedExpenses
            .filter((e) => directCats.some((dc) => e.category_name.includes(dc)) || e.scope === 'trip')
            .reduce((s, e) => s + e.amount_paise, 0);
        const indirectExpPaise = approvedExpenses
          .filter((e) => !directCats.some((dc) => e.category_name.includes(dc)) && e.scope !== 'trip')
          .reduce((s, e) => s + e.amount_paise, 0);
        const netProfitPaise = freightIncomePaise - directExpPaise - indirectExpPaise;
        const marginPct = freightIncomePaise > 0 ? ((netProfitPaise / freightIncomePaise) * 100).toFixed(1) : '0.0';

        // Running cashbook balance
        const sortedEntries = [...data.accountEntries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
        let runningBal = accounts.reduce((s, a) => s + a.opening_balance_paise, 0);
        const cashbookRows = sortedEntries.map((ae) => {
          runningBal += ae.direction === 'in' ? ae.amount_paise : -ae.amount_paise;
          return { ...ae, balanceAfter: runningBal };
        });

        const truckGrossAsset = data.trucks.reduce((s, t) => s + (t.purchase_price_paise || 0), 0);
        const truckBookValue = Math.round(truckGrossAsset * 0.85);
        const totalDriverAdvances = drivers.reduce((s, d) => s + Math.max(0, data.driverBalances[d.id] || 0), 0);

        return (
          <div className="space-y-5">
            {/* Sub-views inside Accounts */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'cashbook', label: 'Cashbook & Accounts' },
                  { id: 'daybook', label: 'Day Book' },
                  { id: 'pnl', label: 'Profit & Loss' },
                  { id: 'balance_sheet', label: 'Balance Sheet' },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => navigate('khata', v.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      (sub === v.id || (sub === 'accounts' && v.id === 'cashbook'))
                        ? 'bg-[#0B2A4A] text-white border-[#0B2A4A]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setCashEntryModal('in')} className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-bold">
                  + Cash In
                </button>
                <button type="button" onClick={() => setCashEntryModal('out')} className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold">
                  + Cash Out
                </button>
                <button type="button" onClick={() => setTransferModal(true)} className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B2A4A] flex items-center gap-1">
                  <ArrowRightLeft className="w-3.5 h-3.5" /> Contra Transfer
                </button>
              </div>
            </div>

            {/* Balances strip (S-117) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Cash in Hand</div>
                <div className="text-xl font-bold font-mono-num text-[#0B2A4A] mt-1">{formatINR(cashBalance)}</div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Bank Balance</div>
                <div className="text-xl font-bold font-mono-num text-[#16A34A] mt-1">{formatINR(bankBalance)}</div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Receivable</div>
                <div className="text-xl font-bold font-mono-num text-[#2563EB] mt-1">{formatINR(totalReceivablePaise)}</div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Net Position</div>
                <div className="text-xl font-bold font-mono-num text-[#0B2A4A] mt-1">
                  {formatINR(cashBalance + bankBalance + totalReceivablePaise - totalPayablePaise)}
                </div>
              </div>
            </div>

            {/* S-118 Cashbook & S-119 Bank Accounts */}
            {(sub === 'cashbook' || sub === 'accounts') && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-3">
                    {accounts.map((a) => (
                      <div key={a.id} className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-500">{a.name} ({a.type})</div>
                        <div className="text-sm font-bold font-mono-num text-[#0B2A4A]">{formatINR(data.accountBalances[a.id] || 0)}</div>
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={() => setNewAccountModal(true)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B2A4A]">
                    + Add Bank Account
                  </button>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-3 border-b border-slate-200 flex justify-between items-center">
                    <h3 className="text-sm font-bold text-[#0B2A4A]">Cashbook / Bank Ledger</h3>
                    <span className="text-xs text-slate-500">{cashbookRows.length} entries</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="text-left px-4 py-2.5 font-semibold">Date</th>
                          <th className="text-left px-4 py-2.5 font-semibold">Account</th>
                          <th className="text-left px-4 py-2.5 font-semibold">Category / Notes</th>
                          <th className="text-right px-4 py-2.5 font-semibold">In (+)</th>
                          <th className="text-right px-4 py-2.5 font-semibold">Out (-)</th>
                          <th className="text-right px-4 py-2.5 font-semibold">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...cashbookRows].reverse().slice(0, 40).map((r) => (
                          <tr key={r.id}>
                            <td className="px-4 py-2.5 font-mono-num text-slate-600">{formatDateDDMMYYYY(r.entry_date)}</td>
                            <td className="px-4 py-2.5 font-medium text-slate-700">{accounts.find((a) => a.id === r.account_id)?.name || 'Account'}</td>
                            <td className="px-4 py-2.5">
                              <span className="font-semibold text-[#0B2A4A]">{r.category}</span>
                              {r.is_transfer && <span className="ml-1.5 text-[10px] text-slate-500">(Contra)</span>}
                              {r.notes && <div className="text-[11px] text-slate-500">{r.notes}</div>}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num text-[#16A34A] font-semibold">
                              {r.direction === 'in' ? formatINR(r.amount_paise) : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num text-[#DC2626] font-semibold">
                              {r.direction === 'out' ? formatINR(r.amount_paise) : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num font-bold text-[#0B2A4A]">
                              {formatINR(r.balanceAfter)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* S-122 Day Book */}
            {sub === 'daybook' && (() => {
              const dayTrips = trips.filter((tr) => tr.start_date === dayBookDate && !tr.is_deleted);
              const dayFuel = data.fuelEntries.filter((f) => f.fuel_date === dayBookDate && !f.is_deleted);
              const dayExp = data.expenses.filter((e) => e.exp_date === dayBookDate && !e.is_deleted);
              const dayPay = payments.filter((p) => p.pay_date === dayBookDate && !p.is_deleted);
              return (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-[#0B2A4A]">Day Book — {formatDateDDMMYYYY(dayBookDate)}</h3>
                    <div className="flex items-center gap-2">
                      <input type="date" value={dayBookDate} onChange={(e) => setDayBookDate(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs" />
                      <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold flex items-center gap-1">
                        <Printer className="w-3.5 h-3.5" /> Print
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50">Trips started: <strong className="font-mono-num">{dayTrips.length}</strong></div>
                    <div className="p-3 rounded-xl bg-slate-50">Diesel fills: <strong className="font-mono-num">{dayFuel.length} ({formatINR(dayFuel.reduce((s, x) => s + x.amount_paise, 0))})</strong></div>
                    <div className="p-3 rounded-xl bg-slate-50">Expenses: <strong className="font-mono-num">{dayExp.length} ({formatINR(dayExp.reduce((s, x) => s + x.amount_paise, 0))})</strong></div>
                    <div className="p-3 rounded-xl bg-slate-50">Payments: <strong className="font-mono-num">{dayPay.length}</strong></div>
                  </div>
                </div>
              );
            })()}

            {/* S-123 Profit & Loss Statement */}
            {sub === 'pnl' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#0B2A4A]">Profit &amp; Loss Statement</h3>
                    <p className="text-xs text-slate-500">Transfers &amp; driver advances excluded (single-source-of-truth rules)</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex bg-slate-100 p-1 rounded-lg text-xs">
                      {(['business', 'truck', 'route'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setPnlView(mode)}
                          className={`px-3 py-1 rounded-md font-semibold capitalize ${pnlView === mode ? 'bg-white text-[#0B2A4A] shadow-sm' : 'text-slate-600'}`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          'profit-loss.csv',
                          ['Line Item', 'Amount (INR)'],
                          [
                            ['Freight Income', (freightIncomePaise / 100).toFixed(2)],
                            ['Direct Expenses (Diesel, Toll, Batta, Trip)', (directExpPaise / 100).toFixed(2)],
                            ['Indirect Expenses (Maintenance, Insurance, Staff, Office)', (indirectExpPaise / 100).toFixed(2)],
                            ['Net Profit', (netProfitPaise / 100).toFixed(2)],
                          ]
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV
                    </button>
                  </div>
                </div>

                {pnlView === 'business' && (
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="font-semibold text-slate-800">Freight Income (All active/closed trips)</span>
                      <span className="font-mono-num font-bold text-[#16A34A]">{formatINR(freightIncomePaise)}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="text-slate-700">Direct Expenses (Diesel {formatINR(dieselTotalPaise)} + Toll/Batta/Trip)</span>
                      <span className="font-mono-num text-[#DC2626]">-{formatINR(directExpPaise)}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span className="text-slate-700">Indirect Expenses (Maintenance, Insurance, Permit, Salary, Office)</span>
                      <span className="font-mono-num text-[#DC2626]">-{formatINR(indirectExpPaise)}</span>
                    </div>
                    <div className="flex justify-between py-3 px-4 rounded-xl bg-[#0B2A4A] text-white font-bold">
                      <span>Net Business Profit ({marginPct}% margin)</span>
                      <span className="font-mono-num text-[#F59E0B]">{formatINR(netProfitPaise)}</span>
                    </div>
                  </div>
                )}

                {pnlView === 'truck' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="text-left px-4 py-2.5 font-semibold">Truck</th>
                          <th className="text-right px-4 py-2.5 font-semibold">Income</th>
                          <th className="text-right px-4 py-2.5 font-semibold">Diesel + Expenses</th>
                          <th className="text-right px-4 py-2.5 font-semibold">Cash Profit</th>
                          <th className="text-right px-4 py-2.5 font-semibold">Net Profit (after fixed)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono-num">
                        {data.trucks.map((trk) => {
                          const trkTrips = nonCancelledTrips.filter((t) => t.truck_id === trk.id);
                          const inc = trkTrips.reduce((s, t) => s + calculateTotalFreight(t), 0);
                          const exp =
                            approvedFuel.filter((f) => f.truck_id === trk.id).reduce((s, f) => s + f.amount_paise, 0) +
                            approvedExpenses.filter((e) => e.truck_id === trk.id).reduce((s, e) => s + e.amount_paise, 0);
                          const cashP = inc - exp;
                          const fixed = calculateAllocatedFixedCost({
                            monthlyEmiPaise: trk.emi_amount_paise || 0,
                            annualInsurancePaise: 5400000,
                            annualPermitTaxPaise: 2400000,
                            driverMonthlyFixedSalaryPaise: 2200000,
                            daysInMonth: 30,
                            tripDays: Math.max(1, trkTrips.length * 4),
                          });
                          const netP = cashP - fixed;
                          return (
                            <tr key={trk.id}>
                              <td className="px-4 py-2.5 font-sans font-bold text-[#0B2A4A]">{trk.reg_no}</td>
                              <td className="px-4 py-2.5 text-right">{formatINR(inc)}</td>
                              <td className="px-4 py-2.5 text-right text-[#DC2626]">{formatINR(exp)}</td>
                              <td className="px-4 py-2.5 text-right font-semibold">{formatINR(cashP)}</td>
                              <td className={`px-4 py-2.5 text-right font-bold ${netP >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>{formatINR(netP)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {pnlView === 'route' && (() => {
                  const routesMap = new Map<string, { trips: number; inc: number; exp: number }>();
                  nonCancelledTrips.forEach((tr) => {
                    const key = `${tr.from_place} → ${tr.to_place}`;
                    const cur = routesMap.get(key) || { trips: 0, inc: 0, exp: 0 };
                    const fin = data.tripFinancials[tr.id];
                    cur.trips += 1;
                    cur.inc += fin?.totalFreightPaise || calculateTotalFreight(tr);
                    cur.exp += fin?.totalExpensesPaise || 0;
                    routesMap.set(key, cur);
                  });
                  return (
                    <div className="divide-y divide-slate-100 text-xs">
                      {Array.from(routesMap.entries()).map(([route, val]) => (
                        <div key={route} className="py-2.5 flex items-center justify-between">
                          <div>
                            <div className="font-bold text-[#0B2A4A]">{route}</div>
                            <div className="text-slate-500">{val.trips} trips</div>
                          </div>
                          <div className="text-right font-mono-num">
                            <div>Income {formatINR(val.inc)} · Exp {formatINR(val.exp)}</div>
                            <div className={`font-bold ${val.inc - val.exp >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                              Profit {formatINR(val.inc - val.exp)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* S-124 Simple Balance Sheet */}
            {sub === 'balance_sheet' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B2A4A]">Assets</h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1.5 border-b border-slate-100"><span>Cash in Hand</span><span className="font-mono-num font-semibold">{formatINR(cashBalance)}</span></div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100"><span>Bank Accounts</span><span className="font-mono-num font-semibold">{formatINR(bankBalance)}</span></div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100"><span>Customer Receivables</span><span className="font-mono-num font-semibold">{formatINR(totalReceivablePaise)}</span></div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100"><span>Driver Advances Receivable</span><span className="font-mono-num font-semibold">{formatINR(totalDriverAdvances)}</span></div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100"><span>Fleet Value (Net of 15% depr.)</span><span className="font-mono-num font-semibold">{formatINR(truckBookValue)}</span></div>
                    <div className="flex justify-between pt-2 font-bold text-[#0B2A4A]">
                      <span>Total Assets</span>
                      <span className="font-mono-num">{formatINR(cashBalance + bankBalance + totalReceivablePaise + totalDriverAdvances + truckBookValue)}</span>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B2A4A]">Liabilities &amp; Owner Equity</h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1.5 border-b border-slate-100"><span>Supplier &amp; Pump Payables</span><span className="font-mono-num font-semibold">{formatINR(totalPayablePaise)}</span></div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100"><span>Estimated Vehicle Loans</span><span className="font-mono-num font-semibold">{formatINR(Math.round(truckBookValue * 0.45))}</span></div>
                    <div className="flex justify-between pt-2 font-bold text-[#16A34A]">
                      <span>Owner&apos;s Equity</span>
                      <span className="font-mono-num">
                        {formatINR(
                          cashBalance + bankBalance + totalReceivablePaise + totalDriverAdvances + truckBookValue - totalPayablePaise - Math.round(truckBookValue * 0.45)
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* MODALS: Payment Receipt (S-106), Statement PDF (S-85), WhatsApp Reminder (S-86), Salary Slip (S-113), Cash Entry (S-120), Contra (S-121) */}
      {selectedReceiptId && (() => {
        const pay = payments.find((p) => p.id === selectedReceiptId);
        if (!pay) return null;
        const partyName =
          pay.party_type === 'customer'
            ? customers.find((c) => c.id === pay.party_id)?.name
            : suppliers.find((s) => s.id === pay.party_id)?.name || 'Party';
        const payAllocs = allocations.filter((a) => a.payment_id === pay.id);
        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#0B2A4A]">{data.activeBusiness.name}</h3>
                  <p className="text-xs text-slate-500">Payment Receipt · {formatDateDDMMYYYY(pay.pay_date)}</p>
                </div>
                <button type="button" onClick={() => setSelectedReceiptId(null)} className="text-xs font-bold text-slate-500">Close</button>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between"><span>Party:</span><strong>{partyName}</strong></div>
                <div className="flex justify-between"><span>Amount:</span><strong className="font-mono-num text-[#16A34A] text-sm">{formatINR(pay.amount_paise)}</strong></div>
                <div className="flex justify-between"><span>Mode / Ref:</span><span>{pay.mode} {pay.reference || ''}</span></div>
                {pay.tds_amount_paise > 0 && <div className="flex justify-between"><span>TDS Deducted:</span><span className="font-mono-num">{formatINR(pay.tds_amount_paise)}</span></div>}
              </div>
              {payAllocs.length > 0 && (
                <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1">
                  <div className="font-bold text-[#0B2A4A]">Allocated To:</div>
                  {payAllocs.map((a) => {
                    const tr = trips.find((t) => t.id === a.target_id);
                    return (
                      <div key={a.id} className="flex justify-between">
                        <span>{tr ? tr.trip_no : a.target_id}</span>
                        <span className="font-mono-num font-semibold">{formatINR(a.amount_paise)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => window.print()} className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold flex items-center gap-1">
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button type="button" onClick={() => setSelectedReceiptId(null)} className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Done</button>
              </div>
            </div>
          </div>
        );
      })()}

      {reminderCustId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0B2A4A]">WhatsApp / SMS Payment Reminder</h3>
            <textarea rows={4} value={reminderText} onChange={(e) => setReminderText(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 text-xs leading-relaxed" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReminderCustId(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  await apiPatch(`/api/customers/${reminderCustId}`, { last_reminder_date: new Date().toISOString().slice(0, 10) });
                  showToast('Payment reminder logged & ready to share');
                  setReminderCustId(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" /> Send on WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {statementPreviewCustId && (() => {
        const cust = customers.find((c) => c.id === statementPreviewCustId);
        if (!cust) return null;
        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
              <div className="border-b border-slate-200 pb-3 flex justify-between items-start">
                <div>
                  <h3 className="text-lg font-bold text-[#0B2A4A]">{data.activeBusiness.name}</h3>
                  <p className="text-xs text-slate-500">{data.activeBusiness.address || `${data.activeBusiness.city}, ${data.activeBusiness.state}`} · GSTIN: {data.activeBusiness.gstin || 'N/A'}</p>
                </div>
                <span className="text-xs font-bold text-[#0B2A4A]">LEDGER STATEMENT</span>
              </div>
              <div className="text-xs space-y-1">
                <div><strong>Party:</strong> {cust.name} ({cust.city})</div>
                <div><strong>Closing Balance:</strong> <span className="font-mono-num font-bold text-[#DC2626]">{formatINR(data.customerSummaries[cust.id]?.outstandingPaise || 0)}</span></div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setStatementPreviewCustId(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Close</button>
                <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold flex items-center gap-1.5">
                  <Printer className="w-4 h-4" /> Print / Save PDF
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {salarySlipRecord && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0B2A4A]">{data.activeBusiness.name} — Salary Slip</h3>
              <p className="text-xs text-slate-500">Month: {salarySlipRecord.month} · Driver: {salarySlipRecord.driverName}</p>
            </div>
            <div className="space-y-2 text-xs font-mono-num">
              <div className="flex justify-between"><span>Gross Pay + Batta + Bonus</span><strong>{formatINR(salarySlipRecord.gross_paise)}</strong></div>
              <div className="flex justify-between text-[#DC2626]"><span>Deductions</span><span>-{formatINR(salarySlipRecord.deductions_paise)}</span></div>
              <div className="flex justify-between text-[#EA580C]"><span>Advance Recovery</span><span>-{formatINR(salarySlipRecord.advance_recovery_paise)}</span></div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-[#16A34A]">
                <span>Net Paid</span><span>{formatINR(salarySlipRecord.net_payable_paise)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => window.print()} className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Print</button>
              <button type="button" onClick={() => setSalarySlipRecord(null)} className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Done</button>
            </div>
          </div>
        </div>
      )}

      {cashEntryModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost('/api/accounts/entry', {
                direction: cashEntryModal,
                amount_paise: rupeesToPaise(Number(cashEntryForm.amount || 0)),
                entry_date: cashEntryForm.entry_date,
                category: cashEntryForm.category,
                account_id: cashEntryForm.account_id || defaultAccountId,
                party_name: cashEntryForm.party_name,
                notes: cashEntryForm.notes,
              });
              showToast('Cashbook entry added');
              setCashEntryModal(null);
            }}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3"
          >
            <h3 className="text-base font-bold text-[#0B2A4A]">Add Cash / Bank {cashEntryModal === 'in' ? 'In' : 'Out'}</h3>
            <input required type="number" min="1" value={cashEntryForm.amount} onChange={(e) => setCashEntryForm({ ...cashEntryForm, amount: e.target.value })} placeholder="Amount (₹) *" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
            <input value={cashEntryForm.category} onChange={(e) => setCashEntryForm({ ...cashEntryForm, category: e.target.value })} placeholder="Category (e.g. Owner Capital)" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <select value={cashEntryForm.account_id || defaultAccountId} onChange={(e) => setCashEntryForm({ ...cashEntryForm, account_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
            <input value={cashEntryForm.notes} onChange={(e) => setCashEntryForm({ ...cashEntryForm, notes: e.target.value })} placeholder="Notes" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCashEntryModal(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">Save Entry</button>
            </div>
          </form>
        </div>
      )}

      {transferModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost('/api/accounts/transfer', {
                from_account_id: transferForm.from_account_id || accounts[0]?.id,
                to_account_id: transferForm.to_account_id || accounts[1]?.id,
                amount_paise: rupeesToPaise(Number(transferForm.amount || 0)),
                entry_date: transferForm.entry_date,
              });
              showToast('Fund transfer recorded (excluded from P&L)');
              setTransferModal(false);
            }}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3"
          >
            <h3 className="text-base font-bold text-[#0B2A4A]">Fund Transfer (Contra)</h3>
            <select value={transferForm.from_account_id || accounts[0]?.id} onChange={(e) => setTransferForm({ ...transferForm, from_account_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
              {accounts.map((a) => <option key={a.id} value={a.id}>From: {a.name}</option>)}
            </select>
            <select value={transferForm.to_account_id || accounts[1]?.id || accounts[0]?.id} onChange={(e) => setTransferForm({ ...transferForm, to_account_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
              {accounts.map((a) => <option key={a.id} value={a.id}>To: {a.name}</option>)}
            </select>
            <input required type="number" min="1" value={transferForm.amount} onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })} placeholder="Amount (₹)" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTransferModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2A4A] text-white text-xs font-bold">Transfer</button>
            </div>
          </form>
        </div>
      )}

      {newAccountModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiPost('/api/accounts', {
                name: newAccForm.name,
                bank_name: newAccForm.bank_name,
                type: newAccForm.type,
                opening_balance_paise: rupeesToPaise(Number(newAccForm.opening || 0)),
              });
              showToast('Account added');
              setNewAccountModal(false);
            }}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3"
          >
            <h3 className="text-base font-bold text-[#0B2A4A]">Add Bank / Cash Account</h3>
            <input required value={newAccForm.name} onChange={(e) => setNewAccForm({ ...newAccForm, name: e.target.value })} placeholder="Account Name *" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <input value={newAccForm.bank_name} onChange={(e) => setNewAccForm({ ...newAccForm, bank_name: e.target.value })} placeholder="Bank Name" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <input type="number" value={newAccForm.opening} onChange={(e) => setNewAccForm({ ...newAccForm, opening: e.target.value })} placeholder="Opening Balance (₹)" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNewAccountModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold">Save Account</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
