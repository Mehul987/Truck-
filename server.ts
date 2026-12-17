import express, { type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  calculateBaseFreight,
  calculateTotalFreight,
  rupeesToPaise,
} from './shared/formulas';
import { canPerform, type ActionKey, type ModuleKey } from './shared/permissions';
import type {
  Bilty,
  Driver,
  Expense,
  FuelEntry,
  Invoice,
  MaintenanceRecord,
  Payment,
  Trip,
  Truck,
  UserRole,
} from './shared/types';
import { loadDb, saveDb } from './server/db';
import {
  addAuditLog,
  appendDriverLedger,
  computeTripFinancials,
  getComputedBootstrap,
  newId,
  nowIso,
  rebuildDriverLedgerBalances,
  recomputeTruckFuelMileage,
  syncAccountEntryForExpense,
  todayDate,
  verifyFuelOdometer,
} from './server/engine';

const PORT = Number(process.env.PORT) || 3000;

function getRequestContext(req: Request) {
  const role = (req.header('x-user-role') as UserRole) || 'owner';
  const businessId = req.header('x-business-id') || (req.query.businessId as string) || 'biz-patel-roadlines';
  const userName = req.header('x-user-name') || 'Harishbhai Patel';
  return { role, businessId, userName };
}

function requirePerm(req: Request, res: Response, module: ModuleKey, action: ActionKey): boolean {
  const { role } = getRequestContext(req);
  if (!canPerform(role, module, action)) {
    res.status(403).json({
      error: `Access denied: ${role} cannot ${action} in ${module}`,
    });
    return false;
  }
  return true;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, time: nowIso() });
  });

  // Bootstrap full state for active business
  app.get('/api/bootstrap', (req, res) => {
    const db = loadDb();
    const { role, businessId } = getRequestContext(req);
    const data = getComputedBootstrap(db, businessId, role);
    res.json(data);
  });

  // Auth & Onboarding (S-03 to S-07)
  app.post('/api/auth/otp-request', (req, res) => {
    const { mobile } = req.body || {};
    if (!mobile || !/^[6-9]\d{9}$/.test(String(mobile))) {
      return res.status(400).json({ error: 'Sahi mobile number daalein' });
    }
    const db = loadDb();
    const existing = db.users.find((u) => u.mobile === String(mobile));
    res.json({
      sent: true,
      demoOtp: '123456',
      existingUser: Boolean(existing),
      user: existing || null,
    });
  });

  app.post('/api/auth/verify', (req, res) => {
    const { mobile, otp } = req.body || {};
    if (String(otp) !== '123456') {
      return res.status(400).json({ error: 'Galat OTP. Kripya 123456 daalein (demo).' });
    }
    const db = loadDb();
    const user = db.users.find((u) => u.mobile === String(mobile));
    const driverMatch = db.drivers.find((d) => d.mobile === String(mobile) && !d.is_deleted);
    if (!user && driverMatch) {
      return res.json({
        verified: true,
        isNew: false,
        role: 'driver',
        user: {
          id: driverMatch.user_id || newId('usr'),
          mobile: driverMatch.mobile,
          name: driverMatch.name,
          language: 'hi',
          last_login: nowIso(),
        },
        driverId: driverMatch.id,
        businessId: driverMatch.business_id,
      });
    }
    if (!user) {
      return res.json({ verified: true, isNew: true });
    }
    const staffEntry = db.business_users.find((bu) => bu.user_id === user.id && bu.status === 'active');
    user.last_login = nowIso();
    saveDb(db);
    res.json({
      verified: true,
      isNew: false,
      user,
      role: staffEntry?.role || 'owner',
      businessId: staffEntry?.business_id || db.businesses[0].id,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const { fullName, businessName, city, state, email, mobile, businessType, gstin, pan, address, biltyPrefix, pin } =
      req.body || {};
    if (!fullName || String(fullName).trim().length < 2 || !businessName || !city || !state) {
      return res.status(400).json({ error: 'Full name, business name, city and state are required' });
    }
    const db = loadDb();
    const userId = newId('usr');
    const bizId = newId('biz');
    const newUser = {
      id: userId,
      mobile: String(mobile || '9800000000'),
      name: String(fullName).trim(),
      email: email ? String(email).trim() : undefined,
      language: 'en' as const,
      pin_hash: pin ? String(pin) : '1234',
      last_login: nowIso(),
    };
    db.users.push(newUser);
    const newBiz = {
      id: bizId,
      owner_user_id: userId,
      name: String(businessName).trim(),
      type: (businessType || 'Fleet owner') as any,
      city: String(city),
      state: String(state),
      gstin: gstin ? String(gstin).toUpperCase() : undefined,
      pan: pan ? String(pan).toUpperCase() : undefined,
      address: address ? String(address) : undefined,
      bilty_prefix: String(biltyPrefix || 'TK').toUpperCase(),
      bilty_next_no: 1001,
      fy_start_month: 4,
      plan_id: 'starter' as const,
      commission_as_expense: true,
      hide_freight_from_driver: true,
      hide_profit_from_manager: false,
      created_at: nowIso(),
    };
    db.businesses.push(newBiz);
    db.business_users.push({
      id: newId('bu'),
      business_id: bizId,
      user_id: userId,
      name: newUser.name,
      mobile: newUser.mobile,
      role: 'owner',
      permissions_json: {},
      truck_access_json: 'all',
      status: 'active',
    });
    db.accounts.push({
      id: newId('acc'),
      business_id: bizId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userId,
      is_deleted: false,
      sync_version: 1,
      name: 'Office Cash Drawer',
      type: 'cash',
      opening_balance_paise: 0,
    });
    // Copy system expense categories
    const sysCats = db.expense_categories.filter((c) => c.business_id === db.businesses[0].id && c.is_system);
    for (const c of sysCats) {
      db.expense_categories.push({ ...c, id: newId('cat'), business_id: bizId });
    }
    saveDb(db);
    res.json({ user: newUser, business: newBiz, role: 'owner' });
  });

  // Business Settings & Switcher (S-12, S-164)
  app.patch('/api/businesses/:id', (req, res) => {
    if (!requirePerm(req, res, 'settings', 'edit')) return;
    const db = loadDb();
    const biz = db.businesses.find((b) => b.id === req.params.id);
    if (!biz) return res.status(404).json({ error: 'Business not found' });
    Object.assign(biz, req.body);
    saveDb(db);
    res.json(biz);
  });

  // Trucks (S-13 to S-26)
  app.post('/api/trucks', (req, res) => {
    if (!requirePerm(req, res, 'trucks', 'add')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const body = req.body || {};
    const regNo = String(body.reg_no || '').toUpperCase().replace(/\s+/g, '');
    if (!/^[A-Z]{2}\d{2}[A-Z]{1,3}\d{4}$/.test(regNo)) {
      return res.status(400).json({ error: 'Invalid registration number format (e.g., GJ12AB1234)' });
    }
    const duplicate = db.trucks.find(
      (t) => t.business_id === businessId && !t.is_deleted && t.reg_no === regNo
    );
    if (duplicate) {
      return res.status(409).json({ error: 'Is number ka truck pehle se hai' });
    }
    const openingOdo = Number(body.opening_odometer ?? 0);
    if (Number.isNaN(openingOdo) || openingOdo < 0) {
      return res.status(400).json({ error: 'Opening odometer must be >= 0' });
    }
    const truck: Truck = {
      id: body.id || newId('trk'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      reg_no: regNo,
      nickname: body.nickname || undefined,
      make: body.make || 'Tata',
      model: body.model || '',
      year: Number(body.year || 2024),
      body_type: body.body_type || 'Open body',
      capacity_mt: Number(body.capacity_mt || 16),
      axles: Number(body.axles || 10),
      fuel_type: body.fuel_type || 'Diesel',
      ownership: body.ownership || 'Own',
      purchase_date: body.purchase_date,
      purchase_price_paise: Number(body.purchase_price_paise || 0),
      emi_amount_paise: Number(body.emi_amount_paise || 0),
      emi_day: body.emi_day ? Number(body.emi_day) : undefined,
      financer: body.financer,
      opening_odometer: openingOdo,
      current_odometer: openingOdo,
      benchmark_mileage: Number(body.benchmark_mileage || 4.0),
      tank_capacity: Number(body.tank_capacity || 350),
      fastag_id: body.fastag_id,
      gps_device_id: body.gps_device_id,
      default_driver_id: body.default_driver_id || undefined,
      status: 'available',
      notes: body.notes,
    };
    db.trucks.push(truck);
    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'truck',
      entity_id: truck.id,
      action: 'create',
      summary: `Added truck ${truck.reg_no}`,
      after: truck,
    });
    saveDb(db);
    res.status(201).json(truck);
  });

  app.patch('/api/trucks/:id', (req, res) => {
    if (!requirePerm(req, res, 'trucks', 'edit')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const truck = db.trucks.find((t) => t.id === req.params.id && t.business_id === businessId);
    if (!truck) return res.status(404).json({ error: 'Truck not found' });
    const before = { ...truck };
    Object.assign(truck, req.body, { updated_at: nowIso(), sync_version: truck.sync_version + 1 });
    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'truck',
      entity_id: truck.id,
      action: 'edit',
      summary: `Updated truck ${truck.reg_no}`,
      before,
      after: truck,
    });
    saveDb(db);
    res.json(truck);
  });

  app.delete('/api/trucks/:id', (req, res) => {
    if (!requirePerm(req, res, 'trucks', 'delete')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const truck = db.trucks.find((t) => t.id === req.params.id && t.business_id === businessId);
    if (!truck) return res.status(404).json({ error: 'Truck not found' });
    const hasTrips = db.trips.some((tr) => tr.truck_id === truck.id && !tr.is_deleted);
    if (hasTrips) {
      truck.status = 'inactive';
      truck.updated_at = nowIso();
    } else {
      truck.is_deleted = true;
      truck.updated_at = nowIso();
    }
    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'truck',
      entity_id: truck.id,
      action: 'delete',
      summary: `${hasTrips ? 'Archived' : 'Deleted'} truck ${truck.reg_no}`,
    });
    saveDb(db);
    res.json({ archived: hasTrips, truck });
  });

  // Drivers (S-27 to S-36)
  app.post('/api/drivers', (req, res) => {
    if (!requirePerm(req, res, 'drivers', 'add')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const body = req.body || {};
    const mobile = String(body.mobile || '').trim();
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      return res.status(400).json({ error: 'Sahi mobile number daalein' });
    }
    const dup = db.drivers.find((d) => d.business_id === businessId && !d.is_deleted && d.mobile === mobile);
    if (dup) {
      return res.status(409).json({ error: 'Mobile number already used by another driver' });
    }
    const driver: Driver = {
      id: body.id || newId('drv'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      name: String(body.name || '').trim(),
      mobile,
      alt_mobile: body.alt_mobile,
      dob: body.dob,
      address: body.address,
      city: body.city,
      state: body.state,
      aadhaar_last4: body.aadhaar_last4,
      emergency_contact_name: body.emergency_contact_name || 'Family',
      emergency_contact_phone: body.emergency_contact_phone || mobile,
      licence_no: String(body.licence_no || '').trim(),
      licence_class: body.licence_class || 'HMV',
      licence_issue_date: body.licence_issue_date,
      licence_expiry: body.licence_expiry || '2028-12-31',
      badge_number: body.badge_number,
      joining_date: body.joining_date || todayDate(),
      pay_type: body.pay_type || 'Monthly fixed',
      pay_rate_paise: Number(body.pay_rate_paise || 0),
      batta_per_day_paise: Number(body.batta_per_day_paise || 0),
      opening_advance_paise: Number(body.opening_advance_paise || 0),
      bank_upi: body.bank_upi,
      assigned_truck_id: body.assigned_truck_id || undefined,
      status: 'active',
    };
    db.drivers.push(driver);
    if (driver.assigned_truck_id) {
      db.truck_driver_assignments.push({
        id: newId('tda'),
        business_id: businessId,
        truck_id: driver.assigned_truck_id,
        driver_id: driver.id,
        from_date: driver.joining_date,
      });
    }
    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'driver',
      entity_id: driver.id,
      action: 'create',
      summary: `Added driver ${driver.name}`,
    });
    saveDb(db);
    res.status(201).json(driver);
  });

  app.patch('/api/drivers/:id', (req, res) => {
    if (!requirePerm(req, res, 'drivers', 'edit')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const driver = db.drivers.find((d) => d.id === req.params.id && d.business_id === businessId);
    if (!driver) return res.status(404).json({ error: 'Driver not found' });
    Object.assign(driver, req.body, { updated_at: nowIso() });
    if (req.body.assigned_truck_id) {
      db.truck_driver_assignments.push({
        id: newId('tda'),
        business_id: businessId,
        truck_id: req.body.assigned_truck_id,
        driver_id: driver.id,
        from_date: todayDate(),
        note: req.body.assignment_note || 'Truck reassigned',
      });
    }
    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'driver',
      entity_id: driver.id,
      action: 'edit',
      summary: `Updated driver ${driver.name}`,
    });
    saveDb(db);
    res.json(driver);
  });

  app.post('/api/drivers/:id/attendance', (req, res) => {
    if (!requirePerm(req, res, 'drivers', 'edit')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const { att_date, status } = req.body;
    const existing = db.attendance.find(
      (a) => a.business_id === businessId && a.person_id === req.params.id && a.att_date === att_date
    );
    if (existing) {
      existing.status = status;
    } else {
      db.attendance.push({
        id: newId('att'),
        business_id: businessId,
        person_type: 'driver',
        person_id: req.params.id,
        att_date,
        status,
      });
    }
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/drivers/:id/settle-deactivate', (req, res) => {
    if (!requirePerm(req, res, 'drivers', 'delete')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const driver = db.drivers.find((d) => d.id === req.params.id && d.business_id === businessId);
    if (!driver) return res.status(404).json({ error: 'Driver not found' });
    const { settlement_amount_paise } = req.body || {};
    if (settlement_amount_paise) {
      appendDriverLedger(db, {
        business_id: businessId,
        driver_id: driver.id,
        entry_date: todayDate(),
        entry_type: 'recovery',
        description: 'Final settlement on deactivation',
        amount_paise: -Math.abs(Number(settlement_amount_paise)),
      });
    }
    driver.status = 'left';
    driver.updated_at = nowIso();
    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'driver',
      entity_id: driver.id,
      action: 'delete',
      summary: `Settled & deactivated driver ${driver.name}`,
    });
    saveDb(db);
    res.json(driver);
  });

  // Customers (S-79 to S-88)
  app.post('/api/customers', (req, res) => {
    if (!requirePerm(req, res, 'customers', 'add')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const body = req.body || {};
    const customer = {
      id: body.id || newId('cus'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      name: String(body.name || '').trim(),
      company: body.company,
      type: body.type || 'Trader',
      mobile: String(body.mobile || '').trim(),
      alt_contact: body.alt_contact,
      email: body.email,
      address: body.address,
      city: String(body.city || '').trim(),
      state: String(body.state || 'Gujarat'),
      gstin: body.gstin ? String(body.gstin).toUpperCase() : undefined,
      pan: body.pan,
      credit_days: Number(body.credit_days ?? 30),
      credit_limit_paise: Number(body.credit_limit_paise || 0),
      opening_balance_paise: Number(body.opening_balance_paise || 0),
      default_rate_notes: body.default_rate_notes,
      rate_cards: body.rate_cards || [],
    };
    db.customers.push(customer);
    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'customer',
      entity_id: customer.id,
      action: 'create',
      summary: `Added customer ${customer.name}`,
    });
    saveDb(db);
    res.status(201).json(customer);
  });

  app.patch('/api/customers/:id', (req, res) => {
    if (!requirePerm(req, res, 'customers', 'edit')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const customer = db.customers.find((c) => c.id === req.params.id && c.business_id === businessId);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    Object.assign(customer, req.body, { updated_at: nowIso() });
    saveDb(db);
    res.json(customer);
  });

  // Suppliers (S-97 to S-102)
  app.post('/api/suppliers', (req, res) => {
    if (!requirePerm(req, res, 'suppliers', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const supplier = {
      id: body.id || newId('sup'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      name: String(body.name || '').trim(),
      category: body.category || 'Fuel pump',
      mobile: body.mobile,
      city: body.city || '',
      state: body.state,
      gstin: body.gstin,
      credit_days: Number(body.credit_days ?? 15),
      opening_balance_paise: Number(body.opening_balance_paise || 0),
      bank_upi: body.bank_upi,
    };
    db.suppliers.push(supplier);
    saveDb(db);
    res.status(201).json(supplier);
  });

  // Bookings (S-89 to S-93)
  app.post('/api/bookings', (req, res) => {
    if (!requirePerm(req, res, 'trips', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const booking = {
      id: body.id || newId('bk'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      customer_id: body.customer_id,
      from_place: body.from_place,
      to_place: body.to_place,
      material: body.material || 'General',
      weight_mt: Number(body.weight_mt || 0),
      truck_type: body.truck_type || 'Open body',
      pickup_date: body.pickup_date || todayDate(),
      quoted_freight_paise: Number(body.quoted_freight_paise || 0),
      status: body.status || 'enquiry',
      notes: body.notes,
    };
    db.bookings.push(booking);
    saveDb(db);
    res.status(201).json(booking);
  });

  app.patch('/api/bookings/:id', (req, res) => {
    if (!requirePerm(req, res, 'trips', 'edit')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const bk = db.bookings.find((b) => b.id === req.params.id && b.business_id === businessId);
    if (!bk) return res.status(404).json({ error: 'Booking not found' });
    Object.assign(bk, req.body, { updated_at: nowIso() });
    saveDb(db);
    res.json(bk);
  });

  // Trips (S-37 to S-54)
  app.post('/api/trips', (req, res) => {
    if (!requirePerm(req, res, 'trips', 'add')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const body = req.body || {};
    const biz = db.businesses.find((b) => b.id === businessId);

    const freightType = body.freight_type || 'fixed';
    const freightRatePaise = Number(body.freight_rate_paise || 0);
    const freightQty = Number(body.freight_qty || 1);
    const baseFreightPaise = calculateBaseFreight(freightType, freightRatePaise, freightQty);

    const commType = body.commission_type || 'fixed';
    const commVal = Number(body.commission_value || 0);
    const commAmountPaise =
      commType === 'percent' ? Math.round((baseFreightPaise * commVal) / 100) : commVal;

    const tripNo =
      body.trip_no ||
      `T-2026-${String(db.trips.filter((t) => t.business_id === businessId).length + 147).padStart(4, '0')}`;

    const startStatus: Trip['status'] = body.status === 'booked' ? 'booked' : 'running';

    const trip: Trip = {
      id: body.id || newId('trp'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      trip_no: tripNo,
      booking_id: body.booking_id,
      customer_id: body.customer_id,
      truck_id: body.truck_id,
      driver_id: body.driver_id,
      helper_name: body.helper_name,
      from_place: body.from_place,
      to_place: body.to_place,
      distance_km: Number(body.distance_km || 0),
      start_date: body.start_date || todayDate(),
      expected_delivery: body.expected_delivery,
      start_odometer: Number(body.start_odometer || 0),
      material: body.material || 'General',
      weight_mt: Number(body.weight_mt || 0),
      packages: body.packages ? Number(body.packages) : undefined,
      consignor_name: body.consignor_name,
      consignor_phone: body.consignor_phone,
      consignee_name: body.consignee_name,
      consignee_phone: body.consignee_phone,
      eway_bill_no: body.eway_bill_no,
      goods_value_paise: body.goods_value_paise ? Number(body.goods_value_paise) : undefined,
      freight_type: freightType,
      freight_rate_paise: freightRatePaise,
      freight_qty: freightQty,
      freight_amount_paise: baseFreightPaise,
      extra_charges_json: body.extra_charges_json || {
        loading_paise: 0,
        unloading_paise: 0,
        detention_paise: 0,
        other_paise: 0,
      },
      commission_type: commType,
      commission_value: commVal,
      commission_amount_paise: commAmountPaise,
      agent_id: body.agent_id,
      agent_name: body.agent_name,
      driver_cash_given_paise: Number(body.driver_cash_given_paise || 0),
      driver_batta_per_day_paise: Number(body.driver_batta_per_day_paise || 0),
      shortage_amount_paise: 0,
      damage_amount_paise: 0,
      detention_amount_paise: 0,
      tds_percent: Number(body.tds_percent || 0),
      status: startStatus,
      current_stage: 'Loading',
      parent_trip_id: body.parent_trip_id,
      notes: body.notes,
    };

    db.trips.push(trip);

    // Stops
    if (Array.isArray(body.stops)) {
      body.stops.forEach((s: any, idx: number) => {
        if (s.place) {
          db.trip_stops.push({
            id: newId('stp'),
            trip_id: trip.id,
            seq: idx + 1,
            place: s.place,
            drop_qty: s.drop_qty ? Number(s.drop_qty) : undefined,
          });
        }
      });
    }

    // Update truck & driver status (Part 7.2)
    const truck = db.trucks.find((t) => t.id === trip.truck_id);
    if (truck) truck.status = startStatus === 'running' ? 'on_trip' : 'booked';
    const driver = db.drivers.find((d) => d.id === trip.driver_id);
    if (driver) driver.status = startStatus === 'running' ? 'on_trip' : 'booked';

    // Booking linkage
    if (trip.booking_id) {
      const bk = db.bookings.find((b) => b.id === trip.booking_id);
      if (bk) {
        bk.status = 'converted';
        bk.converted_trip_id = trip.id;
      }
    }

    // Customer advance at trip creation -> Payment + Allocation + Cashbook (Part 9.3 Rule 3)
    const advancePaise = Number(body.customer_advance_paise || 0);
    if (advancePaise > 0) {
      const accountId =
        body.advance_account_id ||
        db.accounts.find((a) => a.business_id === businessId)?.id ||
        'acc-cash';
      const payId = newId('pay');
      db.payments.push({
        id: payId,
        business_id: businessId,
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: userName,
        is_deleted: false,
        sync_version: 1,
        direction: 'in',
        party_type: 'customer',
        party_id: trip.customer_id,
        amount_paise: advancePaise,
        pay_date: trip.start_date,
        mode: body.advance_mode || 'UPI',
        account_id: accountId,
        tds_amount_paise: 0,
        deduction_amount_paise: 0,
        notes: `Advance for trip ${trip.trip_no}`,
      });
      db.payment_allocations.push({
        id: newId('pa'),
        business_id: businessId,
        payment_id: payId,
        target_type: 'trip',
        target_id: trip.id,
        amount_paise: advancePaise,
      });
      db.account_entries.push({
        id: newId('ae'),
        business_id: businessId,
        account_id: accountId,
        entry_date: trip.start_date,
        direction: 'in',
        amount_paise: advancePaise,
        category: 'Trip Advance',
        source_type: 'payment',
        source_id: payId,
        notes: `Customer advance for ${trip.trip_no}`,
      });
    }

    // Cash given to driver -> Driver wallet + Cash out (Part 9.3 Rule 2: NOT an expense!)
    if (trip.driver_cash_given_paise > 0) {
      const cashAccId =
        db.accounts.find((a) => a.business_id === businessId && a.type === 'cash')?.id || 'acc-cash';
      appendDriverLedger(db, {
        business_id: businessId,
        driver_id: trip.driver_id,
        entry_date: trip.start_date,
        entry_type: 'trip_cash',
        description: `Trip cash given for ${trip.trip_no}`,
        amount_paise: trip.driver_cash_given_paise,
        trip_id: trip.id,
      });
      db.account_entries.push({
        id: newId('ae'),
        business_id: businessId,
        account_id: cashAccId,
        entry_date: trip.start_date,
        direction: 'out',
        amount_paise: trip.driver_cash_given_paise,
        category: 'Driver Trip Cash',
        source_type: 'manual',
        source_id: trip.id,
        notes: `Cash handed to ${driver?.name || 'driver'} for ${trip.trip_no}`,
      });
    }

    // Optional LR/Bilty generation
    let generatedBilty: Bilty | undefined;
    if (body.generate_bilty && biz) {
      const lrNo = `${biz.bilty_prefix}-${biz.bilty_next_no}`;
      biz.bilty_next_no += 1;
      generatedBilty = {
        id: newId('blt'),
        business_id: businessId,
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: userName,
        is_deleted: false,
        sync_version: 1,
        trip_id: trip.id,
        lr_no: lrNo,
        freight_terms: 'To be billed',
        gst_payer: 'Consignee',
        tracking_token: `trk-${lrNo.toLowerCase()}`,
        issued_at: trip.start_date,
      };
      db.bilties.push(generatedBilty);
    }

    db.trip_status_logs.push({
      id: newId('tsl'),
      trip_id: trip.id,
      status: 'Loading',
      logged_at: nowIso(),
      logged_by: userName,
      note: `Trip created (${startStatus})`,
    });

    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'trip',
      entity_id: trip.id,
      action: 'create',
      summary: `Created trip ${trip.trip_no} (${trip.from_place} → ${trip.to_place})`,
    });

    saveDb(db);
    res.status(201).json({ trip, bilty: generatedBilty });
  });

  app.patch('/api/trips/:id', (req, res) => {
    if (!requirePerm(req, res, 'trips', 'edit')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const trip = db.trips.find((t) => t.id === req.params.id && t.business_id === businessId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    if (trip.status === 'closed' && role !== 'owner' && req.body.status !== 'delivered') {
      return res.status(403).json({ error: 'Only Owner can edit or reopen a closed trip' });
    }

    const before = { ...trip };
    Object.assign(trip, req.body, { updated_at: nowIso(), sync_version: trip.sync_version + 1 });

    if (req.body.freight_type || req.body.freight_rate_paise !== undefined || req.body.freight_qty !== undefined) {
      trip.freight_amount_paise = calculateBaseFreight(
        trip.freight_type,
        trip.freight_rate_paise,
        trip.freight_qty
      );
    }

    if (req.body.status === 'running') {
      const truck = db.trucks.find((t) => t.id === trip.truck_id);
      if (truck) truck.status = 'on_trip';
      const driver = db.drivers.find((d) => d.id === trip.driver_id);
      if (driver) driver.status = 'on_trip';
    }

    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'trip',
      entity_id: trip.id,
      action: 'edit',
      summary: `Edited trip ${trip.trip_no}`,
      before,
      after: trip,
    });
    saveDb(db);
    res.json(trip);
  });

  app.post('/api/trips/:id/stage', (req, res) => {
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const trip = db.trips.find((t) => t.id === req.params.id && t.business_id === businessId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    const { stage, note, photo_url, lat, lng } = req.body || {};
    trip.current_stage = stage;
    trip.updated_at = nowIso();
    db.trip_status_logs.push({
      id: newId('tsl'),
      trip_id: trip.id,
      status: stage,
      note,
      photo_url,
      lat,
      lng,
      logged_at: nowIso(),
      logged_by: userName,
    });
    saveDb(db);
    res.json(trip);
  });

  app.post('/api/trips/:id/deliver', (req, res) => {
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const trip = db.trips.find((t) => t.id === req.params.id && t.business_id === businessId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const {
      delivered_at,
      end_odometer,
      shortage_qty,
      shortage_amount_paise,
      damage_qty,
      damage_amount_paise,
      detention_days,
      detention_amount_paise,
      pod_url,
      pod_receiver_name,
      pod_receiver_phone,
    } = req.body || {};

    const endOdo = Number(end_odometer);
    if (Number.isNaN(endOdo) || endOdo < trip.start_odometer) {
      return res.status(400).json({ error: `Ending odometer must be >= start odometer (${trip.start_odometer})` });
    }

    trip.delivered_at = delivered_at || todayDate();
    trip.end_odometer = endOdo;
    trip.distance_km = Math.max(trip.distance_km, endOdo - trip.start_odometer);
    trip.shortage_qty = Number(shortage_qty || 0);
    trip.shortage_amount_paise = Number(shortage_amount_paise || 0);
    trip.damage_qty = Number(damage_qty || 0);
    trip.damage_amount_paise = Number(damage_amount_paise || 0);
    trip.detention_days = Number(detention_days || 0);
    trip.detention_amount_paise = Number(detention_amount_paise || 0);
    trip.pod_url = pod_url || `pod-${trip.trip_no}`;
    trip.pod_receiver_name = pod_receiver_name;
    trip.pod_receiver_phone = pod_receiver_phone;
    trip.status = 'delivered';
    trip.current_stage = 'Delivered';
    trip.updated_at = nowIso();

    const truck = db.trucks.find((t) => t.id === trip.truck_id);
    if (truck) {
      truck.current_odometer = Math.max(truck.current_odometer, endOdo);
    }

    db.trip_status_logs.push({
      id: newId('tsl'),
      trip_id: trip.id,
      status: 'Delivered',
      logged_at: nowIso(),
      logged_by: userName,
      note: `POD confirmed by ${pod_receiver_name || 'receiver'}`,
    });

    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'trip',
      entity_id: trip.id,
      action: 'edit',
      summary: `Marked trip ${trip.trip_no} delivered`,
    });

    saveDb(db);
    res.json({ trip, financials: computeTripFinancials(db, trip) });
  });

  app.post('/api/trips/:id/close', (req, res) => {
    if (!requirePerm(req, res, 'trips', 'edit')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const trip = db.trips.find((t) => t.id === req.params.id && t.business_id === businessId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const { final_payment_paise, final_payment_mode, driver_settlement_paise, closing_remarks } = req.body || {};

    // Final payment received now
    if (final_payment_paise && Number(final_payment_paise) > 0) {
      const accountId = db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-bank-hdfc';
      const payId = newId('pay');
      db.payments.push({
        id: payId,
        business_id: businessId,
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: userName,
        is_deleted: false,
        sync_version: 1,
        direction: 'in',
        party_type: 'customer',
        party_id: trip.customer_id,
        amount_paise: Number(final_payment_paise),
        pay_date: todayDate(),
        mode: final_payment_mode || 'Bank transfer',
        account_id: accountId,
        tds_amount_paise: 0,
        deduction_amount_paise: 0,
        notes: `Final settlement for ${trip.trip_no}`,
      });
      db.payment_allocations.push({
        id: newId('pa'),
        business_id: businessId,
        payment_id: payId,
        target_type: 'trip',
        target_id: trip.id,
        amount_paise: Number(final_payment_paise),
      });
      db.account_entries.push({
        id: newId('ae'),
        business_id: businessId,
        account_id: accountId,
        entry_date: todayDate(),
        direction: 'in',
        amount_paise: Number(final_payment_paise),
        category: 'Customer Payment',
        source_type: 'payment',
        source_id: payId,
        notes: `Final payment ${trip.trip_no}`,
      });
    }

    // Settle driver wallet
    if (driver_settlement_paise && Number(driver_settlement_paise) !== 0) {
      appendDriverLedger(db, {
        business_id: businessId,
        driver_id: trip.driver_id,
        entry_date: todayDate(),
        entry_type: 'recovery',
        description: `Trip ${trip.trip_no} cash settlement`,
        amount_paise: -Math.abs(Number(driver_settlement_paise)),
        trip_id: trip.id,
      });
    }

    trip.status = 'closed';
    trip.closed_at = todayDate();
    trip.closing_remarks = closing_remarks;
    trip.updated_at = nowIso();

    const truck = db.trucks.find((t) => t.id === trip.truck_id);
    if (truck) truck.status = 'available';
    const driver = db.drivers.find((d) => d.id === trip.driver_id);
    if (driver) driver.status = 'active';

    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'trip',
      entity_id: trip.id,
      action: 'edit',
      summary: `Closed trip ${trip.trip_no}`,
    });

    saveDb(db);
    res.json({ trip, financials: computeTripFinancials(db, trip) });
  });

  app.post('/api/trips/:id/cancel', (req, res) => {
    if (!requirePerm(req, res, 'trips', 'edit')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    if (role === 'manager') {
      return res.status(403).json({ error: 'Cancelling a trip requires Owner approval' });
    }
    const trip = db.trips.find((t) => t.id === req.params.id && t.business_id === businessId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    const { reason, refund_advance_paise } = req.body || {};
    trip.status = 'cancelled';
    trip.notes = reason || 'Cancelled';
    trip.updated_at = nowIso();

    const truck = db.trucks.find((t) => t.id === trip.truck_id);
    if (truck && truck.status === 'on_trip') truck.status = 'available';
    const driver = db.drivers.find((d) => d.id === trip.driver_id);
    if (driver && driver.status === 'on_trip') driver.status = 'active';

    if (refund_advance_paise && Number(refund_advance_paise) > 0) {
      const accountId = db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-cash';
      const payId = newId('pay');
      db.payments.push({
        id: payId,
        business_id: businessId,
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: userName,
        is_deleted: false,
        sync_version: 1,
        direction: 'out',
        party_type: 'customer',
        party_id: trip.customer_id,
        amount_paise: Number(refund_advance_paise),
        pay_date: todayDate(),
        mode: 'Bank transfer',
        account_id: accountId,
        tds_amount_paise: 0,
        deduction_amount_paise: 0,
        notes: `Advance refund for cancelled trip ${trip.trip_no}`,
      });
      db.account_entries.push({
        id: newId('ae'),
        business_id: businessId,
        account_id: accountId,
        entry_date: todayDate(),
        direction: 'out',
        amount_paise: Number(refund_advance_paise),
        category: 'Advance Refund',
        source_type: 'payment',
        source_id: payId,
        notes: `Refund ${trip.trip_no}`,
      });
    }
    saveDb(db);
    res.json(trip);
  });

  // Diesel & Mileage (S-55 to S-62)
  app.post('/api/fuel', (req, res) => {
    if (!requirePerm(req, res, 'diesel', 'add')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const body = req.body || {};

    // Idempotency for offline sync
    if (body.id && db.fuel_entries.some((f) => f.id === body.id)) {
      return res.json(db.fuel_entries.find((f) => f.id === body.id));
    }

    const odo = Number(body.odometer || 0);
    const prevOdo = verifyFuelOdometer(db, body.truck_id, odo);
    if (prevOdo > 0 && odo < prevOdo) {
      return res.status(400).json({ error: `Odometer (${odo}) must exceed previous entry (${prevOdo})` });
    }

    if (role === 'driver' && !body.slip_url) {
      return res.status(400).json({ error: 'Diesel slip photo is mandatory for drivers' });
    }

    const litres = Number(body.litres || 0);
    const ratePaise = Number(body.rate_paise || 0);
    const amountPaise = Number(body.amount_paise || Math.round(litres * ratePaise));
    const approvalStatus = role === 'driver' ? 'pending' : 'approved';

    const entry: FuelEntry = {
      id: body.id || newId('fuel'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      truck_id: body.truck_id,
      trip_id: body.trip_id || undefined,
      driver_id: body.driver_id || undefined,
      supplier_id: body.supplier_id || undefined,
      fuel_date: body.fuel_date || todayDate(),
      litres,
      rate_paise: ratePaise,
      amount_paise: amountPaise,
      odometer: odo,
      is_full_tank: Boolean(body.is_full_tank),
      payment_mode: body.payment_mode || 'Cash',
      paid_by: body.paid_by || 'Owner',
      slip_url: body.slip_url || undefined,
      approval_status: approvalStatus,
      notes: body.notes,
    };

    db.fuel_entries.push(entry);
    recomputeTruckFuelMileage(db, businessId, entry.truck_id);

    if (approvalStatus === 'approved' && entry.payment_mode !== 'Credit at pump') {
      const accId = db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-cash';
      syncAccountEntryForExpense(db, {
        businessId,
        accountId: accId,
        date: entry.fuel_date,
        amountPaise: entry.amount_paise,
        category: 'Diesel',
        sourceType: 'expense',
        sourceId: entry.id,
        truckId: entry.truck_id,
        notes: `Diesel ${entry.litres}L`,
      });
    }

    if (approvalStatus === 'pending') {
      db.notifications.unshift({
        id: newId('not'),
        business_id: businessId,
        type: 'approval',
        category: 'alert',
        title: `Driver Diesel Pending Approval`,
        body: `${userName} submitted ${litres}L diesel entry.`,
        ref_type: 'approvals',
        ref_id: entry.id,
        is_read: false,
        created_at: nowIso(),
      });
    }

    saveDb(db);
    res.status(201).json(entry);
  });

  app.delete('/api/fuel/:id', (req, res) => {
    if (!requirePerm(req, res, 'diesel', 'delete')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const entry = db.fuel_entries.find((f) => f.id === req.params.id && f.business_id === businessId);
    if (!entry) return res.status(404).json({ error: 'Not found' });
    entry.is_deleted = true;
    recomputeTruckFuelMileage(db, businessId, entry.truck_id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Depot Diesel Stock (S-62)
  app.post('/api/depot-diesel', (req, res) => {
    if (!requirePerm(req, res, 'diesel', 'add')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    if (!db.depot_diesel[businessId]) {
      db.depot_diesel[businessId] = { purchases: [], issues: [], wastage_litres: 0 };
    }
    const { action, date, litres, rate_paise, truck_id, odometer } = req.body;
    if (action === 'purchase') {
      db.depot_diesel[businessId].purchases.push({
        id: newId('dp'),
        date: date || todayDate(),
        litres: Number(litres),
        rate_paise: Number(rate_paise || 0),
        amount_paise: Math.round(Number(litres) * Number(rate_paise || 0)),
      });
    } else if (action === 'issue') {
      db.depot_diesel[businessId].issues.push({
        id: newId('di'),
        date: date || todayDate(),
        truck_id,
        litres: Number(litres),
        odometer: Number(odometer || 0),
      });
    }
    saveDb(db);
    res.json(db.depot_diesel[businessId]);
  });

  // Expenses & FASTag Import (S-63 to S-68)
  app.post('/api/expenses', (req, res) => {
    if (!requirePerm(req, res, 'expenses', 'add')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const body = req.body || {};

    if (body.id && db.expenses.some((e) => e.id === body.id)) {
      return res.json(db.expenses.find((e) => e.id === body.id));
    }

    const amountPaise = Number(body.amount_paise || 0);
    if (amountPaise <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    }

    const cat = db.expense_categories.find((c) => c.id === body.category_id);
    const approvalStatus = role === 'driver' ? 'pending' : 'approved';

    const expense: Expense = {
      id: body.id || newId('exp'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      scope: body.scope || 'trip',
      category_id: body.category_id || 'cat-other',
      category_name: cat?.name || body.category_name || 'Other',
      truck_id: body.truck_id || undefined,
      trip_id: body.trip_id || undefined,
      driver_id: body.driver_id || undefined,
      supplier_id: body.supplier_id || undefined,
      exp_date: body.exp_date || todayDate(),
      amount_paise: amountPaise,
      payment_mode: body.payment_mode || 'Cash',
      paid_by: body.paid_by || 'Owner',
      bill_url: body.bill_url,
      source: body.source || 'manual',
      approval_status: approvalStatus,
      notes: body.notes,
    };
    db.expenses.push(expense);

    if (approvalStatus === 'approved' && expense.paid_by === 'Owner') {
      const accId = db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-cash';
      syncAccountEntryForExpense(db, {
        businessId,
        accountId: accId,
        date: expense.exp_date,
        amountPaise: expense.amount_paise,
        category: expense.category_name,
        sourceType: 'expense',
        sourceId: expense.id,
        truckId: expense.truck_id,
        notes: expense.notes,
      });
    }

    if (approvalStatus === 'approved' && expense.paid_by === 'Driver' && expense.driver_id) {
      appendDriverLedger(db, {
        business_id: businessId,
        driver_id: expense.driver_id,
        entry_date: expense.exp_date,
        entry_type: 'expense_by_driver',
        description: `Driver paid ${expense.category_name}`,
        amount_paise: -expense.amount_paise,
        trip_id: expense.trip_id,
      });
    }

    saveDb(db);
    res.status(201).json(expense);
  });

  app.delete('/api/expenses/:id', (req, res) => {
    if (!requirePerm(req, res, 'expenses', 'delete')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const exp = db.expenses.find((e) => e.id === req.params.id && e.business_id === businessId);
    if (!exp) return res.status(404).json({ error: 'Not found' });
    exp.is_deleted = true;
    db.account_entries = db.account_entries.filter((ae) => ae.source_id !== exp.id);
    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'expense',
      entity_id: exp.id,
      action: 'delete',
      summary: `Deleted expense ${exp.category_name}`,
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/expenses/categories', (req, res) => {
    if (!requirePerm(req, res, 'expenses', 'add')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const cat = {
      id: newId('cat'),
      business_id: businessId,
      name: String(req.body.name || 'Custom').trim(),
      scope: req.body.scope || 'trip',
      is_system: false,
    };
    db.expense_categories.push(cat);
    saveDb(db);
    res.status(201).json(cat);
  });

  app.post('/api/fastag/import', (req, res) => {
    if (!requirePerm(req, res, 'expenses', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const rows: Array<{ vehicle_no: string; txn_id: string; txn_time: string; plaza: string; amount_rupees: number }> =
      req.body.rows || [];
    const imported: any[] = [];
    const skipped: string[] = [];

    for (const row of rows) {
      const exists = db.fastag_transactions.some(
        (ft) => ft.business_id === businessId && ft.txn_id === row.txn_id
      );
      if (exists) {
        skipped.push(row.txn_id);
        continue;
      }
      const truck = db.trucks.find(
        (t) => t.business_id === businessId && !t.is_deleted && t.reg_no === row.vehicle_no.toUpperCase().replace(/\s+/g, '')
      );
      const matchedTrip = truck
        ? db.trips.find(
            (tr) =>
              tr.business_id === businessId &&
              tr.truck_id === truck.id &&
              !tr.is_deleted &&
              (tr.status === 'running' || tr.status === 'delivered')
          )
        : undefined;
      const amountPaise = rupeesToPaise(Number(row.amount_rupees || 0));
      const expId = newId('exp');
      if (truck && amountPaise > 0) {
        db.expenses.push({
          id: expId,
          business_id: businessId,
          created_at: nowIso(),
          updated_at: nowIso(),
          created_by: userName,
          is_deleted: false,
          sync_version: 1,
          scope: matchedTrip ? 'trip' : 'truck',
          category_id: 'cat-toll',
          category_name: 'Toll / FASTag',
          truck_id: truck.id,
          trip_id: matchedTrip?.id,
          exp_date: row.txn_time.slice(0, 10) || todayDate(),
          amount_paise: amountPaise,
          payment_mode: 'Fuel card',
          paid_by: 'Owner',
          source: 'fastag',
          source_ref_id: row.txn_id,
          approval_status: 'approved',
          notes: `FASTag: ${row.plaza}`,
        });
      }
      const ft = {
        id: newId('ft'),
        business_id: businessId,
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: userName,
        is_deleted: false,
        sync_version: 1,
        truck_id: truck?.id || '',
        vehicle_no: row.vehicle_no,
        txn_id: row.txn_id,
        txn_time: row.txn_time,
        plaza: row.plaza,
        amount_paise: amountPaise,
        matched_trip_id: matchedTrip?.id,
        expense_id: truck ? expId : undefined,
        status: (truck ? 'imported' : 'unmatched') as 'imported' | 'unmatched',
      };
      db.fastag_transactions.push(ft);
      imported.push(ft);
    }
    saveDb(db);
    res.json({ importedCount: imported.length, skippedDuplicates: skipped });
  });

  // Maintenance, Breakdown, Tyres, Schedules (S-69 to S-78)
  app.post('/api/maintenance', (req, res) => {
    if (!requirePerm(req, res, 'maintenance', 'add')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const body = req.body || {};

    if (role === 'driver' && body.type !== 'Breakdown') {
      return res.status(403).json({ error: 'Drivers can only submit Breakdown reports' });
    }

    const parts = Array.isArray(body.parts_json) ? body.parts_json : [];
    const partsTotal = parts.reduce((s: number, p: any) => s + Number(p.qty || 1) * Number(p.rate_paise || 0), 0);
    const labour = Number(body.labour_amount_paise || 0);
    const total = Number(body.total_amount_paise || partsTotal + labour);

    const recId = newId('mnt');
    const expId = newId('exp');

    const record: MaintenanceRecord = {
      id: recId,
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      truck_id: body.truck_id,
      type: body.type || 'Regular service',
      service_date: body.service_date || todayDate(),
      odometer: Number(body.odometer || 0),
      supplier_id: body.supplier_id || undefined,
      parts_json: parts,
      labour_amount_paise: labour,
      total_amount_paise: total,
      payment_status: body.payment_status || 'Paid',
      next_due_km: body.next_due_km ? Number(body.next_due_km) : undefined,
      next_due_date: body.next_due_date,
      workshop_from: body.in_workshop ? body.service_date || todayDate() : undefined,
      expense_id: total > 0 ? expId : undefined,
      notes: body.notes,
    };
    db.maintenance_records.push(record);

    if (total > 0) {
      db.expenses.push({
        id: expId,
        business_id: businessId,
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: userName,
        is_deleted: false,
        sync_version: 1,
        scope: 'truck',
        category_id: 'cat-maint',
        category_name: 'Maintenance & Repair',
        truck_id: record.truck_id,
        supplier_id: record.supplier_id,
        exp_date: record.service_date,
        amount_paise: total,
        payment_mode: record.payment_status === 'Credit' ? 'Credit at pump' : 'Cash',
        paid_by: record.payment_status === 'Credit' ? 'Credit' : 'Owner',
        source: 'maintenance',
        source_ref_id: recId,
        approval_status: 'approved',
        notes: `${record.type}: ${record.notes || ''}`,
      });
      if (record.payment_status === 'Paid') {
        const accId = db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-cash';
        syncAccountEntryForExpense(db, {
          businessId,
          accountId: accId,
          date: record.service_date,
          amountPaise: total,
          category: 'Maintenance',
          sourceType: 'expense',
          sourceId: expId,
          truckId: record.truck_id,
        });
      }
    }

    const truck = db.trucks.find((t) => t.id === record.truck_id);
    if (truck && body.in_workshop) {
      truck.status = 'in_workshop';
    }
    if (body.type === 'Breakdown' && body.trip_id) {
      const trip = db.trips.find((tr) => tr.id === body.trip_id);
      if (trip) {
        trip.is_delayed = true;
        trip.delay_reason = body.notes || 'Roadside breakdown';
      }
    }

    saveDb(db);
    res.status(201).json(record);
  });

  app.post('/api/maintenance/:id/back-on-road', (req, res) => {
    if (!requirePerm(req, res, 'maintenance', 'edit')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const rec = db.maintenance_records.find((m) => m.id === req.params.id && m.business_id === businessId);
    if (!rec) return res.status(404).json({ error: 'Not found' });
    rec.workshop_to = todayDate();
    const truck = db.trucks.find((t) => t.id === rec.truck_id);
    if (truck && truck.status === 'in_workshop') truck.status = 'available';
    saveDb(db);
    res.json(rec);
  });

  app.post('/api/tyres', (req, res) => {
    if (!requirePerm(req, res, 'maintenance', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const tyre = {
      id: newId('tyr'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      truck_id: body.truck_id,
      serial_no: body.serial_no,
      brand: body.brand,
      size: body.size || '295/90R20',
      condition: body.condition || 'New',
      position: body.position,
      fitted_date: body.fitted_date || todayDate(),
      fitted_odometer: Number(body.fitted_odometer || 0),
      cost_paise: Number(body.cost_paise || 0),
      retread_count: Number(body.retread_count || 0),
      status: body.status || 'Running',
      supplier_id: body.supplier_id,
    };
    db.tyres.push(tyre);
    saveDb(db);
    res.status(201).json(tyre);
  });

  app.post('/api/service-schedules', (req, res) => {
    if (!requirePerm(req, res, 'maintenance', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const sch = {
      id: newId('sch'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      truck_id: body.truck_id,
      item: body.item,
      interval_km: Number(body.interval_km || 15000),
      interval_days: Number(body.interval_days || 90),
      last_done_km: Number(body.last_done_km || 0),
      last_done_date: body.last_done_date || todayDate(),
    };
    db.service_schedules.push(sch);
    saveDb(db);
    res.status(201).json(sch);
  });

  // Payments & Cheques (S-103 to S-108)
  app.post('/api/payments', (req, res) => {
    if (!requirePerm(req, res, 'payments', 'add')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const body = req.body || {};
    const amountPaise = Number(body.amount_paise || 0);
    if (amountPaise <= 0) {
      return res.status(400).json({ error: 'Payment amount must be > 0' });
    }
    const accountId =
      body.account_id || db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-cash';

    const payment: Payment = {
      id: newId('pay'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      direction: body.direction || 'in',
      party_type: body.party_type || 'customer',
      party_id: body.party_id,
      amount_paise: amountPaise,
      pay_date: body.pay_date || todayDate(),
      mode: body.mode || 'UPI',
      reference: body.reference,
      account_id: accountId,
      tds_amount_paise: Number(body.tds_amount_paise || 0),
      deduction_amount_paise: Number(body.deduction_amount_paise || 0),
      deduction_reason: body.deduction_reason,
      cheque_status: body.mode === 'Cheque' ? body.cheque_status || 'Received' : undefined,
      notes: body.notes,
    };

    db.payments.push(payment);

    if (Array.isArray(body.allocations)) {
      for (const alloc of body.allocations) {
        if (Number(alloc.amount_paise) > 0) {
          db.payment_allocations.push({
            id: newId('pa'),
            business_id: businessId,
            payment_id: payment.id,
            target_type: alloc.target_type || 'trip',
            target_id: alloc.target_id,
            amount_paise: Number(alloc.amount_paise),
          });
        }
      }
    }

    const partyName =
      payment.party_type === 'customer'
        ? db.customers.find((c) => c.id === payment.party_id)?.name
        : db.suppliers.find((s) => s.id === payment.party_id)?.name;

    db.account_entries.push({
      id: newId('ae'),
      business_id: businessId,
      account_id: accountId,
      entry_date: payment.pay_date,
      direction: payment.direction,
      amount_paise: payment.amount_paise,
      category: payment.direction === 'in' ? 'Customer Payment' : 'Supplier Payment',
      source_type: 'payment',
      source_id: payment.id,
      party_name: partyName,
      notes: payment.notes,
    });

    addAuditLog(db, {
      business_id: businessId,
      user_name: userName,
      user_role: role,
      entity: 'payment',
      entity_id: payment.id,
      action: 'create',
      summary: `${payment.direction === 'in' ? 'Received' : 'Paid'} ₹${amountPaise / 100} (${partyName || ''})`,
    });

    saveDb(db);
    res.status(201).json(payment);
  });

  app.patch('/api/payments/:id/cheque', (req, res) => {
    if (!requirePerm(req, res, 'payments', 'edit')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const pay = db.payments.find((p) => p.id === req.params.id && p.business_id === businessId);
    if (!pay) return res.status(404).json({ error: 'Payment not found' });
    pay.cheque_status = req.body.cheque_status;
    pay.cheque_bounce_charge_paise = Number(req.body.bounce_charge_paise || 0);
    if (pay.cheque_status === 'Bounced') {
      // Remove cashbook entry and allocations so outstanding re-opens
      db.account_entries = db.account_entries.filter((ae) => ae.source_id !== pay.id);
      db.payment_allocations = db.payment_allocations.filter((pa) => pa.payment_id !== pay.id);
    }
    saveDb(db);
    res.json(pay);
  });

  // Driver Advance & Salary (S-109 to S-116)
  app.post('/api/driver-advances', (req, res) => {
    if (!requirePerm(req, res, 'salary_advance', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const amountPaise = Number(body.amount_paise || 0);
    if (amountPaise <= 0) return res.status(400).json({ error: 'Amount must be > 0' });

    const accountId =
      body.account_id || db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-cash';
    const payId = newId('pay');
    db.payments.push({
      id: payId,
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      direction: 'out',
      party_type: 'driver',
      party_id: body.driver_id,
      amount_paise: amountPaise,
      pay_date: body.entry_date || todayDate(),
      mode: body.mode || 'Cash',
      account_id: accountId,
      tds_amount_paise: 0,
      deduction_amount_paise: 0,
      notes: `${body.purpose || 'Advance'} ${body.notes || ''}`.trim(),
    });
    const entry = appendDriverLedger(db, {
      business_id: businessId,
      driver_id: body.driver_id,
      entry_date: body.entry_date || todayDate(),
      entry_type: 'advance',
      description: `${body.purpose || 'Advance'}${body.notes ? ` · ${body.notes}` : ''}`,
      amount_paise: amountPaise,
      trip_id: body.trip_id || undefined,
      payment_id: payId,
    });
    db.account_entries.push({
      id: newId('ae'),
      business_id: businessId,
      account_id: accountId,
      entry_date: body.entry_date || todayDate(),
      direction: 'out',
      amount_paise: amountPaise,
      category: 'Driver Advance',
      source_type: 'payment',
      source_id: payId,
      notes: `Advance to driver`,
    });
    saveDb(db);
    res.status(201).json(entry);
  });

  app.post('/api/salaries/pay', (req, res) => {
    if (!requirePerm(req, res, 'salary_advance', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const netPayable = Number(body.net_payable_paise || 0);
    const advRecovery = Number(body.advance_recovery_paise || 0);

    const salary = {
      id: newId('sal'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      person_type: 'driver' as const,
      person_id: body.driver_id,
      month: body.month || todayDate().slice(0, 7),
      gross_paise: Number(body.gross_paise || 0),
      batta_paise: Number(body.batta_paise || 0),
      bonus_paise: Number(body.bonus_paise || 0),
      deductions_paise: Number(body.deductions_paise || 0),
      advance_recovery_paise: advRecovery,
      net_payable_paise: netPayable,
      paid_amount_paise: netPayable,
      status: 'paid' as const,
      notes: body.notes,
    };
    db.salaries.push(salary);

    // Salary expense once when generated (Part 9.3 Rule 5)
    db.expenses.push({
      id: newId('exp'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      scope: 'business',
      category_id: 'cat-salary',
      category_name: 'Staff salary',
      driver_id: body.driver_id,
      exp_date: todayDate(),
      amount_paise: salary.gross_paise - salary.deductions_paise,
      payment_mode: body.mode || 'Bank transfer',
      paid_by: 'Owner',
      source: 'salary',
      source_ref_id: salary.id,
      approval_status: 'approved',
      notes: `Salary ${salary.month}`,
    });

    if (advRecovery > 0) {
      appendDriverLedger(db, {
        business_id: businessId,
        driver_id: body.driver_id,
        entry_date: todayDate(),
        entry_type: 'recovery',
        description: `Advance recovered from ${salary.month} salary`,
        amount_paise: -advRecovery,
      });
    }

    if (netPayable > 0) {
      const accountId =
        body.account_id || db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-bank-hdfc';
      const payId = newId('pay');
      db.payments.push({
        id: payId,
        business_id: businessId,
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: userName,
        is_deleted: false,
        sync_version: 1,
        direction: 'out',
        party_type: 'driver',
        party_id: body.driver_id,
        amount_paise: netPayable,
        pay_date: todayDate(),
        mode: body.mode || 'Bank transfer',
        reference: body.reference,
        account_id: accountId,
        tds_amount_paise: 0,
        deduction_amount_paise: 0,
        notes: `Salary ${salary.month}`,
      });
      db.account_entries.push({
        id: newId('ae'),
        business_id: businessId,
        account_id: accountId,
        entry_date: todayDate(),
        direction: 'out',
        amount_paise: netPayable,
        category: 'Driver Salary',
        source_type: 'payment',
        source_id: payId,
        notes: `Salary paid for ${salary.month}`,
      });
    }

    saveDb(db);
    res.status(201).json(salary);
  });

  // Accounts, Cashbook, Fund Transfers (S-117 to S-121)
  app.post('/api/accounts', (req, res) => {
    if (!requirePerm(req, res, 'accounting', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const acc = {
      id: newId('acc'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      name: req.body.name,
      bank_name: req.body.bank_name,
      type: req.body.type || 'bank',
      opening_balance_paise: Number(req.body.opening_balance_paise || 0),
    };
    db.accounts.push(acc);
    saveDb(db);
    res.status(201).json(acc);
  });

  app.post('/api/accounts/entry', (req, res) => {
    if (!requirePerm(req, res, 'accounting', 'add')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const body = req.body || {};
    const entry = {
      id: newId('ae'),
      business_id: businessId,
      account_id: body.account_id,
      entry_date: body.entry_date || todayDate(),
      direction: body.direction || 'in',
      amount_paise: Number(body.amount_paise || 0),
      category: body.category || 'Capital / Other',
      source_type: 'manual' as const,
      source_id: newId('man'),
      party_name: body.party_name,
      notes: body.notes,
    };
    db.account_entries.push(entry);
    saveDb(db);
    res.status(201).json(entry);
  });

  app.post('/api/accounts/transfer', (req, res) => {
    if (!requirePerm(req, res, 'accounting', 'add')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const { from_account_id, to_account_id, amount_paise, entry_date } = req.body || {};
    const amt = Number(amount_paise || 0);
    if (!from_account_id || !to_account_id || from_account_id === to_account_id || amt <= 0) {
      return res.status(400).json({ error: 'Valid source, destination accounts and amount required' });
    }
    const txId = newId('trf');
    const dt = entry_date || todayDate();
    db.account_entries.push(
      {
        id: newId('ae'),
        business_id: businessId,
        account_id: from_account_id,
        entry_date: dt,
        direction: 'out',
        amount_paise: amt,
        category: 'Fund Transfer',
        source_type: 'transfer',
        source_id: txId,
        is_transfer: true,
        notes: 'Contra transfer out',
      },
      {
        id: newId('ae'),
        business_id: businessId,
        account_id: to_account_id,
        entry_date: dt,
        direction: 'in',
        amount_paise: amt,
        category: 'Fund Transfer',
        source_type: 'transfer',
        source_id: txId,
        is_transfer: true,
        notes: 'Contra transfer in',
      }
    );
    saveDb(db);
    res.json({ ok: true });
  });

  // Documents & Challans (S-131 to S-136)
  app.post('/api/documents', (req, res) => {
    if (!requirePerm(req, res, 'truck_documents', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const doc = {
      id: newId('doc'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      owner_type: body.owner_type || 'truck',
      owner_id: body.owner_id,
      doc_type: body.doc_type,
      doc_no: body.doc_no || '',
      issue_date: body.issue_date,
      expiry_date: body.expiry_date,
      file_url: body.file_url,
      version: Number(body.version || 1),
      renewal_cost_paise: Number(body.renewal_cost_paise || 0),
      reminder_days: [30, 15, 7, 1],
    };
    db.documents.push(doc);

    if (body.record_as_expense && doc.renewal_cost_paise > 0) {
      const expId = newId('exp');
      db.expenses.push({
        id: expId,
        business_id: businessId,
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: userName,
        is_deleted: false,
        sync_version: 1,
        scope: doc.owner_type === 'truck' ? 'truck' : 'business',
        category_id: doc.doc_type.includes('Insurance') ? 'cat-insurance' : 'cat-permit',
        category_name: doc.doc_type,
        truck_id: doc.owner_type === 'truck' ? doc.owner_id : undefined,
        exp_date: doc.issue_date || todayDate(),
        amount_paise: doc.renewal_cost_paise,
        payment_mode: 'Bank transfer',
        paid_by: 'Owner',
        source: 'document',
        source_ref_id: doc.id,
        approval_status: 'approved',
        notes: `Renewal: ${doc.doc_type} (${doc.doc_no})`,
      });
    }
    saveDb(db);
    res.status(201).json(doc);
  });

  app.post('/api/challans', (req, res) => {
    if (!requirePerm(req, res, 'expenses', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const challan = {
      id: newId('chl'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      truck_id: body.truck_id,
      driver_id: body.driver_id || undefined,
      challan_no: body.challan_no,
      challan_date: body.challan_date || todayDate(),
      amount_paise: Number(body.amount_paise || 0),
      status: body.status || 'Pending',
      borne_by: body.borne_by || 'Owner',
      reason: body.reason,
    };
    db.challans.push(challan);
    if (challan.borne_by === 'Driver' && challan.driver_id && challan.amount_paise > 0) {
      appendDriverLedger(db, {
        business_id: businessId,
        driver_id: challan.driver_id,
        entry_date: challan.challan_date,
        entry_type: 'fine',
        description: `RTO Challan ${challan.challan_no}`,
        amount_paise: challan.amount_paise,
      });
    }
    saveDb(db);
    res.status(201).json(challan);
  });

  // Invoices & Bilty (S-137 to S-142)
  app.post('/api/invoices', (req, res) => {
    if (!requirePerm(req, res, 'invoice_bilty', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const tripIds: string[] = body.trip_ids || [];
    const selectedTrips = db.trips.filter((t) => tripIds.includes(t.id) && !t.is_deleted);
    if (selectedTrips.length === 0) {
      return res.status(400).json({ error: 'Select at least one trip' });
    }
    const subtotal = selectedTrips.reduce((s, t) => s + calculateTotalFreight(t), 0);
    const gstMode = body.gst_mode || 'RCM';
    const gstRate = gstMode === '5%' ? 0.05 : gstMode === '12%' ? 0.12 : 0;
    const gstAmount = Math.round(subtotal * gstRate);
    const invoice: Invoice = {
      id: newId('inv'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      invoice_no: `INV-2026-${String(db.invoices.length + 90).padStart(3, '0')}`,
      customer_id: body.customer_id,
      invoice_date: body.invoice_date || todayDate(),
      due_date: body.due_date || todayDate(),
      gst_mode: gstMode,
      subtotal_paise: subtotal,
      gst_amount_paise: gstAmount,
      total_paise: subtotal + gstAmount,
      status: 'unpaid',
      terms: body.terms || 'Subject to Morbi jurisdiction.',
    };
    db.invoices.push(invoice);
    for (const tr of selectedTrips) {
      db.invoice_trips.push({
        id: newId('it'),
        invoice_id: invoice.id,
        trip_id: tr.id,
        amount_paise: calculateTotalFreight(tr),
      });
    }
    saveDb(db);
    res.status(201).json(invoice);
  });

  app.post('/api/bilties', (req, res) => {
    if (!requirePerm(req, res, 'invoice_bilty', 'add')) return;
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    const body = req.body || {};
    const biz = db.businesses.find((b) => b.id === businessId)!;
    const existing = db.bilties.find((b) => b.trip_id === body.trip_id && !b.is_deleted);
    if (existing) {
      Object.assign(existing, body, { updated_at: nowIso() });
      saveDb(db);
      return res.json(existing);
    }
    const lrNo = `${biz.bilty_prefix}-${biz.bilty_next_no}`;
    biz.bilty_next_no += 1;
    const bilty: Bilty = {
      id: newId('blt'),
      business_id: businessId,
      created_at: nowIso(),
      updated_at: nowIso(),
      created_by: userName,
      is_deleted: false,
      sync_version: 1,
      trip_id: body.trip_id,
      lr_no: lrNo,
      freight_terms: body.freight_terms || 'To be billed',
      gst_payer: body.gst_payer || 'Consignee',
      insurance_company: body.insurance_company,
      insurance_policy: body.insurance_policy,
      remarks: body.remarks,
      tracking_token: `trk-${lrNo.toLowerCase()}`,
      issued_at: todayDate(),
    };
    db.bilties.push(bilty);
    saveDb(db);
    res.status(201).json(bilty);
  });

  // Approvals Queue (S-145)
  app.post('/api/approvals/:kind/:id', (req, res) => {
    if (!requirePerm(req, res, 'approvals', 'edit')) return;
    const db = loadDb();
    const { businessId, userName, role } = getRequestContext(req);
    const { kind, id } = req.params;
    const { decision, reason, editedAmountPaise } = req.body || {};

    if (kind === 'fuel') {
      const entry = db.fuel_entries.find((f) => f.id === id && f.business_id === businessId);
      if (!entry) return res.status(404).json({ error: 'Fuel entry not found' });
      if (editedAmountPaise) entry.amount_paise = Number(editedAmountPaise);
      entry.approval_status = decision === 'reject' ? 'rejected' : 'approved';
      entry.rejection_reason = reason;
      entry.updated_at = nowIso();
      if (entry.approval_status === 'approved') {
        recomputeTruckFuelMileage(db, businessId, entry.truck_id);
        if (entry.payment_mode !== 'Credit at pump' && entry.paid_by === 'Owner') {
          const accId = db.accounts.find((a) => a.business_id === businessId)?.id || 'acc-cash';
          syncAccountEntryForExpense(db, {
            businessId,
            accountId: accId,
            date: entry.fuel_date,
            amountPaise: entry.amount_paise,
            category: 'Diesel',
            sourceType: 'expense',
            sourceId: entry.id,
            truckId: entry.truck_id,
          });
        }
        if (entry.paid_by === 'Driver cash' && entry.driver_id) {
          appendDriverLedger(db, {
            business_id: businessId,
            driver_id: entry.driver_id,
            entry_date: entry.fuel_date,
            entry_type: 'expense_by_driver',
            description: `Approved diesel slip (${entry.litres}L)`,
            amount_paise: -entry.amount_paise,
            trip_id: entry.trip_id,
          });
        }
      }
      addAuditLog(db, {
        business_id: businessId,
        user_name: userName,
        user_role: role,
        entity: 'fuel',
        entity_id: entry.id,
        action: decision === 'reject' ? 'reject' : 'approve',
        summary: `${decision === 'reject' ? 'Rejected' : 'Approved'} diesel entry ₹${entry.amount_paise / 100}`,
      });
      saveDb(db);
      return res.json(entry);
    }

    if (kind === 'expense') {
      const exp = db.expenses.find((e) => e.id === id && e.business_id === businessId);
      if (!exp) return res.status(404).json({ error: 'Expense not found' });
      if (editedAmountPaise) exp.amount_paise = Number(editedAmountPaise);
      exp.approval_status = decision === 'reject' ? 'rejected' : 'approved';
      exp.rejection_reason = reason;
      exp.updated_at = nowIso();
      if (exp.approval_status === 'approved' && exp.paid_by === 'Driver' && exp.driver_id) {
        appendDriverLedger(db, {
          business_id: businessId,
          driver_id: exp.driver_id,
          entry_date: exp.exp_date,
          entry_type: 'expense_by_driver',
          description: `Approved ${exp.category_name}`,
          amount_paise: -exp.amount_paise,
          trip_id: exp.trip_id,
        });
      }
      addAuditLog(db, {
        business_id: businessId,
        user_name: userName,
        user_role: role,
        entity: 'expense',
        entity_id: exp.id,
        action: decision === 'reject' ? 'reject' : 'approve',
        summary: `${decision === 'reject' ? 'Rejected' : 'Approved'} ${exp.category_name} ₹${exp.amount_paise / 100}`,
      });
      saveDb(db);
      return res.json(exp);
    }

    res.status(400).json({ error: 'Unknown approval kind' });
  });

  // Staff & Roles (S-146 to S-148)
  app.post('/api/staff', (req, res) => {
    if (!requirePerm(req, res, 'staff_roles', 'add')) return;
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    const body = req.body || {};
    const staff = {
      id: newId('bu'),
      business_id: businessId,
      user_id: newId('usr'),
      name: String(body.name || '').trim(),
      mobile: String(body.mobile || '').trim(),
      role: (body.role || 'manager') as UserRole,
      permissions_json: body.permissions_json || {},
      truck_access_json: body.truck_access_json || 'all',
      status: 'active' as const,
    };
    db.business_users.push(staff);
    saveDb(db);
    res.status(201).json(staff);
  });

  // Notifications
  app.post('/api/notifications/read-all', (req, res) => {
    const db = loadDb();
    const { businessId } = getRequestContext(req);
    db.notifications
      .filter((n) => n.business_id === businessId)
      .forEach((n) => {
        n.is_read = true;
      });
    saveDb(db);
    res.json({ ok: true });
  });

  // Offline Sync batch endpoint (Part 8.4 Rule 5)
  app.post('/api/sync', (req, res) => {
    const { items } = req.body || {};
    const db = loadDb();
    const { businessId, userName } = getRequestContext(req);
    let synced = 0;
    if (Array.isArray(items)) {
      for (const item of items) {
        if (item.type === 'fuel' && !db.fuel_entries.some((f) => f.id === item.payload?.id)) {
          db.fuel_entries.push({
            ...item.payload,
            business_id: businessId,
            created_by: userName,
            created_at: nowIso(),
            updated_at: nowIso(),
            is_deleted: false,
            sync_version: 1,
          });
          recomputeTruckFuelMileage(db, businessId, item.payload.truck_id);
          synced++;
        } else if (item.type === 'expense' && !db.expenses.some((e) => e.id === item.payload?.id)) {
          db.expenses.push({
            ...item.payload,
            business_id: businessId,
            created_by: userName,
            created_at: nowIso(),
            updated_at: nowIso(),
            is_deleted: false,
            sync_version: 1,
          });
          synced++;
        }
      }
      saveDb(db);
    }
    res.json({ synced });
  });

  // Full Backup Export (S-167)
  app.get('/api/backup/export', (req, res) => {
    if (!requirePerm(req, res, 'settings', 'view')) return;
    const db = loadDb();
    res.setHeader('Content-Disposition', 'attachment; filename="truckkhata-backup.json"');
    res.json(db);
  });

  // Vite middleware in dev or static files in prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TruckKhata server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
