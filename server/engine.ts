import crypto from 'crypto';
import {
  calculateAllocatedFixedCost,
  calculateCustomerAgeing,
  calculateCustomerOutstanding,
  calculateDieselMileageSeries,
  calculateTotalFreight,
  calculateTripBalanceDue,
  calculateTripCashProfit,
  calculateTripNetProfit,
} from '../shared/formulas';
import type {
  AccountEntry,
  AppDatabase,
  AuditLog,
  DriverLedgerEntry,
  FuelEntry,
  Trip,
  UserRole,
} from '../shared/types';

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Rebuilds running balance_after_paise on driver_ledger (PRD Part 8.4 Rule 3)
 */
export function rebuildDriverLedgerBalances(db: AppDatabase, businessId: string, driverId: string): number {
  const driver = db.drivers.find((d) => d.id === driverId && d.business_id === businessId);
  if (!driver) return 0;

  let running = driver.opening_advance_paise || 0;
  const entries = db.driver_ledger
    .filter((e) => e.business_id === businessId && e.driver_id === driverId)
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date) || a.id.localeCompare(b.id));

  for (const entry of entries) {
    running += entry.amount_paise;
    entry.balance_after_paise = running;
  }
  return running;
}

/**
 * Recomputes mileage for all fuel entries of a truck whenever an entry is added/edited/approved (PRD Part 9.1)
 */
export function recomputeTruckFuelMileage(db: AppDatabase, businessId: string, truckId: string): void {
  const truckEntries = db.fuel_entries.filter(
    (f) => f.business_id === businessId && f.truck_id === truckId && !f.is_deleted
  );
  const computed = calculateDieselMileageSeries(truckEntries);
  for (const item of computed) {
    const target = db.fuel_entries.find((f) => f.id === item.id);
    if (target) {
      target.mileage_calc = item.computed_mileage;
    }
  }
  const truck = db.trucks.find((t) => t.id === truckId);
  if (truck) {
    const maxFuelOdo = truckEntries.reduce((max, e) => Math.max(max, e.odometer), truck.current_odometer);
    truck.current_odometer = Math.max(truck.current_odometer, maxFuelOdo);
  }
}

/**
 * Computes live trip financials directly from underlying fuel_entries, expenses, and payment_allocations
 * (Single source of truth - PRD Part 8.1 & 9.1)
 */
export function computeTripFinancials(db: AppDatabase, trip: Trip) {
  const truck = db.trucks.find((t) => t.id === trip.truck_id);
  const driver = db.drivers.find((d) => d.id === trip.driver_id);

  const fuelEntries = db.fuel_entries.filter(
    (f) => !f.is_deleted && f.trip_id === trip.id && f.approval_status === 'approved'
  );
  const dieselPaise = fuelEntries.reduce((s, f) => s + f.amount_paise, 0);

  const tripExpenses = db.expenses.filter(
    (e) => !e.is_deleted && e.trip_id === trip.id && e.approval_status === 'approved'
  );
  const otherExpensesPaise = tripExpenses.reduce((s, e) => s + e.amount_paise, 0);
  const totalExpensesPaise = dieselPaise + otherExpensesPaise;

  const totalFreightPaise = calculateTotalFreight(trip);
  const cashProfitPaise = calculateTripCashProfit(
    totalFreightPaise,
    totalExpensesPaise,
    trip.commission_amount_paise,
    false
  );

  const startMs = new Date(trip.start_date).getTime();
  const endMs = new Date(trip.delivered_at || trip.expected_delivery || todayDate()).getTime();
  const tripDays = Math.max(1, Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24)) || 1);

  const allocatedFixedCostPaise = calculateAllocatedFixedCost({
    monthlyEmiPaise: truck?.emi_amount_paise || 0,
    annualInsurancePaise: 6000000,
    annualPermitTaxPaise: 3600000,
    driverMonthlyFixedSalaryPaise: driver?.pay_type === 'Monthly fixed' ? driver.pay_rate_paise : 0,
    daysInMonth: 30,
    tripDays,
  });

  const netProfitPaise = calculateTripNetProfit(cashProfitPaise, allocatedFixedCostPaise);
  const balanceDuePaise = calculateTripBalanceDue(trip, db.payment_allocations);
  const receivedPaise = Math.max(0, totalFreightPaise - balanceDuePaise);

  return {
    totalFreightPaise,
    dieselPaise,
    otherExpensesPaise,
    totalExpensesPaise,
    cashProfitPaise,
    allocatedFixedCostPaise,
    netProfitPaise,
    receivedPaise,
    balanceDuePaise,
    tripDays,
  };
}

export function addAuditLog(
  db: AppDatabase,
  params: {
    business_id: string;
    user_name: string;
    user_role: UserRole;
    entity: string;
    entity_id: string;
    action: AuditLog['action'];
    summary: string;
    before?: unknown;
    after?: unknown;
  }
): void {
  db.audit_logs.unshift({
    id: newId('aud'),
    business_id: params.business_id,
    user_name: params.user_name,
    user_role: params.user_role,
    entity: params.entity,
    entity_id: params.entity_id,
    action: params.action,
    summary: params.summary,
    before_json: params.before ? JSON.stringify(params.before) : undefined,
    after_json: params.after ? JSON.stringify(params.after) : undefined,
    ts: nowIso(),
  });
}

export function syncAccountEntryForExpense(
  db: AppDatabase,
  params: {
    businessId: string;
    accountId: string;
    date: string;
    amountPaise: number;
    category: string;
    sourceType: AccountEntry['source_type'];
    sourceId: string;
    truckId?: string;
    notes?: string;
  }
): void {
  // Remove existing for idempotency
  db.account_entries = db.account_entries.filter(
    (ae) => !(ae.source_type === params.sourceType && ae.source_id === params.sourceId)
  );
  db.account_entries.push({
    id: newId('ae'),
    business_id: params.businessId,
    account_id: params.accountId,
    entry_date: params.date,
    direction: 'out',
    amount_paise: params.amountPaise,
    category: params.category,
    source_type: params.sourceType,
    source_id: params.sourceId,
    truck_id: params.truckId,
    notes: params.notes,
  });
}

export function appendDriverLedger(
  db: AppDatabase,
  entry: Omit<DriverLedgerEntry, 'id' | 'balance_after_paise'>
): DriverLedgerEntry {
  const newEntry: DriverLedgerEntry = {
    ...entry,
    id: newId('dl'),
    balance_after_paise: 0,
  };
  db.driver_ledger.push(newEntry);
  rebuildDriverLedgerBalances(db, entry.business_id, entry.driver_id);
  return newEntry;
}

export function getComputedBootstrap(db: AppDatabase, businessId: string, role: UserRole) {
  const business = db.businesses.find((b) => b.id === businessId) || db.businesses[0];
  const bid = business.id;

  const trucks = db.trucks.filter((t) => t.business_id === bid && !t.is_deleted);
  const drivers = db.drivers.filter((d) => d.business_id === bid && !d.is_deleted);
  const customers = db.customers.filter((c) => c.business_id === bid && !c.is_deleted);
  const suppliers = db.suppliers.filter((s) => s.business_id === bid && !s.is_deleted);
  const trips = db.trips.filter((t) => t.business_id === bid && !t.is_deleted);
  const fuelEntries = db.fuel_entries.filter((f) => f.business_id === bid && !f.is_deleted);
  const expenses = db.expenses.filter((e) => e.business_id === bid && !e.is_deleted);
  const payments = db.payments.filter((p) => p.business_id === bid && !p.is_deleted);
  const allocations = db.payment_allocations.filter((a) => a.business_id === bid);
  const accounts = db.accounts.filter((a) => a.business_id === bid && !a.is_deleted);
  const accountEntries = db.account_entries.filter((ae) => ae.business_id === bid);
  const documents = db.documents.filter((d) => d.business_id === bid && !d.is_deleted);
  const maintenance = db.maintenance_records.filter((m) => m.business_id === bid && !m.is_deleted);
  const serviceSchedules = db.service_schedules.filter((s) => s.business_id === bid && !s.is_deleted);
  const tyres = db.tyres.filter((t) => t.business_id === bid && !t.is_deleted);
  const bookings = db.bookings.filter((b) => b.business_id === bid && !b.is_deleted);
  const invoices = db.invoices.filter((i) => i.business_id === bid && !i.is_deleted);
  const bilties = db.bilties.filter((b) => b.business_id === bid && !b.is_deleted);
  const challans = db.challans.filter((c) => c.business_id === bid && !c.is_deleted);
  const notifications = db.notifications.filter((n) => n.business_id === bid);
  const gps = db.gps_positions.filter((g) => g.business_id === bid);
  const auditLogs = db.audit_logs.filter((a) => a.business_id === bid);
  const salaries = db.salaries.filter((s) => s.business_id === bid && !s.is_deleted);
  const attendance = db.attendance.filter((a) => a.business_id === bid);
  const driverLedger = db.driver_ledger.filter((dl) => dl.business_id === bid);
  const emptyRuns = db.empty_runs.filter((er) => er.business_id === bid && !er.is_deleted);
  const fastagTxns = db.fastag_transactions.filter((ft) => ft.business_id === bid && !ft.is_deleted);
  const categories = db.expense_categories.filter((c) => c.business_id === bid);
  const staff = db.business_users.filter((bu) => bu.business_id === bid);

  // Enriched trip financials
  const tripFinancials: Record<string, ReturnType<typeof computeTripFinancials>> = {};
  for (const trip of trips) {
    tripFinancials[trip.id] = computeTripFinancials(db, trip);
  }

  // Enriched customer outstanding & ageing
  const customerSummaries: Record<
    string,
    ReturnType<typeof calculateCustomerOutstanding> & {
      ageing: ReturnType<typeof calculateCustomerAgeing>;
    }
  > = {};
  for (const customer of customers) {
    const out = calculateCustomerOutstanding({ customer, trips, payments, allocations });
    const ageing = calculateCustomerAgeing({
      customer,
      trips,
      allocations,
      asOfDate: todayDate(),
    });
    customerSummaries[customer.id] = { ...out, ageing };
  }

  // Enriched driver balances
  const driverBalances: Record<string, number> = {};
  for (const drv of drivers) {
    const entries = driverLedger.filter((e) => e.driver_id === drv.id);
    driverBalances[drv.id] = entries.reduce((sum, e) => sum + e.amount_paise, drv.opening_advance_paise || 0);
  }

  // Enriched supplier payables (opening + credit fuel + credit maintenance + credit expenses - payments out)
  const supplierPayables: Record<string, number> = {};
  for (const sup of suppliers) {
    const creditFuel = fuelEntries
      .filter((f) => f.supplier_id === sup.id && f.payment_mode === 'Credit at pump' && f.approval_status === 'approved')
      .reduce((s, f) => s + f.amount_paise, 0);
    const creditExp = expenses
      .filter((e) => e.supplier_id === sup.id && e.paid_by === 'Credit' && e.approval_status === 'approved')
      .reduce((s, e) => s + e.amount_paise, 0);
    const paidOut = payments
      .filter((p) => p.direction === 'out' && p.party_type === 'supplier' && p.party_id === sup.id)
      .reduce((s, p) => s + p.amount_paise, 0);
    supplierPayables[sup.id] = (sup.opening_balance_paise || 0) + creditFuel + creditExp - paidOut;
  }

  // Account balances
  const accountBalances: Record<string, number> = {};
  for (const acc of accounts) {
    const delta = accountEntries
      .filter((ae) => ae.account_id === acc.id)
      .reduce((s, ae) => s + (ae.direction === 'in' ? ae.amount_paise : -ae.amount_paise), 0);
    accountBalances[acc.id] = acc.opening_balance_paise + delta;
  }

  // Role-based field masking (Part 10: hide freight from driver if configured; mask Aadhaar/bank)
  const safeTrips =
    role === 'driver' && business.hide_freight_from_driver
      ? trips.map((t) => ({ ...t, freight_rate_paise: 0, freight_amount_paise: 0 }))
      : trips;

  const safeDrivers =
    role === 'driver'
      ? drivers.map((d) => ({ ...d, aadhaar_last4: undefined }))
      : drivers;

  return {
    businesses: db.businesses,
    activeBusiness: business,
    users: db.users,
    staff,
    trucks,
    drivers: safeDrivers,
    customers,
    suppliers,
    trips: safeTrips,
    tripStops: db.trip_stops,
    tripStatusLogs: db.trip_status_logs,
    tripFinancials,
    customerSummaries,
    driverBalances,
    supplierPayables,
    accountBalances,
    fuelEntries,
    expenses,
    expenseCategories: categories,
    fastagTransactions: fastagTxns,
    maintenanceRecords: maintenance,
    serviceSchedules,
    tyres,
    payments,
    paymentAllocations: allocations,
    invoices,
    invoiceTrips: db.invoice_trips,
    bilties,
    driverLedger,
    attendance,
    salaries,
    accounts,
    accountEntries,
    documents,
    challans,
    notifications,
    gpsPositions: gps,
    auditLogs,
    bookings,
    emptyRuns,
    depotDiesel: db.depot_diesel[bid] || { purchases: [], issues: [], wastage_litres: 0 },
    spareParts: db.spare_parts[bid] || [],
  };
}

export function isFuelRateAbnormal(db: AppDatabase, truckId: string, ratePaise: number): boolean {
  const prev = db.fuel_entries
    .filter((f) => !f.is_deleted && f.truck_id === truckId)
    .sort((a, b) => b.fuel_date.localeCompare(a.fuel_date))[0];
  if (!prev || prev.rate_paise <= 0) return false;
  const diff = Math.abs(ratePaise - prev.rate_paise) / prev.rate_paise;
  return diff > 0.15;
}

export function verifyFuelOdometer(db: AppDatabase, truckId: string, odometer: number): number {
  const prevEntries = db.fuel_entries.filter((f) => !f.is_deleted && f.truck_id === truckId);
  return prevEntries.reduce((m, e) => Math.max(m, e.odometer), 0);
}
