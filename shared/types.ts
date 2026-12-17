export type LanguageCode = 'en' | 'hi' | 'gu';
export type UserRole = 'owner' | 'manager' | 'accountant' | 'driver';

export type TruckStatus = 'on_trip' | 'available' | 'in_workshop' | 'inactive' | 'booked';
export type DriverStatus = 'active' | 'on_trip' | 'on_leave' | 'left' | 'booked';
export type TripStatus = 'booked' | 'running' | 'delivered' | 'closed' | 'cancelled';
export type TripStage = 'Loading' | 'Loaded' | 'In Transit' | 'Reached' | 'Unloading' | 'Delivered';
export type FreightType = 'fixed' | 'per_mt' | 'per_km';
export type PaymentMode = 'Cash' | 'UPI' | 'Bank transfer' | 'Cheque' | 'NEFT/RTGS' | 'Credit at pump' | 'Fuel card';
export type ApprovalStatus = 'approved' | 'pending' | 'rejected';

export interface BaseEntity {
  id: string;
  business_id: string;
  created_at: string;
  updated_at: string;
  created_by: string;
  is_deleted: boolean;
  sync_version: number;
}

export interface User {
  id: string;
  mobile: string;
  name: string;
  email?: string;
  language: LanguageCode;
  pin_hash?: string;
  last_login: string;
  biometric_enabled?: boolean;
}

export interface Business {
  id: string;
  owner_user_id: string;
  name: string;
  type: 'Owner-operator' | 'Fleet owner' | 'Transport agent' | 'Commission agent';
  city?: string;
  state?: string;
  gstin?: string;
  pan?: string;
  address?: string;
  logo_url?: string;
  bilty_prefix: string;
  bilty_next_no: number;
  bilty_terms?: string;
  bank_details?: string;
  fy_start_month: number;
  plan_id: 'starter' | 'growth' | 'enterprise';
  commission_as_expense: boolean;
  hide_freight_from_driver: boolean;
  hide_profit_from_manager: boolean;
  created_at: string;
}

export interface BusinessUser {
  id: string;
  business_id: string;
  user_id: string;
  name: string;
  mobile: string;
  role: UserRole;
  permissions_json: Record<string, Record<string, boolean>>;
  truck_access_json: string[] | 'all';
  status: 'active' | 'inactive';
}

export interface Truck extends BaseEntity {
  reg_no: string;
  nickname?: string;
  make: string;
  model: string;
  year: number;
  body_type: 'Open body' | 'Container' | 'Tipper' | 'Trailer' | 'Tanker' | 'Mini truck';
  capacity_mt: number;
  axles: number;
  fuel_type: 'Diesel' | 'CNG' | 'EV';
  ownership: 'Own' | 'Attached' | 'Leased';
  purchase_date?: string;
  purchase_price_paise: number;
  emi_amount_paise: number;
  emi_day?: number;
  financer?: string;
  opening_odometer: number;
  current_odometer: number;
  benchmark_mileage: number;
  tank_capacity: number;
  fastag_id?: string;
  gps_device_id?: string;
  default_driver_id?: string;
  status: TruckStatus;
  photo_url?: string;
  attached_owner_name?: string;
  attached_monthly_fixed_paise?: number;
  attached_commission_pct?: number;
  notes?: string;
}

export interface Driver extends BaseEntity {
  user_id?: string | null;
  name: string;
  mobile: string;
  alt_mobile?: string;
  dob?: string;
  address?: string;
  city?: string;
  state?: string;
  aadhaar_last4?: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  licence_no: string;
  licence_class: 'LMV' | 'HMV' | 'HGMV' | 'HPMV';
  licence_issue_date?: string;
  licence_expiry: string;
  badge_number?: string;
  joining_date: string;
  pay_type: 'Monthly fixed' | 'Per trip' | 'Per km' | 'Daily';
  pay_rate_paise: number;
  batta_per_day_paise: number;
  opening_advance_paise: number;
  bank_upi?: string;
  assigned_truck_id?: string;
  status: DriverStatus;
  photo_url?: string;
}

export interface TruckDriverAssignment {
  id: string;
  business_id: string;
  truck_id: string;
  driver_id: string;
  from_date: string;
  to_date?: string;
  note?: string;
}

export interface CustomerRate {
  id: string;
  from_place: string;
  to_place: string;
  freight_type: FreightType;
  rate_paise: number;
}

export interface Customer extends BaseEntity {
  name: string;
  company?: string;
  type: 'Factory' | 'Trader' | 'Transporter' | 'Agent' | 'Individual';
  mobile: string;
  alt_contact?: string;
  email?: string;
  address?: string;
  city: string;
  state: string;
  gstin?: string;
  pan?: string;
  credit_days: number;
  credit_limit_paise: number;
  opening_balance_paise: number; // positive = customer owes business; negative = advance
  default_rate_notes?: string;
  rate_cards?: CustomerRate[];
  last_reminder_date?: string;
}

export interface Supplier extends BaseEntity {
  name: string;
  category: 'Fuel pump' | 'Garage' | 'Tyre shop' | 'Spare parts' | 'Agent/Broker' | 'Other';
  mobile?: string;
  city: string;
  state?: string;
  gstin?: string;
  credit_days: number;
  opening_balance_paise: number; // positive = business owes supplier
  bank_upi?: string;
  avg_diesel_rate_paise?: number;
}

export interface Booking extends BaseEntity {
  customer_id: string;
  from_place: string;
  to_place: string;
  material: string;
  weight_mt: number;
  truck_type: string;
  pickup_date: string;
  quoted_freight_paise: number;
  status: 'enquiry' | 'confirmed' | 'assigned' | 'cancelled' | 'converted';
  assigned_truck_id?: string;
  converted_trip_id?: string;
  notes?: string;
}

export interface TripStop {
  id: string;
  trip_id: string;
  seq: number;
  place: string;
  drop_qty?: number;
}

export interface TripStatusLog {
  id: string;
  trip_id: string;
  status: TripStage | string;
  lat?: number;
  lng?: number;
  photo_url?: string;
  note?: string;
  logged_at: string;
  logged_by: string;
}

export interface ExtraCharges {
  loading_paise: number;
  unloading_paise: number;
  detention_paise: number;
  other_paise: number;
}

export interface Trip extends BaseEntity {
  trip_no: string;
  booking_id?: string;
  customer_id: string;
  truck_id: string;
  driver_id: string;
  helper_name?: string;
  from_place: string;
  to_place: string;
  distance_km: number;
  start_date: string;
  expected_delivery?: string;
  delivered_at?: string;
  closed_at?: string;
  start_odometer: number;
  end_odometer?: number;
  material: string;
  weight_mt: number;
  packages?: number;
  consignor_name?: string;
  consignor_phone?: string;
  consignee_name?: string;
  consignee_phone?: string;
  eway_bill_no?: string;
  goods_value_paise?: number;
  freight_type: FreightType;
  freight_rate_paise: number;
  freight_qty: number;
  freight_amount_paise: number; // base freight = rate * qty or fixed
  extra_charges_json: ExtraCharges;
  commission_type: 'percent' | 'fixed';
  commission_value: number; // percent or paise
  commission_amount_paise: number;
  agent_id?: string;
  agent_name?: string;
  driver_cash_given_paise: number;
  driver_batta_per_day_paise: number;
  shortage_qty?: number;
  shortage_amount_paise: number;
  damage_qty?: number;
  damage_amount_paise: number;
  detention_days?: number;
  detention_amount_paise: number;
  tds_percent: number;
  status: TripStatus;
  current_stage: TripStage;
  is_delayed?: boolean;
  delay_reason?: string;
  parent_trip_id?: string;
  pod_url?: string;
  pod_receiver_name?: string;
  pod_receiver_phone?: string;
  closing_remarks?: string;
  notes?: string;
}

export interface FuelEntry extends BaseEntity {
  truck_id: string;
  trip_id?: string;
  driver_id?: string;
  supplier_id?: string;
  fuel_date: string;
  litres: number;
  rate_paise: number;
  amount_paise: number;
  odometer: number;
  is_full_tank: boolean;
  payment_mode: PaymentMode;
  paid_by: 'Owner' | 'Driver cash';
  slip_url?: string;
  approval_status: ApprovalStatus;
  rejection_reason?: string;
  mileage_calc?: number; // km/l computed when full tank
  notes?: string;
}

export interface ExpenseCategory {
  id: string;
  business_id: string;
  name: string;
  scope: 'trip' | 'truck' | 'business';
  is_system: boolean;
  hidden?: boolean;
}

export interface Expense extends BaseEntity {
  scope: 'trip' | 'truck' | 'business';
  category_id: string;
  category_name: string;
  truck_id?: string;
  trip_id?: string;
  driver_id?: string;
  supplier_id?: string;
  exp_date: string;
  amount_paise: number;
  payment_mode: PaymentMode;
  paid_by: 'Owner' | 'Driver' | 'Credit';
  bill_url?: string;
  source: 'manual' | 'fastag' | 'maintenance' | 'salary' | 'document' | 'challan';
  source_ref_id?: string;
  approval_status: ApprovalStatus;
  rejection_reason?: string;
  notes?: string;
}

export interface FastagTransaction extends BaseEntity {
  truck_id: string;
  vehicle_no: string;
  txn_id: string;
  txn_time: string;
  plaza: string;
  amount_paise: number;
  matched_trip_id?: string;
  expense_id?: string;
  status: 'matched' | 'unmatched' | 'imported';
}

export interface MaintenancePart {
  part: string;
  qty: number;
  rate_paise: number;
}

export interface MaintenanceRecord extends BaseEntity {
  truck_id: string;
  type: 'Regular service' | 'Engine' | 'Gearbox' | 'Clutch' | 'Brake' | 'Electrical' | 'Body work' | 'Battery' | 'Breakdown' | 'Other';
  service_date: string;
  odometer: number;
  supplier_id?: string;
  parts_json: MaintenancePart[];
  labour_amount_paise: number;
  total_amount_paise: number;
  payment_status: 'Paid' | 'Credit';
  bill_url?: string;
  next_due_km?: number;
  next_due_date?: string;
  workshop_from?: string;
  workshop_to?: string;
  expense_id?: string;
  notes?: string;
}

export interface ServiceSchedule extends BaseEntity {
  truck_id: string;
  item: string;
  interval_km: number;
  interval_days: number;
  last_done_km: number;
  last_done_date: string;
}

export interface Tyre extends BaseEntity {
  truck_id: string;
  serial_no: string;
  brand: string;
  size: string;
  condition: 'New' | 'Retread';
  position: string;
  fitted_date: string;
  fitted_odometer: number;
  cost_paise: number;
  retread_count: number;
  status: 'Running' | 'Spare' | 'Retreading' | 'Scrapped';
  supplier_id?: string;
}

export interface Payment extends BaseEntity {
  direction: 'in' | 'out';
  party_type: 'customer' | 'supplier' | 'driver' | 'staff' | 'agent';
  party_id: string;
  amount_paise: number;
  pay_date: string;
  mode: PaymentMode;
  reference?: string;
  account_id: string;
  tds_amount_paise: number;
  deduction_amount_paise: number;
  deduction_reason?: string;
  cheque_status?: 'Received' | 'Deposited' | 'Cleared' | 'Bounced';
  cheque_bounce_charge_paise?: number;
  notes?: string;
}

export interface PaymentAllocation {
  id: string;
  business_id: string;
  payment_id: string;
  target_type: 'trip' | 'invoice' | 'fuel_entry' | 'expense' | 'maintenance';
  target_id: string;
  amount_paise: number;
}

export interface Invoice extends BaseEntity {
  invoice_no: string;
  customer_id: string;
  invoice_date: string;
  due_date: string;
  gst_mode: '5%' | '12%' | 'RCM' | 'None';
  subtotal_paise: number;
  gst_amount_paise: number;
  total_paise: number;
  status: 'unpaid' | 'partial' | 'paid' | 'cancelled';
  terms?: string;
}

export interface InvoiceTrip {
  id: string;
  invoice_id: string;
  trip_id: string;
  amount_paise: number;
}

export interface Bilty extends BaseEntity {
  trip_id: string;
  lr_no: string;
  freight_terms: 'Freight paid' | 'To pay' | 'To be billed';
  gst_payer: 'Consignor' | 'Consignee' | 'Transporter (RCM)';
  insurance_company?: string;
  insurance_policy?: string;
  remarks?: string;
  tracking_token: string;
  issued_at: string;
}

export interface DriverLedgerEntry {
  id: string;
  business_id: string;
  driver_id: string;
  entry_date: string;
  entry_type: 'advance' | 'trip_cash' | 'salary' | 'recovery' | 'fine' | 'batta' | 'expense_by_driver';
  description: string;
  amount_paise: number; // positive = driver owes / received cash; negative = recovered / earned / spent on trip
  trip_id?: string;
  payment_id?: string;
  balance_after_paise: number;
}

export interface AttendanceRecord {
  id: string;
  business_id: string;
  person_type: 'driver' | 'staff';
  person_id: string;
  att_date: string;
  status: 'present' | 'absent' | 'half' | 'on_trip';
}

export interface SalaryRecord extends BaseEntity {
  person_type: 'driver' | 'staff';
  person_id: string;
  month: string; // YYYY-MM
  gross_paise: number;
  batta_paise: number;
  bonus_paise: number;
  deductions_paise: number;
  advance_recovery_paise: number;
  net_payable_paise: number;
  paid_amount_paise: number;
  status: 'unpaid' | 'partial' | 'paid';
  notes?: string;
}

export interface Account extends BaseEntity {
  name: string;
  bank_name?: string;
  type: 'cash' | 'bank';
  opening_balance_paise: number;
}

export interface AccountEntry {
  id: string;
  business_id: string;
  account_id: string;
  entry_date: string;
  direction: 'in' | 'out';
  amount_paise: number;
  category: string;
  source_type: 'payment' | 'expense' | 'manual' | 'transfer';
  source_id: string;
  is_transfer?: boolean;
  truck_id?: string;
  party_name?: string;
  notes?: string;
}

export interface DocumentRecord extends BaseEntity {
  owner_type: 'truck' | 'driver' | 'business' | 'trip';
  owner_id: string;
  doc_type: string;
  doc_no: string;
  issue_date?: string;
  expiry_date: string;
  file_url?: string;
  version: number;
  renewal_cost_paise: number;
  reminder_days: number[];
}

export interface ChallanRecord extends BaseEntity {
  truck_id: string;
  driver_id?: string;
  challan_no: string;
  challan_date: string;
  amount_paise: number;
  status: 'Pending' | 'Paid' | 'Disputed';
  borne_by: 'Owner' | 'Driver';
  reason?: string;
}

export interface NotificationRecord {
  id: string;
  business_id: string;
  user_id?: string;
  type: 'document_expiry' | 'service_due' | 'payment_due' | 'low_mileage' | 'trip_delay' | 'approval' | 'activity';
  category: 'alert' | 'reminder' | 'activity';
  title: string;
  body: string;
  ref_type: string;
  ref_id: string;
  is_read: boolean;
  created_at: string;
}

export interface GPSPosition {
  id: string;
  business_id: string;
  truck_id: string;
  lat: number;
  lng: number;
  speed: number;
  address: string;
  status: 'moving' | 'idle' | 'stopped' | 'offline';
  ts: string;
}

export interface AuditLog {
  id: string;
  business_id: string;
  user_name: string;
  user_role: UserRole;
  entity: string;
  entity_id: string;
  action: 'create' | 'edit' | 'delete' | 'approve' | 'reject';
  summary: string;
  before_json?: string;
  after_json?: string;
  ts: string;
}

export interface EmptyRunLog extends BaseEntity {
  truck_id: string;
  from_place: string;
  to_place: string;
  empty_km: number;
  reason: string;
  estimated_fuel_cost_paise: number;
  run_date: string;
}

export interface DepotDieselStock {
  purchases: Array<{ id: string; date: string; litres: number; rate_paise: number; supplier_id?: string; amount_paise: number }>;
  issues: Array<{ id: string; date: string; truck_id: string; litres: number; odometer: number }>;
  wastage_litres: number;
}

export interface SparePartItem {
  id: string;
  name: string;
  qty: number;
  min_qty: number;
  rate_paise: number;
}

export interface AppDatabase {
  users: User[];
  businesses: Business[];
  business_users: BusinessUser[];
  trucks: Truck[];
  drivers: Driver[];
  truck_driver_assignments: TruckDriverAssignment[];
  customers: Customer[];
  suppliers: Supplier[];
  bookings: Booking[];
  trips: Trip[];
  trip_stops: TripStop[];
  trip_status_logs: TripStatusLog[];
  fuel_entries: FuelEntry[];
  expense_categories: ExpenseCategory[];
  expenses: Expense[];
  fastag_transactions: FastagTransaction[];
  maintenance_records: MaintenanceRecord[];
  service_schedules: ServiceSchedule[];
  tyres: Tyre[];
  payments: Payment[];
  payment_allocations: PaymentAllocation[];
  invoices: Invoice[];
  invoice_trips: InvoiceTrip[];
  bilties: Bilty[];
  driver_ledger: DriverLedgerEntry[];
  attendance: AttendanceRecord[];
  salaries: SalaryRecord[];
  accounts: Account[];
  account_entries: AccountEntry[];
  documents: DocumentRecord[];
  challans: ChallanRecord[];
  notifications: NotificationRecord[];
  gps_positions: GPSPosition[];
  audit_logs: AuditLog[];
  empty_runs: EmptyRunLog[];
  depot_diesel: Record<string, DepotDieselStock>;
  spare_parts: Record<string, SparePartItem[]>;
}
