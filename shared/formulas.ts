import type {
  Customer,
  Driver,
  DriverLedgerEntry,
  Expense,
  FuelEntry,
  Payment,
  PaymentAllocation,
  Trip,
  Truck,
} from './types';

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/**
 * Formats integer paise in Indian rupee comma format: ₹1,25,000 or ₹1,25,000.50
 */
export function formatINR(paise: number, showDecimals = false): string {
  const safe = Number.isFinite(paise) ? paise : 0;
  const negative = safe < 0;
  const absRupees = Math.abs(safe) / 100;
  const formatted = absRupees.toLocaleString('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${negative ? '-' : ''}₹${formatted}`;
}

/**
 * Formats YYYY-MM-DD or ISO timestamp as DD-MM-YYYY per PRD Global UI Rule 3.0
 */
export function formatDateDDMMYYYY(dateInput?: string | null): string {
  if (!dateInput) return '—';
  const datePart = dateInput.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return dateInput;
  const [y, m, d] = parts;
  return `${d}-${m}-${y}`;
}

/**
 * PRD Part 9.1:
 * Freight (per MT) = Rate × weight (MT)
 * Freight (per km) = Rate × distance (km)
 * Fixed = freightAmount
 */
export function calculateBaseFreight(
  freightType: 'fixed' | 'per_mt' | 'per_km',
  ratePaise: number,
  qty: number
): number {
  if (freightType === 'fixed') return Math.round(ratePaise);
  return Math.round(ratePaise * qty);
}

/**
 * PRD Part 9.1:
 * Total freight = Freight amount + extra charges − shortage − damage + detention
 * Note: extra_charges_json includes loading, unloading, detention, other;
 * we ensure detention is counted once (if detention_amount_paise is updated at POD, use max or explicit field).
 */
export function calculateTotalFreight(trip: Pick<
  Trip,
  | 'freight_amount_paise'
  | 'extra_charges_json'
  | 'shortage_amount_paise'
  | 'damage_amount_paise'
  | 'detention_amount_paise'
>): number {
  const extras =
    (trip.extra_charges_json?.loading_paise || 0) +
    (trip.extra_charges_json?.unloading_paise || 0) +
    (trip.extra_charges_json?.other_paise || 0);
  const detention = Math.max(
    trip.detention_amount_paise || 0,
    trip.extra_charges_json?.detention_paise || 0
  );
  return (
    (trip.freight_amount_paise || 0) +
    extras +
    detention -
    (trip.shortage_amount_paise || 0) -
    (trip.damage_amount_paise || 0)
  );
}

/**
 * PRD Part 9.1:
 * Trip cash profit = Total freight − trip expenses (diesel + toll + batta + loading/unloading + commission + other trip costs)
 */
export function calculateTripCashProfit(
  totalFreightPaise: number,
  tripExpensesPaise: number,
  commissionPaise = 0,
  commissionAlreadyInExpenses = false
): number {
  const comm = commissionAlreadyInExpenses ? 0 : commissionPaise;
  return totalFreightPaise - tripExpensesPaise - comm;
}

/**
 * PRD Part 9.1:
 * Allocated fixed cost = (Monthly EMI + insurance/12 + permit and tax/12 + driver fixed salary) ÷ days in month × trip days
 */
export function calculateAllocatedFixedCost(params: {
  monthlyEmiPaise: number;
  annualInsurancePaise: number;
  annualPermitTaxPaise: number;
  driverMonthlyFixedSalaryPaise: number;
  daysInMonth: number;
  tripDays: number;
}): number {
  const monthlyPool =
    params.monthlyEmiPaise +
    Math.round(params.annualInsurancePaise / 12) +
    Math.round(params.annualPermitTaxPaise / 12) +
    params.driverMonthlyFixedSalaryPaise;
  const days = Math.max(1, params.daysInMonth);
  return Math.round((monthlyPool / days) * Math.max(1, params.tripDays));
}

export function calculateTripNetProfit(
  cashProfitPaise: number,
  allocatedFixedCostPaise: number
): number {
  return cashProfitPaise - allocatedFixedCostPaise;
}

/**
 * PRD Part 9.1:
 * Diesel mileage (km/l): Between two consecutive full-tank fills:
 * (odometer now − odometer at last full fill) ÷ litres filled since the last full fill, including partial fills
 */
export function calculateDieselMileageSeries(entries: FuelEntry[]): Array<FuelEntry & { computed_mileage?: number }> {
  const sorted = [...entries]
    .filter((e) => !e.is_deleted)
    .sort((a, b) => a.odometer - b.odometer || a.fuel_date.localeCompare(b.fuel_date));

  let lastFullOdometer: number | null = null;
  let litresSinceLastFull = 0;

  return sorted.map((entry) => {
    if (lastFullOdometer === null) {
      if (entry.is_full_tank) {
        lastFullOdometer = entry.odometer;
        litresSinceLastFull = 0;
      }
      return { ...entry, computed_mileage: undefined };
    }

    litresSinceLastFull += entry.litres;
    if (entry.is_full_tank && entry.odometer > lastFullOdometer && litresSinceLastFull > 0) {
      const mileage = Number(((entry.odometer - lastFullOdometer) / litresSinceLastFull).toFixed(2));
      lastFullOdometer = entry.odometer;
      litresSinceLastFull = 0;
      return { ...entry, computed_mileage: mileage };
    }

    return { ...entry, computed_mileage: undefined };
  });
}

/**
 * PRD Part 9.1:
 * Customer outstanding = Opening balance + sum(freight billed) − sum(payment allocations) − sum(deductions) − unallocated advance
 */
export function calculateCustomerOutstanding(params: {
  customer: Customer;
  trips: Trip[];
  payments: Payment[];
  allocations: PaymentAllocation[];
}): {
  totalBilledPaise: number;
  totalAllocatedPaise: number;
  totalDeductionsPaise: number;
  unallocatedAdvancePaise: number;
  outstandingPaise: number;
} {
  const customerTrips = params.trips.filter(
    (t) => !t.is_deleted && t.customer_id === params.customer.id && t.status !== 'cancelled'
  );
  const tripIds = new Set(customerTrips.map((t) => t.id));
  const totalBilledPaise = customerTrips.reduce((sum, t) => sum + calculateTotalFreight(t), 0);

  const customerPayments = params.payments.filter(
    (p) =>
      !p.is_deleted &&
      p.direction === 'in' &&
      p.party_type === 'customer' &&
      p.party_id === params.customer.id &&
      p.cheque_status !== 'Bounced'
  );
  const paymentIds = new Set(customerPayments.map((p) => p.id));

  const allocatedToTrips = params.allocations
    .filter((a) => paymentIds.has(a.payment_id) && a.target_type === 'trip' && tripIds.has(a.target_id))
    .reduce((sum, a) => sum + a.amount_paise, 0);

  const allAllocatedFromPayments = params.allocations
    .filter((a) => paymentIds.has(a.payment_id))
    .reduce((sum, a) => sum + a.amount_paise, 0);

  const totalPaidWithTds = customerPayments.reduce(
    (sum, p) => sum + p.amount_paise + (p.tds_amount_paise || 0) + (p.deduction_amount_paise || 0),
    0
  );

  const unallocatedAdvancePaise = Math.max(0, totalPaidWithTds - allAllocatedFromPayments);
  const totalDeductionsPaise = customerPayments.reduce(
    (sum, p) => sum + (p.tds_amount_paise || 0) + (p.deduction_amount_paise || 0),
    0
  );

  const outstandingPaise =
    (params.customer.opening_balance_paise || 0) +
    totalBilledPaise -
    allocatedToTrips -
    unallocatedAdvancePaise;

  return {
    totalBilledPaise,
    totalAllocatedPaise: allocatedToTrips,
    totalDeductionsPaise,
    unallocatedAdvancePaise,
    outstandingPaise,
  };
}

/**
 * Trip balance due = Total freight - sum(allocations pointing to trip)
 */
export function calculateTripBalanceDue(trip: Trip, allocations: PaymentAllocation[]): number {
  const totalFreight = calculateTotalFreight(trip);
  const received = allocations
    .filter((a) => a.target_type === 'trip' && a.target_id === trip.id)
    .reduce((s, a) => s + a.amount_paise, 0);
  return Math.max(0, totalFreight - received);
}

/**
 * Customer ageing buckets: 0-30, 31-60, 61-90, 90+ days
 */
export function calculateCustomerAgeing(params: {
  customer: Customer;
  trips: Trip[];
  allocations: PaymentAllocation[];
  asOfDate: string;
}): { b0_30: number; b31_60: number; b61_90: number; b90_plus: number; total: number } {
  const asOfMs = new Date(params.asOfDate).getTime();
  let b0_30 = 0;
  let b31_60 = 0;
  let b61_90 = 0;
  let b90_plus = 0;

  const customerTrips = params.trips.filter(
    (t) => !t.is_deleted && t.customer_id === params.customer.id && t.status !== 'cancelled'
  );

  for (const trip of customerTrips) {
    const due = calculateTripBalanceDue(trip, params.allocations);
    if (due <= 0) continue;
    const refDate = trip.delivered_at || trip.start_date;
    const ageDays = Math.max(0, Math.floor((asOfMs - new Date(refDate).getTime()) / (1000 * 60 * 60 * 24)));
    if (ageDays <= 30) b0_30 += due;
    else if (ageDays <= 60) b31_60 += due;
    else if (ageDays <= 90) b61_90 += due;
    else b90_plus += due;
  }

  return {
    b0_30,
    b31_60,
    b61_90,
    b90_plus,
    total: b0_30 + b31_60 + b61_90 + b90_plus,
  };
}

/**
 * PRD Part 9.1:
 * Driver advance balance = Opening advance + advances given − recoveries
 */
export function calculateDriverAdvanceBalance(
  openingAdvancePaise: number,
  ledgerEntries: DriverLedgerEntry[]
): number {
  return ledgerEntries.reduce((acc, entry) => acc + entry.amount_paise, openingAdvancePaise);
}

/**
 * PRD Part 9.1:
 * Salary payable = (Pay rate × payable days or trips or km) + batta + bonus − deductions − advance recovery
 */
export function calculateSalaryPayable(params: {
  payType: Driver['pay_type'];
  payRatePaise: number;
  payableUnits: number; // days present, trips count, or km run
  battaPaise: number;
  bonusPaise: number;
  deductionsPaise: number;
  advanceRecoveryPaise: number;
}): { grossPaise: number; netPayablePaise: number } {
  const base =
    params.payType === 'Monthly fixed'
      ? Math.round((params.payRatePaise / 30) * Math.min(30, params.payableUnits))
      : Math.round(params.payRatePaise * params.payableUnits);
  const grossPaise = base + params.battaPaise + params.bonusPaise;
  const netPayablePaise = grossPaise - params.deductionsPaise - params.advanceRecoveryPaise;
  return { grossPaise, netPayablePaise };
}

/**
 * PRD Part 9.1:
 * Empty-run % = Empty km ÷ total km × 100
 */
export function calculateEmptyRunPercent(emptyKm: number, totalKm: number): number {
  if (totalKm <= 0) return 0;
  return Number(((emptyKm / totalKm) * 100).toFixed(1));
}

/**
 * PRD Part 9.1:
 * Driver mileage variance = (Actual mileage − benchmark) ÷ benchmark × 100
 */
export function calculateMileageVariance(actualMileage: number, benchmarkMileage: number): number {
  if (benchmarkMileage <= 0) return 0;
  return Number((((actualMileage - benchmarkMileage) / benchmarkMileage) * 100).toFixed(1));
}

/**
 * PRD S-33 Driver Performance Score (0-100):
 * mileage vs benchmark (40%), on-time delivery (20%), shortage/damage (20%), document discipline (10%), attendance (10%)
 */
export function calculateDriverScore(params: {
  actualMileage: number;
  benchmarkMileage: number;
  onTimeRatio: number; // 0..1
  cleanTripRatio: number; // 0..1 (trips without shortage/damage)
  docDisciplineRatio: number; // 0..1
  attendanceRatio: number; // 0..1
}): number {
  const mileageRatio =
    params.benchmarkMileage > 0 ? Math.min(1.1, params.actualMileage / params.benchmarkMileage) : 1;
  const mileageScore = Math.min(40, Math.max(0, mileageRatio * 36));
  const onTimeScore = Math.min(20, Math.max(0, params.onTimeRatio * 20));
  const cleanScore = Math.min(20, Math.max(0, params.cleanTripRatio * 20));
  const docScore = Math.min(10, Math.max(0, params.docDisciplineRatio * 10));
  const attScore = Math.min(10, Math.max(0, params.attendanceRatio * 10));
  return Math.round(mileageScore + onTimeScore + cleanScore + docScore + attScore);
}

/**
 * PRD Part 9.1:
 * Truck-wise profit (month) = Sum of freight of the truck's trips closed in month − sum of expenses linked to truck − allocated fixed cost
 */
export function calculateTruckMonthlyProfit(params: {
  truck: Truck;
  closedTripsInMonth: Trip[];
  truckExpensesInMonth: Expense[];
  allocatedFixedCostPaise: number;
}): { incomePaise: number; expensesPaise: number; cashProfitPaise: number; netProfitPaise: number } {
  const incomePaise = params.closedTripsInMonth.reduce((s, t) => s + calculateTotalFreight(t), 0);
  const expensesPaise = params.truckExpensesInMonth
    .filter((e) => !e.is_deleted && e.approval_status === 'approved')
    .reduce((s, e) => s + e.amount_paise, 0);
  const cashProfitPaise = incomePaise - expensesPaise;
  const netProfitPaise = cashProfitPaise - params.allocatedFixedCostPaise;
  return { incomePaise, expensesPaise, cashProfitPaise, netProfitPaise };
}
