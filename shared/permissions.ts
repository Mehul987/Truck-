import type { UserRole } from './types';

export type ModuleKey =
  | 'dashboard'
  | 'trucks'
  | 'truck_documents'
  | 'drivers'
  | 'trips'
  | 'freight_amount'
  | 'diesel'
  | 'expenses'
  | 'maintenance'
  | 'customers'
  | 'suppliers'
  | 'payments'
  | 'salary_advance'
  | 'accounting'
  | 'reports'
  | 'invoice_bilty'
  | 'gps'
  | 'staff_roles'
  | 'approvals'
  | 'audit_log'
  | 'settings';

export type ActionKey = 'view' | 'add' | 'edit' | 'delete';

type PermSet = Record<ActionKey, boolean>;

const FULL: PermSet = { view: true, add: true, edit: true, delete: true };
const VAE: PermSet = { view: true, add: true, edit: true, delete: false };
const VIEW_ONLY: PermSet = { view: true, add: false, edit: false, delete: false };
const NONE: PermSet = { view: false, add: false, edit: false, delete: false };

export const ROLE_PERMISSION_MATRIX: Record<UserRole, Record<ModuleKey, PermSet>> = {
  owner: {
    dashboard: VIEW_ONLY,
    trucks: FULL,
    truck_documents: FULL,
    drivers: FULL,
    trips: FULL,
    freight_amount: VIEW_ONLY,
    diesel: FULL,
    expenses: FULL,
    maintenance: FULL,
    customers: FULL,
    suppliers: FULL,
    payments: FULL,
    salary_advance: FULL,
    accounting: FULL,
    reports: VIEW_ONLY,
    invoice_bilty: FULL,
    gps: VIEW_ONLY,
    staff_roles: FULL,
    approvals: VAE,
    audit_log: VIEW_ONLY,
    settings: FULL,
  },
  manager: {
    dashboard: VIEW_ONLY,
    trucks: VAE,
    truck_documents: VAE,
    drivers: VAE,
    trips: VAE,
    freight_amount: VIEW_ONLY,
    diesel: VAE,
    expenses: VAE,
    maintenance: VAE,
    customers: VAE,
    suppliers: VAE,
    payments: { view: true, add: true, edit: false, delete: false },
    salary_advance: { view: true, add: true, edit: false, delete: false },
    accounting: NONE,
    reports: VIEW_ONLY,
    invoice_bilty: VAE,
    gps: VIEW_ONLY,
    staff_roles: NONE,
    approvals: VAE,
    audit_log: NONE,
    settings: NONE,
  },
  accountant: {
    dashboard: VIEW_ONLY,
    trucks: VIEW_ONLY,
    truck_documents: VIEW_ONLY,
    drivers: VIEW_ONLY,
    trips: VIEW_ONLY,
    freight_amount: VIEW_ONLY,
    diesel: VIEW_ONLY,
    expenses: VAE,
    maintenance: VIEW_ONLY,
    customers: VAE,
    suppliers: VAE,
    payments: VAE,
    salary_advance: VAE,
    accounting: VAE,
    reports: VIEW_ONLY,
    invoice_bilty: VAE,
    gps: NONE,
    staff_roles: NONE,
    approvals: VIEW_ONLY,
    audit_log: VIEW_ONLY,
    settings: { view: true, add: false, edit: false, delete: false },
  },
  driver: {
    dashboard: NONE,
    trucks: VIEW_ONLY,
    truck_documents: VIEW_ONLY,
    drivers: VIEW_ONLY,
    trips: VIEW_ONLY,
    freight_amount: NONE,
    diesel: { view: true, add: true, edit: false, delete: false },
    expenses: { view: true, add: true, edit: false, delete: false },
    maintenance: { view: true, add: true, edit: false, delete: false },
    customers: NONE,
    suppliers: NONE,
    payments: NONE,
    salary_advance: VIEW_ONLY,
    accounting: NONE,
    reports: NONE,
    invoice_bilty: VIEW_ONLY,
    gps: VIEW_ONLY,
    staff_roles: NONE,
    approvals: NONE,
    audit_log: NONE,
    settings: { view: true, add: false, edit: true, delete: false },
  },
};

export function canPerform(
  role: UserRole,
  module: ModuleKey,
  action: ActionKey,
  overrides?: Record<string, Record<string, boolean>>
): boolean {
  if (overrides?.[module]?.[action] !== undefined) {
    return overrides[module][action];
  }
  return ROLE_PERMISSION_MATRIX[role]?.[module]?.[action] ?? false;
}
