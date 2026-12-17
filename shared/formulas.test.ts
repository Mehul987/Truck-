import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAllocatedFixedCost,
  calculateBaseFreight,
  calculateCustomerAgeing,
  calculateCustomerOutstanding,
  calculateDieselMileageSeries,
  calculateDriverAdvanceBalance,
  calculateDriverScore,
  calculateEmptyRunPercent,
  calculateSalaryPayable,
  calculateTotalFreight,
  calculateTripBalanceDue,
  calculateTripCashProfit,
  calculateTripNetProfit,
  formatDateDDMMYYYY,
  formatINR,
  rupeesToPaise,
} from './formulas';
import { canPerform } from './permissions';
import type { Customer, FuelEntry, Payment, PaymentAllocation, Trip } from './types';

test('Patel Roadlines (PRD Part 7.3) end-to-end trip calculation', () => {
  // Morbi -> Delhi, tiles, 18 MT, truck GJ36AB4521, driver Ramesh.
  // Freight ₹42,000 fixed, customer advance ₹10,000, cash to driver ₹5,000.
  // Diesel ₹20,500, toll ₹4,200, batta ₹2,400, unloading ₹800 = ₹27,900 expenses.
  // Detention ₹1,000 charged to customer. Damage deduction ₹600.
  const baseFreight = calculateBaseFreight('fixed', rupeesToPaise(42000), 18);
  assert.equal(baseFreight, 4200000);

  const totalFreight = calculateTotalFreight({
    freight_amount_paise: baseFreight,
    extra_charges_json: {
      loading_paise: 0,
      unloading_paise: 0,
      detention_paise: 0,
      other_paise: 0,
    },
    detention_amount_paise: rupeesToPaise(1000),
    shortage_amount_paise: 0,
    damage_amount_paise: rupeesToPaise(600),
  });
  // Final freight = 42,000 + 1,000 - 600 = 42,400
  assert.equal(totalFreight, rupeesToPaise(42400));

  const tripExpenses =
    rupeesToPaise(20500) + // diesel
    rupeesToPaise(4200) +  // toll
    rupeesToPaise(2400) +  // batta
    rupeesToPaise(800);    // unloading
  assert.equal(tripExpenses, rupeesToPaise(27900));

  const cashProfit = calculateTripCashProfit(totalFreight, tripExpenses);
  // Cash profit = 42,400 - 27,900 = 14,500
  assert.equal(cashProfit, rupeesToPaise(14500));

  // Allocated fixed cost over 4-day trip in 30-day month
  const fixedCost = calculateAllocatedFixedCost({
    monthlyEmiPaise: rupeesToPaise(45000),
    annualInsurancePaise: rupeesToPaise(60000),
    annualPermitTaxPaise: rupeesToPaise(36000),
    driverMonthlyFixedSalaryPaise: rupeesToPaise(18000),
    daysInMonth: 30,
    tripDays: 4,
  });
  // (45000 + 5000 + 3000 + 18000) / 30 * 4 = 71000 / 30 * 4 = 9466.67
  assert.equal(fixedCost, 946667);

  const netProfit = calculateTripNetProfit(cashProfit, fixedCost);
  assert.equal(netProfit, rupeesToPaise(14500) - 946667);

  // Customer balance due = 42,400 - 10,000 advance = 32,400
  const allocations: PaymentAllocation[] = [
    {
      id: 'alloc-1',
      business_id: 'biz-1',
      payment_id: 'pay-1',
      target_type: 'trip',
      target_id: 'trip-patel',
      amount_paise: rupeesToPaise(10000),
    },
  ];
  const balanceDue = calculateTripBalanceDue(
    {
      id: 'trip-patel',
      freight_amount_paise: baseFreight,
      extra_charges_json: { loading_paise: 0, unloading_paise: 0, detention_paise: 0, other_paise: 0 },
      detention_amount_paise: rupeesToPaise(1000),
      shortage_amount_paise: 0,
      damage_amount_paise: rupeesToPaise(600),
    } as Trip,
    allocations
  );
  assert.equal(balanceDue, rupeesToPaise(32400));
});

test('Indian currency and DD-MM-YYYY date formatting', () => {
  assert.equal(formatINR(rupeesToPaise(125000)), '₹1,25,000');
  assert.equal(formatINR(rupeesToPaise(-32400)), '-₹32,400');
  assert.equal(formatINR(rupeesToPaise(42400.5), true), '₹42,400.50');
  assert.equal(formatDateDDMMYYYY('2026-12-16'), '16-12-2026');
});

test('Diesel mileage calculation across full-tank and partial fills (Part 9.1)', () => {
  const entries: FuelEntry[] = [
    {
      id: 'f1',
      business_id: 'b1',
      created_at: '',
      updated_at: '',
      created_by: 'u1',
      is_deleted: false,
      sync_version: 1,
      truck_id: 't1',
      fuel_date: '2026-12-01',
      litres: 200,
      rate_paise: 9200,
      amount_paise: 1840000,
      odometer: 10000,
      is_full_tank: true,
      payment_mode: 'Cash',
      paid_by: 'Owner',
      approval_status: 'approved',
    },
    {
      id: 'f2',
      business_id: 'b1',
      created_at: '',
      updated_at: '',
      created_by: 'u1',
      is_deleted: false,
      sync_version: 1,
      truck_id: 't1',
      fuel_date: '2026-12-03',
      litres: 100,
      rate_paise: 9200,
      amount_paise: 920000,
      odometer: 10450,
      is_full_tank: false,
      payment_mode: 'Cash',
      paid_by: 'Owner',
      approval_status: 'approved',
    },
    {
      id: 'f3',
      business_id: 'b1',
      created_at: '',
      updated_at: '',
      created_by: 'u1',
      is_deleted: false,
      sync_version: 1,
      truck_id: 't1',
      fuel_date: '2026-12-05',
      litres: 150,
      rate_paise: 9200,
      amount_paise: 1380000,
      odometer: 11000,
      is_full_tank: true,
      payment_mode: 'Cash',
      paid_by: 'Owner',
      approval_status: 'approved',
    },
  ];
  const res = calculateDieselMileageSeries(entries);
  assert.equal(res[0].computed_mileage, undefined);
  assert.equal(res[1].computed_mileage, undefined);
  // (11000 - 10000) / (100 + 150) = 1000 / 250 = 4.00 km/l
  assert.equal(res[2].computed_mileage, 4);
});

test('Customer outstanding, unallocated advance & ageing buckets', () => {
  const customer = {
    id: 'c1',
    opening_balance_paise: rupeesToPaise(5000),
  } as Customer;
  const trips: Trip[] = [
    {
      id: 't1',
      business_id: 'b1',
      created_at: '',
      updated_at: '',
      created_by: 'u1',
      is_deleted: false,
      sync_version: 1,
      trip_no: 'T-01',
      customer_id: 'c1',
      truck_id: 'trk1',
      driver_id: 'drv1',
      from_place: 'Morbi',
      to_place: 'Delhi',
      distance_km: 1100,
      start_date: '2026-10-01',
      delivered_at: '2026-10-05',
      start_odometer: 1000,
      material: 'Tiles',
      weight_mt: 18,
      freight_type: 'fixed',
      freight_rate_paise: rupeesToPaise(40000),
      freight_qty: 1,
      freight_amount_paise: rupeesToPaise(40000),
      extra_charges_json: { loading_paise: 0, unloading_paise: 0, detention_paise: 0, other_paise: 0 },
      commission_type: 'fixed',
      commission_value: 0,
      commission_amount_paise: 0,
      driver_cash_given_paise: 0,
      driver_batta_per_day_paise: 0,
      shortage_amount_paise: 0,
      damage_amount_paise: 0,
      detention_amount_paise: 0,
      tds_percent: 0,
      status: 'delivered',
      current_stage: 'Delivered',
    },
  ];
  const payments: Payment[] = [
    {
      id: 'p1',
      business_id: 'b1',
      created_at: '',
      updated_at: '',
      created_by: 'u1',
      is_deleted: false,
      sync_version: 1,
      direction: 'in',
      party_type: 'customer',
      party_id: 'c1',
      amount_paise: rupeesToPaise(15000),
      pay_date: '2026-10-06',
      mode: 'UPI',
      account_id: 'acc1',
      tds_amount_paise: 0,
      deduction_amount_paise: 0,
    },
  ];
  const allocations: PaymentAllocation[] = [
    {
      id: 'a1',
      business_id: 'b1',
      payment_id: 'p1',
      target_type: 'trip',
      target_id: 't1',
      amount_paise: rupeesToPaise(10000),
    },
  ];
  const summary = calculateCustomerOutstanding({ customer, trips, payments, allocations });
  // 5000 + 40000 - 10000 allocated - 5000 unallocated = 30000
  assert.equal(summary.unallocatedAdvancePaise, rupeesToPaise(5000));
  assert.equal(summary.outstandingPaise, rupeesToPaise(30000));

  const ageing = calculateCustomerAgeing({
    customer,
    trips,
    allocations,
    asOfDate: '2026-12-16',
  });
  // delivered 2026-10-05 -> 72 days old -> 61-90 bucket, due = 30,000
  assert.equal(ageing.b61_90, rupeesToPaise(30000));
});

test('Driver advance, salary, empty run %, performance score & RBAC matrix', () => {
  const advBal = calculateDriverAdvanceBalance(rupeesToPaise(2000), [
    {
      id: 'dl1',
      business_id: 'b1',
      driver_id: 'd1',
      entry_date: '2026-12-01',
      entry_type: 'advance',
      description: 'Festival advance',
      amount_paise: rupeesToPaise(3000),
      balance_after_paise: rupeesToPaise(5000),
    },
    {
      id: 'dl2',
      business_id: 'b1',
      driver_id: 'd1',
      entry_date: '2026-12-10',
      entry_type: 'recovery',
      description: 'Salary recovery',
      amount_paise: rupeesToPaise(-1500),
      balance_after_paise: rupeesToPaise(3500),
    },
  ]);
  assert.equal(advBal, rupeesToPaise(3500));

  const salary = calculateSalaryPayable({
    payType: 'Monthly fixed',
    payRatePaise: rupeesToPaise(18000),
    payableUnits: 30,
    battaPaise: rupeesToPaise(4800),
    bonusPaise: rupeesToPaise(1000),
    deductionsPaise: rupeesToPaise(500),
    advanceRecoveryPaise: rupeesToPaise(1500),
  });
  assert.equal(salary.grossPaise, rupeesToPaise(23800));
  assert.equal(salary.netPayablePaise, rupeesToPaise(21800));

  assert.equal(calculateEmptyRunPercent(250, 2000), 12.5);
  assert.equal(
    calculateDriverScore({
      actualMileage: 4.2,
      benchmarkMileage: 4.0,
      onTimeRatio: 1,
      cleanTripRatio: 1,
      docDisciplineRatio: 1,
      attendanceRatio: 1,
    }) >= 90,
    true
  );

  // Role permissions (Part 10)
  assert.equal(canPerform('owner', 'trucks', 'delete'), true);
  assert.equal(canPerform('manager', 'trucks', 'delete'), false);
  assert.equal(canPerform('manager', 'accounting', 'view'), false);
  assert.equal(canPerform('accountant', 'accounting', 'edit'), true);
  assert.equal(canPerform('driver', 'freight_amount', 'view'), false);
  assert.equal(canPerform('driver', 'diesel', 'add'), true);
});
