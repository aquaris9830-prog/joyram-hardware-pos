export const CREATE_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY,
  shop_name TEXT NOT NULL,
  address TEXT NOT NULL,
  phone1 TEXT NOT NULL,
  phone2 TEXT,
  email TEXT,
  gstin TEXT,
  terms TEXT,
  upi_id TEXT,
  app_password_hash TEXT NOT NULL,
  security_question TEXT NOT NULL,
  security_answer TEXT NOT NULL,
  theme TEXT NOT NULL DEFAULT 'light',
  prefix_sales_invoice TEXT NOT NULL DEFAULT 'SI-',
  prefix_tax_invoice TEXT NOT NULL DEFAULT 'TI-',
  prefix_order TEXT NOT NULL DEFAULT 'ORD-',
  prefix_estimate TEXT NOT NULL DEFAULT 'EST-',
  next_si_seq INTEGER NOT NULL DEFAULT 101,
  next_ti_seq INTEGER NOT NULL DEFAULT 101,
  next_ord_seq INTEGER NOT NULL DEFAULT 101,
  next_est_seq INTEGER NOT NULL DEFAULT 101,
  round_off_default INTEGER NOT NULL DEFAULT 1,
  bank_name TEXT DEFAULT 'HDFC Bank',
  bank_account_no TEXT DEFAULT '50200012345678',
  bank_ifsc TEXT DEFAULT 'HDFC0001234',
  bank_branch TEXT DEFAULT 'Station Road Branch',
  state_name TEXT DEFAULT 'Delhi',
  state_code TEXT DEFAULT '07',
  gstin_api_key TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id TEXT,
  description TEXT,
  hsn_code TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS units (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  abbreviation TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL,
  hsn_code TEXT NOT NULL,
  gst_rate REAL NOT NULL DEFAULT 18.0,
  tax_inclusive INTEGER NOT NULL DEFAULT 1,
  description TEXT,
  is_paint_base INTEGER NOT NULL DEFAULT 0,
  low_stock_alert_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories (id)
);

CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  pack_size TEXT NOT NULL,
  base_unit TEXT NOT NULL DEFAULT 'Pieces',
  secondary_unit TEXT NOT NULL DEFAULT 'Carton',
  conversion_factor REAL NOT NULL DEFAULT 1.0,
  has_secondary_unit INTEGER NOT NULL DEFAULT 1,
  purchase_price REAL NOT NULL DEFAULT 0.0,
  wholesale_price REAL NOT NULL DEFAULT 0.0,
  retail_price REAL NOT NULL DEFAULT 0.0,
  tax_inclusive INTEGER NOT NULL DEFAULT 1,
  low_stock_threshold REAL NOT NULL DEFAULT 5.0,
  low_stock_alert_enabled INTEGER NOT NULL DEFAULT 1,
  sku_barcode TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS inventory_stock (
  id TEXT PRIMARY KEY,
  variant_id TEXT NOT NULL,
  location_id TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0.0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE CASCADE,
  FOREIGN KEY (location_id) REFERENCES locations (id)
);

CREATE TABLE IF NOT EXISTS price_history (
  id TEXT PRIMARY KEY,
  variant_id TEXT NOT NULL,
  date TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  purchase_price REAL NOT NULL,
  bill_reference TEXT,
  notes TEXT,
  FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS party_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS parties (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT,
  gstin TEXT,
  party_type TEXT NOT NULL DEFAULT 'Customer',
  opening_balance REAL NOT NULL DEFAULT 0.0,
  current_balance REAL NOT NULL DEFAULT 0.0,
  payment_reminder_days INTEGER DEFAULT 0,
  reminder_due_date TEXT,
  scheduled_pay_amount REAL DEFAULT 0.0,
  notes TEXT,
  description TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS party_ledger (
  id TEXT PRIMARY KEY,
  party_id TEXT NOT NULL,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  reference_no TEXT,
  debit REAL NOT NULL DEFAULT 0.0,
  credit REAL NOT NULL DEFAULT 0.0,
  balance REAL NOT NULL DEFAULT 0.0,
  payment_mode TEXT,
  notes TEXT,
  FOREIGN KEY (party_id) REFERENCES parties (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  bill_no TEXT NOT NULL,
  date TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  supplier_gstin TEXT,
  total_taxable REAL NOT NULL DEFAULT 0.0,
  total_gst_input REAL NOT NULL DEFAULT 0.0,
  discount REAL NOT NULL DEFAULT 0.0,
  extra_charges REAL NOT NULL DEFAULT 0.0,
  round_off REAL NOT NULL DEFAULT 0.0,
  grand_total REAL NOT NULL DEFAULT 0.0,
  amount_paid REAL NOT NULL DEFAULT 0.0,
  balance_due REAL NOT NULL DEFAULT 0.0,
  payment_status TEXT NOT NULL DEFAULT 'PAID',
  due_date TEXT,
  scheduled_pay_amount REAL DEFAULT 0.0,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  purchase_mode TEXT NOT NULL DEFAULT 'GST',
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  variant_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category_name TEXT,
  hsn_code TEXT,
  pack_size TEXT NOT NULL,
  location_id TEXT NOT NULL,
  location_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity REAL NOT NULL,
  base_quantity REAL NOT NULL,
  rate REAL NOT NULL,
  selling_rate REAL NOT NULL DEFAULT 0.0,
  gst_rate REAL NOT NULL DEFAULT 18.0,
  gst_amount REAL NOT NULL DEFAULT 0.0,
  total REAL NOT NULL,
  FOREIGN KEY (purchase_id) REFERENCES purchases (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  invoice_type TEXT NOT NULL,
  invoice_number TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  party_id TEXT,
  party_name TEXT NOT NULL,
  party_phone TEXT,
  party_address TEXT,
  shipping_name TEXT,
  shipping_phone TEXT,
  shipping_address TEXT,
  party_gstin TEXT,
  place_of_supply TEXT,
  subtotal REAL NOT NULL DEFAULT 0.0,
  discount_type TEXT NOT NULL DEFAULT 'FLAT',
  discount_val REAL NOT NULL DEFAULT 0.0,
  discount_amount REAL NOT NULL DEFAULT 0.0,
  cgst_amount REAL NOT NULL DEFAULT 0.0,
  sgst_amount REAL NOT NULL DEFAULT 0.0,
  igst_amount REAL NOT NULL DEFAULT 0.0,
  total_tax REAL NOT NULL DEFAULT 0.0,
  round_off REAL NOT NULL DEFAULT 0.0,
  grand_total REAL NOT NULL DEFAULT 0.0,
  previous_due_added REAL NOT NULL DEFAULT 0.0,
  amount_paid REAL NOT NULL DEFAULT 0.0,
  balance_due REAL NOT NULL DEFAULT 0.0,
  potential_profit REAL NOT NULL DEFAULT 0.0,
  realized_profit REAL NOT NULL DEFAULT 0.0,
  unrealized_profit REAL NOT NULL DEFAULT 0.0,
  due_date TEXT,
  due_amount REAL NOT NULL DEFAULT 0.0,
  is_draft INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'UNPAID',
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  converted_to_id TEXT,
  converted_to_type TEXT,
  notes TEXT,
  return_amount REAL NOT NULL DEFAULT 0.0,
  return_items_json TEXT,
  return_notes TEXT,
  follow_up_date TEXT,
  follow_up_note TEXT,
  follow_up_dismissed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  variant_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  pack_size TEXT NOT NULL,
  hsn_code TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit TEXT NOT NULL,
  cost_price REAL NOT NULL DEFAULT 0.0,
  rate REAL NOT NULL DEFAULT 0.0,
  tax_inclusive INTEGER NOT NULL DEFAULT 1,
  is_paint_base INTEGER NOT NULL DEFAULT 0,
  color_code TEXT,
  stainer_price REAL NOT NULL DEFAULT 0.0,
  bundled_rate REAL NOT NULL DEFAULT 0.0,
  gst_rate REAL NOT NULL DEFAULT 18.0,
  gst_amount REAL NOT NULL DEFAULT 0.0,
  discount REAL NOT NULL DEFAULT 0.0,
  total REAL NOT NULL,
  custom_fields_json TEXT,
  FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS invoice_payments (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  party_id TEXT,
  party_name TEXT NOT NULL,
  payment_date TEXT NOT NULL,
  amount REAL NOT NULL,
  realized_profit REAL NOT NULL DEFAULT 0.0,
  is_previous_due_recovery INTEGER NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  notes TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS supplier_payments (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  purchase_id TEXT,
  bill_no TEXT,
  payment_date TEXT NOT NULL,
  amount REAL NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  notes TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (supplier_id) REFERENCES parties (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  paid_to TEXT NOT NULL,
  amount REAL NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expense_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS payables (
  id TEXT PRIMARY KEY,
  entity_name TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'Supplier', -- 'Supplier' | 'Manufacturer' | 'Company'
  amount_to_pay REAL NOT NULL DEFAULT 0.0,
  amount_paid REAL NOT NULL DEFAULT 0.0,
  balance_due REAL NOT NULL DEFAULT 0.0,
  due_date TEXT NOT NULL,
  due_days INTEGER DEFAULT 0,
  bill_reference TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING', -- 'PENDING' | 'PARTIAL' | 'PAID'
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payable_payments (
  id TEXT PRIMARY KEY,
  payable_id TEXT NOT NULL,
  entity_name TEXT NOT NULL,
  payment_date TEXT NOT NULL,
  amount REAL NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'Bank Transfer',
  notes TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (payable_id) REFERENCES payables (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payment_methods (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_variants_barcode ON product_variants(sku_barcode);
CREATE INDEX IF NOT EXISTS idx_parties_name ON parties(name);
CREATE INDEX IF NOT EXISTS idx_parties_phone ON parties(phone);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(date);
CREATE INDEX IF NOT EXISTS idx_invoices_party ON invoices(party_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payables_due_date ON payables(due_date);
CREATE INDEX IF NOT EXISTS idx_payables_balance ON payables(balance_due);
`;
