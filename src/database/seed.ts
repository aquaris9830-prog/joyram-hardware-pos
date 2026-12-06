export const SEED_DATA_SQL = `
-- Default App Settings
INSERT OR IGNORE INTO settings (
  id, shop_name, address, phone1, phone2, email, gstin, terms, upi_id,
  app_password_hash, security_question, security_answer, theme,
  prefix_sales_invoice, prefix_tax_invoice, prefix_order, prefix_estimate,
  next_si_seq, next_ti_seq, next_ord_seq, next_est_seq, round_off_default,
  bank_name, bank_account_no, bank_ifsc, bank_branch, state_name, state_code,
  created_at, updated_at
) VALUES (
  1,
  'ColorCraft Paints & Hardware Store',
  'Shop #12-14, Ground Floor, Central Market Complex, Station Road',
  '+91 98765 43210',
  '+91 91234 56789',
  'contact@colorcraftpaint.com',
  '07AAAAA0000A1Z5',
  '1. Goods once sold will not be accepted back without bill.\\n2. Tinted/Custom shade paints cannot be exchanged or returned.\\n3. Interest @18% p.a. charged on bills delayed beyond 15 days.',
  'colorcraft@okaxis',
  'admin',
  'What is the store lucky code or location name?',
  'shop77',
  'light',
  'SI-',
  'TI-',
  'ORD-',
  'EST-',
  101,
  101,
  101,
  101,
  1,
  'HDFC Bank',
  '50200012345678',
  'HDFC0001234',
  'Station Road Branch',
  'Delhi',
  '07',
  datetime('now'),
  datetime('now')
);

-- Locations
INSERT OR IGNORE INTO locations (id, name, is_default) VALUES
('loc_shop', 'Shop', 1),
('loc_godown', 'Godown', 0);

-- Units
INSERT OR IGNORE INTO units (id, name, abbreviation) VALUES
('unit_pcs', 'Pieces', 'pcs'),
('unit_ctn', 'Carton', 'ctn'),
('unit_kg', 'Kilogram', 'kg'),
('unit_ltr', 'Liter', 'ltr'),
('unit_mtr', 'Meter', 'mtr'),
('unit_ft', 'Feet', 'ft'),
('unit_bdl', 'Bundle', 'bdl'),
('unit_box', 'Box', 'box'),
('unit_bag', 'Bag', 'bag');

-- Multi-Level Category Tree (Unlimited Nesting)
-- Root 1: Paint Items
INSERT OR IGNORE INTO categories (id, name, parent_id, description, created_at) VALUES
('cat_paint_items', 'Paint Items', NULL, 'Paints, primers, bases, stainers and surface preparation', datetime('now')),
('cat_paint_base', 'Paint Base', 'cat_paint_items', 'Bases for computerised tinting machines', datetime('now')),
('cat_stainers', 'Stainers', 'cat_paint_items', 'Universal tinting stainers and color concentrates', datetime('now')),
('cat_putty', 'Putty', 'cat_paint_items', 'Wall putty and surface fillers', datetime('now')),
('cat_oil_paints', 'Oil Paints', 'cat_paint_items', 'Enamel paints and wood finish oils', datetime('now')),
('cat_primers', 'Primers', 'cat_paint_items', 'Interior and exterior wall primers', datetime('now'));

-- Root 2: Hardware Items
INSERT OR IGNORE INTO categories (id, name, parent_id, description, created_at) VALUES
('cat_hardware_items', 'Hardware Items', NULL, 'Tools, rollers, brushes, abrasives and fasteners', datetime('now')),
('cat_tools', 'Brushes & Rollers', 'cat_hardware_items', 'Painting tools, rollers, trays and brushes', datetime('now')),
('cat_fasteners', 'Nails, Screws & Fasteners', 'cat_hardware_items', 'Wall anchors, screws, bolts and hardware fittings', datetime('now'));

-- Root 3: Pipe Items
INSERT OR IGNORE INTO categories (id, name, parent_id, description, created_at) VALUES
('cat_pipe_items', 'Pipe Items', NULL, 'Pipes, plumbing accessories and fittings', datetime('now')),
('cat_pvc_pipes', 'PVC & CPVC Pipes', 'cat_pipe_items', 'Rigid plumbing pipes and conduits', datetime('now')),
('cat_pipe_fittings', 'Pipe Fittings & Valves', 'cat_pipe_items', 'Elbows, tees, sockets, unions and brass valves', datetime('now'));

-- Expense Categories
INSERT OR IGNORE INTO expense_categories (id, name) VALUES
('exp_elec', 'Electricity Bill'),
('exp_van', 'Van Rent / Transport'),
('exp_labor', 'Staff / Labor Payment'),
('exp_tea', 'Tea / Refreshments'),
('exp_maint', 'Shop Maintenance'),
('exp_stat', 'Stationery / Printing'),
('exp_misc', 'Miscellaneous Expenses');

-- Default Parties
INSERT OR IGNORE INTO parties (id, name, phone, email, address, gstin, party_type, opening_balance, current_balance, payment_reminder_days, reminder_due_date, scheduled_pay_amount, notes, created_at) VALUES
('pty_1', 'Rajesh Sharma', '+91 98220 11223', 'rajesh.sharma@example.com', 'Flat 402, Sunshine Heights, City Center', '', 'Customer', 1200.0, 1200.0, 0, NULL, 0.0, 'Regular customer, renovated 3BHK flat', datetime('now')),
('pty_2', 'Vikram Master Painter', '+91 99887 76655', 'vikram.contractor@example.com', 'Near Old Bus Stand, Labor Colony', '', 'Painter', 3500.0, 3500.0, 0, NULL, 0.0, 'Professional painter contractor - eligible for painter commission', datetime('now')),
('pty_3', 'Jai Balaji Hardware & Paints', '+91 94112 33445', 'info@jaibalaji.com', 'Wholesale Market, Sector 4', '07BBBBB1111B2Z4', 'Shopkeeper (B2B/Dealer)', -12500.0, -12500.0, 0, NULL, 0.0, 'Dealer / Reseller for bulk stock', datetime('now')),
('pty_4', 'Sunil Gupta Builder', '+91 98111 22334', 'sunil@guptaconstructions.in', 'Site #9, Green Avenue Enclave', '07CCCCC2222C3Z1', 'Customer', 0.0, 0.0, 0, NULL, 0.0, 'Commercial civil contractor', datetime('now')),
('pty_sup1', 'Berger Paints India Ltd', '+91 98300 12345', 'orders@bergerindia.com', 'Industrial Area, Park Street Depot', '19AAACB0000B1Z2', 'Supplier', -45000.0, -45000.0, 0, NULL, 0.0, 'Authorized Paint Manufacturer Supplier Depot', datetime('now')),
('pty_sup2', 'Sri Sai Enterprise', '+91 98221 44556', 'sales@srisaienterprise.com', 'Wholesale Hardware Gali, Godown #4', '19AAACS1111S1Z8', 'Supplier', -18500.0, -18500.0, 0, NULL, 0.0, 'Distributor for PVC pipes, fittings, rollers and brushes', datetime('now'));

-- Sample Products & Multi-Pack Variants

-- Product 1: Snow White Gloss Enamel (Oil Paints)
INSERT OR IGNORE INTO products (id, name, category_id, hsn_code, gst_rate, description, is_paint_base, created_at) VALUES
('prod_snow_white', 'Snow White Gloss Enamel', 'cat_oil_paints', '3208', 18.0, 'Premium high-gloss synthetic enamel for wood and metal surfaces', 0, datetime('now'));

INSERT OR IGNORE INTO product_variants (id, product_id, pack_size, base_unit, secondary_unit, conversion_factor, purchase_price, wholesale_price, retail_price, low_stock_threshold, sku_barcode, created_at) VALUES
('var_sw_4l', 'prod_snow_white', '4 L', 'Pieces', 'Carton', 2.0, 1100.0, 1250.0, 1350.0, 5.0, 'SW-4L', datetime('now')),
('var_sw_1l', 'prod_snow_white', '1 L', 'Pieces', 'Carton', 6.0, 290.0, 340.0, 380.0, 10.0, 'SW-1L', datetime('now')),
('var_sw_500ml', 'prod_snow_white', '500 ml', 'Pieces', 'Carton', 8.0, 155.0, 185.0, 210.0, 12.0, 'SW-500ML', datetime('now')),
('var_sw_200ml', 'prod_snow_white', '200 ml', 'Pieces', 'Carton', 12.0, 70.0, 85.0, 100.0, 15.0, 'SW-200ML', datetime('now')),
('var_sw_100ml', 'prod_snow_white', '100 ml', 'Pieces', 'Carton', 24.0, 40.0, 50.0, 60.0, 20.0, 'SW-100ML', datetime('now')),
('var_sw_50ml', 'prod_snow_white', '50 ml', 'Pieces', 'Carton', 36.0, 25.0, 30.0, 38.0, 25.0, 'SW-50ML', datetime('now'));

-- Stock for Snow White variants
INSERT OR IGNORE INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES
('stk_sw_4l_shop', 'var_sw_4l', 'loc_shop', 12.0, datetime('now')),
('stk_sw_4l_godown', 'var_sw_4l', 'loc_godown', 24.0, datetime('now')),
('stk_sw_1l_shop', 'var_sw_1l', 'loc_shop', 25.0, datetime('now')),
('stk_sw_1l_godown', 'var_sw_1l', 'loc_godown', 50.0, datetime('now')),
('stk_sw_500ml_shop', 'var_sw_500ml', 'loc_shop', 30.0, datetime('now')),
('stk_sw_500ml_godown', 'var_sw_500ml', 'loc_godown', 40.0, datetime('now')),
('stk_sw_200ml_shop', 'var_sw_200ml', 'loc_shop', 18.0, datetime('now')),
('stk_sw_200ml_godown', 'var_sw_200ml', 'loc_godown', 60.0, datetime('now')),
('stk_sw_100ml_shop', 'var_sw_100ml', 'loc_shop', 35.0, datetime('now')),
('stk_sw_100ml_godown', 'var_sw_100ml', 'loc_godown', 80.0, datetime('now')),
('stk_sw_50ml_shop', 'var_sw_50ml', 'loc_shop', 22.0, datetime('now')),
('stk_sw_50ml_godown', 'var_sw_50ml', 'loc_godown', 50.0, datetime('now'));

-- Price History for Snow White 1 L & 500 ml
INSERT OR IGNORE INTO price_history (id, variant_id, date, supplier_name, purchase_price, bill_reference, notes) VALUES
('ph_1', 'var_sw_1l', '2026-09-10', 'Jai Balaji Hardware & Paints', 275.0, 'PUR-2026-081', 'Initial bulk purchase rate'),
('ph_2', 'var_sw_1l', '2026-10-05', 'Jai Balaji Hardware & Paints', 290.0, 'PUR-2026-112', 'Supplier rate hike of ₹15'),
('ph_3', 'var_sw_500ml', '2026-09-15', 'Jai Balaji Hardware & Paints', 148.0, 'PUR-2026-092', 'Monsoon offer purchase'),
('ph_4', 'var_sw_500ml', '2026-10-12', 'Jai Balaji Hardware & Paints', 155.0, 'PUR-2026-118', 'Standard purchase');

-- Product 2: WeatherShield Exterior Emulsion Base (Paint Base)
INSERT OR IGNORE INTO products (id, name, category_id, hsn_code, gst_rate, description, is_paint_base, created_at) VALUES
('prod_weathershield_base', 'WeatherShield Exterior Emulsion Base', 'cat_paint_base', '3209', 18.0, 'High durability exterior base formulated for computerised shade tinting', 1, datetime('now'));

INSERT OR IGNORE INTO product_variants (id, product_id, pack_size, base_unit, secondary_unit, conversion_factor, purchase_price, wholesale_price, retail_price, low_stock_threshold, sku_barcode, created_at) VALUES
('var_ws_20l', 'prod_weathershield_base', '20 L', 'Pieces', 'Carton', 1.0, 4200.0, 4800.0, 5400.0, 3.0, 'WS-20L', datetime('now')),
('var_ws_10l', 'prod_weathershield_base', '10 L', 'Pieces', 'Carton', 1.0, 2200.0, 2550.0, 2850.0, 4.0, 'WS-10L', datetime('now')),
('var_ws_4l', 'prod_weathershield_base', '4 L', 'Pieces', 'Carton', 4.0, 950.0, 1120.0, 1280.0, 6.0, 'WS-4L', datetime('now')),
('var_ws_1l', 'prod_weathershield_base', '1 L', 'Pieces', 'Carton', 6.0, 260.0, 310.0, 360.0, 8.0, 'WS-1L', datetime('now'));

INSERT OR IGNORE INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES
('stk_ws_20l_shop', 'var_ws_20l', 'loc_shop', 4.0, datetime('now')),
('stk_ws_20l_godown', 'var_ws_20l', 'loc_godown', 10.0, datetime('now')),
('stk_ws_10l_shop', 'var_ws_10l', 'loc_shop', 6.0, datetime('now')),
('stk_ws_10l_godown', 'var_ws_10l', 'loc_godown', 14.0, datetime('now')),
('stk_ws_4l_shop', 'var_ws_4l', 'loc_shop', 12.0, datetime('now')),
('stk_ws_4l_godown', 'var_ws_4l', 'loc_godown', 25.0, datetime('now')),
('stk_ws_1l_shop', 'var_ws_1l', 'loc_shop', 15.0, datetime('now')),
('stk_ws_1l_godown', 'var_ws_1l', 'loc_godown', 30.0, datetime('now'));

-- Product 3: Royal Luxury Interior Emulsion Base White (Paint Base)
INSERT OR IGNORE INTO products (id, name, category_id, hsn_code, gst_rate, description, is_paint_base, created_at) VALUES
('prod_royal_base', 'Royal Luxury Interior Emulsion Base White', 'cat_paint_base', '3209', 18.0, 'Silky sheen luxury interior tint base', 1, datetime('now'));

INSERT OR IGNORE INTO product_variants (id, product_id, pack_size, base_unit, secondary_unit, conversion_factor, purchase_price, wholesale_price, retail_price, low_stock_threshold, sku_barcode, created_at) VALUES
('var_ry_20l', 'prod_royal_base', '20 L', 'Pieces', 'Carton', 1.0, 5100.0, 5900.0, 6600.0, 2.0, 'RY-20L', datetime('now')),
('var_ry_10l', 'prod_royal_base', '10 L', 'Pieces', 'Carton', 1.0, 2700.0, 3100.0, 3500.0, 4.0, 'RY-10L', datetime('now')),
('var_ry_4l', 'prod_royal_base', '4 L', 'Pieces', 'Carton', 4.0, 1150.0, 1350.0, 1550.0, 5.0, 'RY-4L', datetime('now')),
('var_ry_1l', 'prod_royal_base', '1 L', 'Pieces', 'Carton', 6.0, 320.0, 380.0, 440.0, 8.0, 'RY-1L', datetime('now'));

INSERT OR IGNORE INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES
('stk_ry_20l_shop', 'var_ry_20l', 'loc_shop', 2.0, datetime('now')),
('stk_ry_20l_godown', 'var_ry_20l', 'loc_godown', 8.0, datetime('now')),
('stk_ry_4l_shop', 'var_ry_4l', 'loc_shop', 10.0, datetime('now')),
('stk_ry_4l_godown', 'var_ry_4l', 'loc_godown', 18.0, datetime('now'));

-- Product 4: Universal Stainer Fast Yellow
INSERT OR IGNORE INTO products (id, name, category_id, hsn_code, gst_rate, description, is_paint_base, created_at) VALUES
('prod_stainer_yellow', 'Universal Stainer Fast Yellow', 'cat_stainers', '3208', 18.0, 'High tinting strength universal colorant for emulsions and enamels', 0, datetime('now'));

INSERT OR IGNORE INTO product_variants (id, product_id, pack_size, base_unit, secondary_unit, conversion_factor, purchase_price, wholesale_price, retail_price, low_stock_threshold, sku_barcode, created_at) VALUES
('var_sy_200ml', 'prod_stainer_yellow', '200 ml', 'Pieces', 'Carton', 10.0, 95.0, 115.0, 135.0, 10.0, 'SY-200ML', datetime('now')),
('var_sy_100ml', 'prod_stainer_yellow', '100 ml', 'Pieces', 'Carton', 20.0, 55.0, 68.0, 80.0, 15.0, 'SY-100ML', datetime('now')),
('var_sy_50ml', 'prod_stainer_yellow', '50 ml', 'Pieces', 'Carton', 30.0, 32.0, 42.0, 50.0, 20.0, 'SY-50ML', datetime('now'));

INSERT OR IGNORE INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES
('stk_sy_200ml_shop', 'var_sy_200ml', 'loc_shop', 25.0, datetime('now')),
('stk_sy_100ml_shop', 'var_sy_100ml', 'loc_shop', 30.0, datetime('now')),
('stk_sy_50ml_shop', 'var_sy_50ml', 'loc_shop', 40.0, datetime('now'));

-- Product 5: Acrylic Wall Putty White
INSERT OR IGNORE INTO products (id, name, category_id, hsn_code, gst_rate, description, is_paint_base, created_at) VALUES
('prod_wall_putty', 'TruCare Acrylic Wall Putty White', 'cat_putty', '3214', 18.0, 'Water resistant white cement based polymer modified putty', 0, datetime('now'));

INSERT OR IGNORE INTO product_variants (id, product_id, pack_size, base_unit, secondary_unit, conversion_factor, purchase_price, wholesale_price, retail_price, low_stock_threshold, sku_barcode, created_at) VALUES
('var_wp_20kg', 'prod_wall_putty', '20 Kg Bag', 'Pieces', 'Carton', 1.0, 620.0, 710.0, 800.0, 10.0, 'WP-20KG', datetime('now')),
('var_wp_5kg', 'prod_wall_putty', '5 Kg Pack', 'Pieces', 'Carton', 4.0, 180.0, 210.0, 245.0, 8.0, 'WP-5KG', datetime('now')),
('var_wp_1kg', 'prod_wall_putty', '1 Kg Pack', 'Pieces', 'Carton', 12.0, 45.0, 55.0, 65.0, 15.0, 'WP-1KG', datetime('now'));

INSERT OR IGNORE INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES
('stk_wp_20kg_shop', 'var_wp_20kg', 'loc_shop', 15.0, datetime('now')),
('stk_wp_20kg_godown', 'var_wp_20kg', 'loc_godown', 50.0, datetime('now')),
('stk_wp_5kg_shop', 'var_wp_5kg', 'loc_shop', 12.0, datetime('now')),
('stk_wp_5kg_godown', 'var_wp_5kg', 'loc_godown', 28.0, datetime('now'));

-- Product 6: Heavy Duty Paint Roller 9 Inch
INSERT OR IGNORE INTO products (id, name, category_id, hsn_code, gst_rate, description, is_paint_base, created_at) VALUES
('prod_roller_9', 'Heavy Duty Paint Roller 9 Inch with Handle', 'cat_tools', '8205', 18.0, 'Smooth finish microfiber sleeve with ergonomic handle', 0, datetime('now'));

INSERT OR IGNORE INTO product_variants (id, product_id, pack_size, base_unit, secondary_unit, conversion_factor, purchase_price, wholesale_price, retail_price, low_stock_threshold, sku_barcode, created_at) VALUES
('var_roller_9', 'prod_roller_9', '9 Inch Roller', 'Pieces', 'Box', 12.0, 110.0, 140.0, 180.0, 5.0, 'ROL-9', datetime('now')),
('var_roller_4', 'prod_roller_9', '4 Inch Roller', 'Pieces', 'Box', 20.0, 65.0, 85.0, 110.0, 8.0, 'ROL-4', datetime('now'));

INSERT OR IGNORE INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES
('stk_roller_9_shop', 'var_roller_9', 'loc_shop', 18.0, datetime('now')),
('stk_roller_9_godown', 'var_roller_9', 'loc_godown', 40.0, datetime('now')),
('stk_roller_4_shop', 'var_roller_4', 'loc_shop', 25.0, datetime('now'));

-- Product 7: Supreme 1-inch CPVC Pipe (SDR 11)
INSERT OR IGNORE INTO products (id, name, category_id, hsn_code, gst_rate, description, is_paint_base, created_at) VALUES
('prod_cpvc_1', 'Supreme 1-inch CPVC Pipe Heavy (SDR 11)', 'cat_pvc_pipes', '3917', 18.0, 'Hot and cold water CPVC pressure pipe 10 ft length', 0, datetime('now'));

INSERT OR IGNORE INTO product_variants (id, product_id, pack_size, base_unit, secondary_unit, conversion_factor, purchase_price, wholesale_price, retail_price, low_stock_threshold, sku_barcode, created_at) VALUES
('var_cpvc_10ft', 'prod_cpvc_1', '10 Feet Length', 'Pieces', 'Bundle', 10.0, 280.0, 330.0, 390.0, 15.0, 'CPVC-1-10FT', datetime('now'));

INSERT OR IGNORE INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES
('stk_cpvc_shop', 'var_cpvc_10ft', 'loc_shop', 30.0, datetime('now')),
('stk_cpvc_godown', 'var_cpvc_10ft', 'loc_godown', 85.0, datetime('now'));

-- Sample Historical Expenses
INSERT OR IGNORE INTO expenses (id, date, category, paid_to, amount, payment_mode, notes, created_at) VALUES
('exp_1', date('now', '-2 days'), 'Electricity Bill', 'State Electricity Board', 3850.0, 'Bank', 'Monthly shop commercial meter bill', datetime('now')),
('exp_2', date('now', '-1 days'), 'Van Rent / Transport', 'Raju Tempo Service', 1200.0, 'Cash', 'Stock delivery from regional godown', datetime('now')),
('exp_3', date('now'), 'Tea / Refreshments', 'Chai Point Corner', 220.0, 'UPI', 'Daily tea for shop staff & customers', datetime('now')),
('exp_4', date('now'), 'Staff / Labor Payment', 'Helper Sunil', 800.0, 'Cash', 'Unloading freight carton boxes', datetime('now'));

-- Sample Historical Purchases (With Dedicated Total GST Input for ITC tracking)
INSERT OR IGNORE INTO purchases (id, bill_no, date, supplier_id, supplier_name, supplier_gstin, total_taxable, total_gst_input, round_off, grand_total, payment_mode, notes, created_at) VALUES
('pur_seed_1', 'INV-AP-4891', date('now', '-5 days'), 'pty_3', 'Jai Balaji Hardware & Paints', '07BBBBB1111B2Z4', 28500.0, 5130.0, 0.0, 33630.0, 'Bank', 'Received 15 cartons paints and putty', datetime('now'));

INSERT OR IGNORE INTO purchase_items (id, purchase_id, product_id, variant_id, product_name, pack_size, location_id, location_name, unit, quantity, base_quantity, rate, gst_rate, gst_amount, total) VALUES
('pi_1', 'pur_seed_1', 'prod_snow_white', 'var_sw_1l', 'Snow White Gloss Enamel', '1 L', 'loc_shop', 'Shop', 'Carton', 5.0, 30.0, 1740.0, 18.0, 1566.0, 10266.0),
('pi_2', 'pur_seed_1', 'prod_weathershield_base', 'var_ws_20l', 'WeatherShield Exterior Emulsion Base', '20 L', 'loc_godown', 'Godown', 'Pieces', 4.0, 4.0, 4200.0, 18.0, 3024.0, 19824.0);

-- Sample Historical Invoices (Sales Invoice & Tax Invoice)
INSERT OR IGNORE INTO invoices (
  id, invoice_type, invoice_number, date, party_id, party_name, party_phone, party_address, party_gstin,
  subtotal, discount_type, discount_val, discount_amount, cgst_amount, sgst_amount, igst_amount, total_tax,
  round_off, grand_total, amount_paid, balance_due, payment_status, payment_mode, notes, created_at
) VALUES
('inv_seed_1', 'SALES_INVOICE', 'SI-100', date('now', '-3 days'), 'pty_1', 'Rajesh Sharma', '+91 98220 11223', 'Flat 402, Sunshine Heights', '',
  4200.0, 'FLAT', 200.0, 200.0, 0.0, 0.0, 0.0, 0.0, 0.0, 4000.0, 4000.0, 0.0, 'PAID', 'UPI', 'Retail sale for bedroom painting', datetime('now')),
('inv_seed_2', 'TAX_INVOICE', 'TI-100', date('now', '-1 days'), 'pty_4', 'Sunil Gupta Builder', '+91 98111 22334', 'Site #9, Green Avenue Enclave', '07CCCCC2222C3Z1',
  14500.0, 'PERCENT', 5.0, 725.0, 1239.75, 1239.75, 0.0, 2479.5, 0.5, 16255.0, 10000.0, 6255.0, 'PARTIAL', 'Bank Transfer', 'GST bill for site project', datetime('now'));

INSERT OR IGNORE INTO invoice_items (
  id, invoice_id, product_id, variant_id, product_name, pack_size, hsn_code, quantity, unit,
  cost_price, rate, is_paint_base, color_code, stainer_price, bundled_rate, gst_rate, gst_amount, discount, total
) VALUES
('ii_1', 'inv_seed_1', 'prod_snow_white', 'var_sw_1l', 'Snow White Gloss Enamel', '1 L', '3208', 4.0, 'Pieces', 290.0, 380.0, 0, '', 0.0, 380.0, 0.0, 0.0, 0.0, 1520.0),
('ii_2', 'inv_seed_1', 'prod_weathershield_base', 'var_ws_4l', 'WeatherShield Exterior Emulsion Base (Morning Glory #0424)', '4 L', '3209', 2.0, 'Pieces', 950.0, 1280.0, 1, 'Morning Glory #0424', 60.0, 1340.0, 0.0, 0.0, 0.0, 2680.0),
('ii_3', 'inv_seed_2', 'prod_royal_base', 'var_ry_20l', 'Royal Luxury Interior Emulsion Base White', '20 L', '3209', 2.0, 'Pieces', 5100.0, 6600.0, 1, 'Imperial Velvet #9201', 150.0, 6750.0, 18.0, 2430.0, 0.0, 15930.0);
`;
