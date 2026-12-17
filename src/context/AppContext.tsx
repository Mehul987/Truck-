import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { t as translate } from '../../shared/i18n';
import { canPerform, type ActionKey, type ModuleKey } from '../../shared/permissions';
import type {
  Account,
  AccountEntry,
  AttendanceRecord,
  AuditLog,
  Bilty,
  Booking,
  Business,
  BusinessUser,
  ChallanRecord,
  Customer,
  DepotDieselStock,
  DocumentRecord,
  Driver,
  DriverLedgerEntry,
  EmptyRunLog,
  Expense,
  ExpenseCategory,
  FastagTransaction,
  FuelEntry,
  GPSPosition,
  Invoice,
  InvoiceTrip,
  LanguageCode,
  MaintenanceRecord,
  NotificationRecord,
  Payment,
  PaymentAllocation,
  SalaryRecord,
  ServiceSchedule,
  SparePartItem,
  Supplier,
  Trip,
  TripStatusLog,
  TripStop,
  Truck,
  Tyre,
  UserRole,
} from '../../shared/types';

export interface BootstrapData {
  businesses: Business[];
  activeBusiness: Business;
  users: Array<{ id: string; mobile: string; name: string; language: LanguageCode }>;
  staff: BusinessUser[];
  trucks: Truck[];
  drivers: Driver[];
  customers: Customer[];
  suppliers: Supplier[];
  trips: Trip[];
  tripStops: TripStop[];
  tripStatusLogs: TripStatusLog[];
  tripFinancials: Record<
    string,
    {
      totalFreightPaise: number;
      dieselPaise: number;
      otherExpensesPaise: number;
      totalExpensesPaise: number;
      cashProfitPaise: number;
      allocatedFixedCostPaise: number;
      netProfitPaise: number;
      receivedPaise: number;
      balanceDuePaise: number;
      tripDays: number;
    }
  >;
  customerSummaries: Record<
    string,
    {
      totalBilledPaise: number;
      totalAllocatedPaise: number;
      totalDeductionsPaise: number;
      unallocatedAdvancePaise: number;
      outstandingPaise: number;
      ageing: { b0_30: number; b31_60: number; b61_90: number; b90_plus: number; total: number };
    }
  >;
  driverBalances: Record<string, number>;
  supplierPayables: Record<string, number>;
  accountBalances: Record<string, number>;
  fuelEntries: FuelEntry[];
  expenses: Expense[];
  expenseCategories: ExpenseCategory[];
  fastagTransactions: FastagTransaction[];
  maintenanceRecords: MaintenanceRecord[];
  serviceSchedules: ServiceSchedule[];
  tyres: Tyre[];
  payments: Payment[];
  paymentAllocations: PaymentAllocation[];
  invoices: Invoice[];
  invoiceTrips: InvoiceTrip[];
  bilties: Bilty[];
  driverLedger: DriverLedgerEntry[];
  attendance: AttendanceRecord[];
  salaries: SalaryRecord[];
  accounts: Account[];
  accountEntries: AccountEntry[];
  documents: DocumentRecord[];
  challans: ChallanRecord[];
  notifications: NotificationRecord[];
  gpsPositions: GPSPosition[];
  auditLogs: AuditLog[];
  bookings: Booking[];
  emptyRuns: EmptyRunLog[];
  depotDiesel: DepotDieselStock;
  spareParts: SparePartItem[];
}

export type MainTab = 'home' | 'trips' | 'fleet' | 'khata' | 'more';

export type DateRangePreset = 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'all' | 'custom';

export interface NavState {
  tab: MainTab;
  subView: string;
  selectedId?: string;
  preFill?: Record<string, any>;
}

export interface OfflineQueueItem {
  id: string;
  type: 'fuel' | 'expense';
  label: string;
  payload: any;
  createdAt: string;
}

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

interface AppContextValue {
  data: BootstrapData | null;
  loading: boolean;
  error: string | null;
  isOfflineMode: boolean;
  setIsOfflineMode: (v: boolean) => void;
  offlineQueue: OfflineQueueItem[];
  syncOfflineQueue: () => Promise<void>;
  refresh: () => Promise<void>;
  apiPost: <T = any>(url: string, body?: any, offlineFallback?: { type: 'fuel' | 'expense'; label: string }) => Promise<T>;
  apiPatch: <T = any>(url: string, body?: any) => Promise<T>;
  apiDelete: <T = any>(url: string) => Promise<T>;

  // Auth & session
  authenticated: boolean;
  setAuthenticated: (v: boolean) => void;
  role: UserRole;
  setRole: (r: UserRole) => void;
  userName: string;
  setUserName: (n: string) => void;
  activeDriverId: string;
  setActiveDriverId: (id: string) => void;
  businessId: string;
  setBusinessId: (id: string) => void;
  language: LanguageCode;
  setLanguage: (l: LanguageCode) => void;
  largeText: boolean;
  setLargeText: (v: boolean) => void;
  t: (key: string) => string;
  can: (module: ModuleKey, action: ActionKey) => boolean;

  // Navigation & filters
  nav: NavState;
  navigate: (tab: MainTab, subView?: string, selectedId?: string, preFill?: Record<string, any>) => void;
  dateRange: DateRangePreset;
  setDateRange: (r: DateRangePreset) => void;
  customDates: { from: string; to: string };
  setCustomDates: (d: { from: string; to: string }) => void;

  // UI overlays
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  confirmDialog: ConfirmOptions | null;
  askConfirm: (opts: ConfirmOptions) => void;
  closeConfirm: () => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (v: boolean) => void;
  helpModule: string | null;
  openHelp: (moduleTitle: string) => void;
  closeHelp: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const OFFLINE_QUEUE_KEY = 'truckkhata_offline_queue_v1';
const SESSION_KEY = 'truckkhata_session_v1';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const savedSession = (() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const autostart = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1';

  const [authenticated, setAuthenticated] = useState<boolean>(autostart || Boolean(savedSession?.authenticated));
  const [role, setRole] = useState<UserRole>(savedSession?.role || 'owner');
  const [userName, setUserName] = useState<string>(savedSession?.userName || 'Harishbhai Patel');
  const [activeDriverId, setActiveDriverId] = useState<string>(savedSession?.activeDriverId || 'drv-1');
  const [businessId, setBusinessId] = useState<string>(savedSession?.businessId || 'biz-patel-roadlines');
  const [language, setLanguage] = useState<LanguageCode>(savedSession?.language || 'en');
  const [largeText, setLargeText] = useState<boolean>(Boolean(savedSession?.largeText));

  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(false);

  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [nav, setNav] = useState<NavState>({ tab: 'home', subView: 'dashboard' });
  const [dateRange, setDateRange] = useState<DateRangePreset>('this_month');
  const [customDates, setCustomDates] = useState({ from: '2026-12-01', to: '2026-12-31' });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmOptions | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState<boolean>(false);
  const [helpModule, setHelpModule] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ authenticated, role, userName, activeDriverId, businessId, language, largeText })
      );
    } catch {
      // ignore storage errors
    }
  }, [authenticated, role, userName, activeDriverId, businessId, language, largeText]);

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // ignore
    }
  }, [offlineQueue]);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 2400);
  }, []);

  const headers = useCallback(
    () => ({
      'Content-Type': 'application/json',
      'x-user-role': role,
      'x-business-id': businessId,
      'x-user-name': userName,
    }),
    [role, businessId, userName]
  );

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch(`/api/bootstrap?businessId=${encodeURIComponent(businessId)}`, {
        headers: headers(),
      });
      if (!res.ok) throw new Error('Failed to load workspace data');
      const json = (await res.json()) as BootstrapData;
      setData(json);
      try {
        localStorage.setItem(`truckkhata_cache_${businessId}`, JSON.stringify(json));
      } catch {
        // ignore
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to server');
      try {
        const cached = localStorage.getItem(`truckkhata_cache_${businessId}`);
        if (cached) setData(JSON.parse(cached));
      } catch {
        // ignore
      }
    } finally {
      setLoading(false);
    }
  }, [businessId, headers]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const apiPost = useCallback(
    async <T = any>(
      url: string,
      body?: any,
      offlineFallback?: { type: 'fuel' | 'expense'; label: string }
    ): Promise<T> => {
      if (isOfflineMode && offlineFallback) {
        const item: OfflineQueueItem = {
          id: body?.id || `${offlineFallback.type}-${Date.now()}`,
          type: offlineFallback.type,
          label: offlineFallback.label,
          payload: { ...body, id: body?.id || `${offlineFallback.type}-${Date.now()}` },
          createdAt: new Date().toISOString(),
        };
        setOfflineQueue((q) => [...q, item]);
        showToast(translate(language, 'offlineSaved'), 'info');
        return item.payload as T;
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(body ?? {}),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Request failed');
      }
      await refresh();
      return json as T;
    },
    [headers, isOfflineMode, language, refresh, showToast]
  );

  const apiPatch = useCallback(
    async <T = any>(url: string, body?: any): Promise<T> => {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: headers(),
        body: JSON.stringify(body ?? {}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Update failed');
      await refresh();
      return json as T;
    },
    [headers, refresh]
  );

  const apiDelete = useCallback(
    async <T = any>(url: string): Promise<T> => {
      const res = await fetch(url, {
        method: 'DELETE',
        headers: headers(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Delete failed');
      await refresh();
      return json as T;
    },
    [headers, refresh]
  );

  const syncOfflineQueue = useCallback(async () => {
    if (offlineQueue.length === 0) return;
    if (isOfflineMode) {
      showToast('Turn off Offline Mode to sync pending records', 'error');
      return;
    }
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ items: offlineQueue }),
    });
    const json = await res.json();
    if (res.ok) {
      setOfflineQueue([]);
      await refresh();
      showToast(`Synced ${json.synced} offline entries`, 'success');
    }
  }, [headers, isOfflineMode, offlineQueue, refresh, showToast]);

  const navigate = useCallback(
    (tab: MainTab, subView = 'main', selectedId?: string, preFill?: Record<string, any>) => {
      setNav({ tab, subView, selectedId, preFill });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  const t = useCallback((key: string) => translate(language, key), [language]);
  const can = useCallback((module: ModuleKey, action: ActionKey) => canPerform(role, module, action), [role]);

  const askConfirm = useCallback((opts: ConfirmOptions) => setConfirmDialog(opts), []);
  const closeConfirm = useCallback(() => setConfirmDialog(null), []);
  const openHelp = useCallback((moduleTitle: string) => setHelpModule(moduleTitle), []);
  const closeHelp = useCallback(() => setHelpModule(null), []);

  return (
    <AppContext.Provider
      value={{
        data,
        loading,
        error,
        isOfflineMode,
        setIsOfflineMode,
        offlineQueue,
        syncOfflineQueue,
        refresh,
        apiPost,
        apiPatch,
        apiDelete,
        authenticated,
        setAuthenticated,
        role,
        setRole,
        userName,
        setUserName,
        activeDriverId,
        setActiveDriverId,
        businessId,
        setBusinessId,
        language,
        setLanguage,
        largeText,
        setLargeText,
        t,
        can,
        nav,
        navigate,
        dateRange,
        setDateRange,
        customDates,
        setCustomDates,
        toast,
        showToast,
        confirmDialog,
        askConfirm,
        closeConfirm,
        quickAddOpen,
        setQuickAddOpen,
        helpModule,
        openHelp,
        closeHelp,
      }}
    >
      <div className={largeText ? 'text-[17px]' : 'text-[15px]'}>{children}</div>
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
