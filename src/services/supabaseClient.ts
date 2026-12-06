import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

// Bidirectional mapping between local SQLite schema table names and clean Supabase schema names
export const LOCAL_TO_CLOUD_TABLE: Record<string, string> = {
  settings: 'shop_settings',
  categories: 'categories',
  units: 'units',
  locations: 'locations',
  products: 'products',
  product_variants: 'product_variants',
  inventory_stock: 'inventory_stock',
  price_history: 'price_history',
  party_categories: 'party_categories',
  parties: 'parties',
  party_ledger: 'party_ledger',
  purchases: 'purchases',
  purchase_items: 'purchase_items',
  invoices: 'bills',
  invoice_items: 'bill_items',
  invoice_payments: 'collections',
  supplier_payments: 'supplier_payments',
  expenses: 'expenses',
  expense_categories: 'expense_categories',
  payables: 'payables',
  payable_payments: 'payable_payments',
  payment_methods: 'payment_methods',
};

export const CLOUD_TO_LOCAL_TABLE: Record<string, string> = Object.fromEntries(
  Object.entries(LOCAL_TO_CLOUD_TABLE).map(([localTbl, cloudTbl]) => [cloudTbl, localTbl])
);

// Ordered parent-first so foreign key / relational imports succeed smoothly
export const ALL_SYNC_TABLES_IN_ORDER: string[] = [
  'settings',
  'categories',
  'units',
  'locations',
  'products',
  'product_variants',
  'inventory_stock',
  'price_history',
  'party_categories',
  'parties',
  'party_ledger',
  'purchases',
  'purchase_items',
  'invoices',
  'invoice_items',
  'invoice_payments',
  'supplier_payments',
  'expense_categories',
  'expenses',
  'payables',
  'payable_payments',
  'payment_methods',
];
