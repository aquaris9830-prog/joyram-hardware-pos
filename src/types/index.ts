export type BillingMode = 'SALES_INVOICE' | 'TAX_INVOICE' | 'ORDER' | 'ESTIMATE';

export type PartyType = 'Customer' | 'Painter' | 'Shopkeeper (B2B/Dealer)' | 'Supplier' | string;

export interface Category {
  id: string;
  name: string;
  parent_id: string | null;
  description?: string;
  hsn_code?: string;
  created_at: string;
  children?: Category[];
}

export interface Unit {
  id: string;
  name: string;
  abbreviation: string;
}

export interface Location {
  id: string;
  name: string;
  is_default: number;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  pack_size: string; // e.g. "4 L", "1 L", "500 ml", "200 ml", "100 ml", "50 ml"
  base_unit: string; // e.g. "Pieces", "Liter"
  secondary_unit: string; // e.g. "Carton", "Box"
  conversion_factor: number; // e.g. 1 Carton = 8 Pieces
  has_secondary_unit?: boolean | number; // false = primary unit only (e.g. 10L, 20L drums)
  purchase_price: number; // Cost Price
  wholesale_price: number;
  retail_price: number;
  tax_inclusive?: boolean; // true = Including GST, false = Excluding GST
  low_stock_threshold: number;
  low_stock_alert_enabled?: boolean | number; // true/1 = alert on, false/0 = muted
  sku_barcode?: string;
  created_at?: string;
  current_stock?: number; // aggregated across locations
  location_stocks?: { [locationId: string]: number };
}

export interface Product {
  id: string;
  name: string;
  category_id: string;
  category_name?: string;
  hsn_code: string;
  gst_rate: number; // percentage, e.g. 18
  tax_inclusive?: boolean; // Default rate preference (Incl. GST vs Excl. GST)
  description?: string;
  is_paint_base: number; // 1 = yes, 0 = no
  low_stock_alert_enabled?: boolean | number; // true/1 = alert on, false/0 = muted
  created_at: string;
  variants: ProductVariant[];
}

export interface PriceHistoryItem {
  id: string;
  variant_id: string;
  date: string;
  supplier_name: string;
  purchase_price: number;
  bill_reference?: string;
  notes?: string;
}

export interface Party {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  party_type: PartyType;
  opening_balance: number; // positive = receivable from party, negative = payable to party
  current_balance: number;
  payment_reminder_days?: number;
  reminder_due_date?: string;
  scheduled_pay_amount?: number; // Target payment scheduled for due date
  notes?: string;
  description?: string;
  created_at: string;
}

export interface ReturnItemEntry {
  id: string;
  product_id?: string;
  variant_id?: string;
  product_name: string;
  pack_size?: string;
  quantity: number;
  rate: number;
  amount: number;
  restock?: boolean;
}

export interface AcknowledgementReceipt {
  receipt_number: string;
  payment_date: string;
  party_name: string;
  party_phone?: string;
  party_address?: string;
  party_gstin?: string;
  invoice_number?: string;
  invoice_date?: string;
  payment_mode: string;
  amount_received: number;
  total_bill_amount?: number;
  previous_balance?: number;
  remaining_balance?: number;
  payment_status?: string;
  notes?: string;
  receipt_type?: 'DUE_COLLECTION' | 'ADVANCE_DEPOSIT' | 'BILL_PAYMENT' | 'CONSOLIDATED_RECEIPT';
  payments_breakdown?: Array<{
    id?: string;
    mode: string;
    amount: number;
    notes?: string;
    date?: string;
    reference_no?: string;
  }>;
  is_consolidated?: boolean;
}

export interface PartyLedgerEntry {
  id: string;
  party_id: string;
  date: string;
  type: 'BILL' | 'PAYMENT_RECEIVED' | 'PAYMENT_GIVEN' | 'OPENING_BAL' | 'ADJUSTMENT';
  reference_no?: string;
  debit: number; // party owes us (or supplier payment given)
  credit: number; // party paid us (or supplier purchase bill)
  balance: number; // running net balance
  payment_mode?: string; // Cash, UPI, Bank, Cheque
  notes?: string;
}

export interface PurchaseItem {
  id: string;
  purchase_id?: string;
  product_id: string;
  variant_id: string;
  product_name: string;
  category_name?: string;
  hsn_code?: string;
  pack_size: string;
  location_id: string;
  location_name: string;
  unit: string; // 'Carton' or 'Pieces'
  quantity: number;
  base_quantity: number; // converted to pieces/base unit
  rate: number; // purchase price per unit
  selling_rate?: number; // selling rate / retail MRP
  gst_rate: number;
  gst_amount: number;
  total: number;
}

export interface Purchase {
  id: string;
  bill_no: string;
  date: string;
  supplier_id: string;
  supplier_name: string;
  supplier_gstin?: string;
  total_taxable: number;
  total_gst_input: number; // DIRECT GST INPUT FIELD (₹) for ITC tracking!
  discount?: number;
  extra_charges?: number;
  round_off: number;
  grand_total: number;
  previous_due_added?: number;
  amount_paid: number;
  balance_due: number;
  payment_status: 'PAID' | 'PARTIAL' | 'UNPAID';
  due_date?: string;
  scheduled_pay_amount?: number;
  payment_mode: string;
  purchase_mode?: 'GST' | 'NON_GST';
  notes?: string;
  created_at: string;
  items: PurchaseItem[];
}

export interface InvoicePayment {
  id: string;
  invoice_id: string;
  invoice_number: string;
  party_id?: string;
  party_name: string;
  payment_date: string;
  amount: number;
  realized_profit?: number;
  is_previous_due_recovery?: boolean | number;
  invoice_original_date?: string;
  invoice_grand_total?: number;
  payment_mode: string;
  notes?: string;
  created_at?: string;
}

export interface SalesReportData {
  startDate: string;
  endDate: string;
  totalBilled: number;
  directSalesCash: number;
  totalCreditGiven: number;
  previousDuesCollected: number;
  totalNetCollection: number;
  totalRealizedProfit: number;
  directSalesProfit: number;
  previousDuesRealizedProfit: number;
  totalPotentialProfit: number;
  totalUnrealizedProfit: number;
  totalProfit?: number;
  profitMarginPct?: number;
  totalSalesInvoiceBilled?: number;
  totalTaxInvoiceBilled?: number;
  outputTaxCollected?: number;
  cgstCollected?: number;
  sgstCollected?: number;
  igstCollected?: number;
  invoices: Invoice[];
  collections: InvoicePayment[];
  creditByParty: Array<{
    party_id?: string;
    party_name: string;
    party_phone?: string;
    invoice_count: number;
    credit_amount: number;
  }>;
}

export interface InvoiceItem {
  id: string;
  invoice_id?: string;
  product_id: string;
  variant_id: string;
  product_name: string;
  pack_size: string;
  hsn_code: string;
  quantity: number;
  unit: string;
  cost_price: number; // Purchase price (Admin visibility only on screen, strictly hidden on PDF/print!)
  rate: number; // Base selling price
  tax_inclusive?: boolean; // true = Rate includes GST, false = Rate excludes GST
  is_paint_base: boolean;
  color_code?: string; // Shade Name / Code for Paint Base tinting
  stainer_price?: number; // Tinting cost added into bundled rate
  bundled_rate: number; // rate + (stainer_price || 0)
  gst_rate: number; // e.g. 18%
  gst_amount: number;
  discount: number;
  total: number;
  custom_fields?: Record<string, string>;
}

export interface Invoice {
  id: string;
  invoice_type: BillingMode;
  invoice_number: string;
  date: string;
  due_date?: string;
  due_amount?: number;
  is_draft?: boolean;
  party_id?: string;
  party_name: string;
  party_phone?: string;
  party_address?: string;
  shipping_name?: string; // Strictly for GST Tax Invoice Consignee/Shipped To
  shipping_phone?: string; // Strictly for GST Tax Invoice Consignee/Shipped To
  shipping_address?: string; // Strictly for GST Tax Invoice Consignee/Shipped To
  party_gstin?: string; // "Unregistered" if empty for Tax Invoice
  place_of_supply?: string; // State and State Code e.g. "Delhi (Code: 07)"
  subtotal: number;
  discount_type: 'PERCENT' | 'FLAT';
  discount_val: number;
  discount_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_tax: number;
  round_off: number;
  grand_total: number;
  previous_due_added?: number;
  amount_paid: number;
  balance_due: number;
  potential_profit?: number;
  realized_profit?: number;
  unrealized_profit?: number;
  payment_status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'CONVERTED' | 'DRAFT';
  payment_mode: 'Cash' | 'UPI' | 'Card' | 'Credit / Due' | 'Bank Transfer' | string;
  profit?: number;
  cost_total?: number;
  converted_to_id?: string;
  converted_to_type?: BillingMode;
  notes?: string;
  return_amount?: number;
  return_items?: ReturnItemEntry[];
  return_items_json?: string;
  return_notes?: string;
  follow_up_date?: string; // Optional estimate follow-up reminder date
  follow_up_note?: string; // Optional reminder note
  follow_up_dismissed?: number; // 1 = dismissed, 0 = active
  created_at: string;
  items: InvoiceItem[];
}

export interface PartyCategory {
  id: string;
  name: string;
  is_default: number;
}

export interface Expense {
  id: string;
  date: string;
  category: string;
  paid_to: string;
  amount: number;
  payment_mode: 'Cash' | 'UPI' | 'Bank';
  notes?: string;
  created_at: string;
}

export type PayableEntityType = 'Supplier' | 'Manufacturer' | 'Company';
export type PayableStatus = 'PENDING' | 'PARTIAL' | 'PAID';

export interface Payable {
  id: string;
  entity_name: string;
  entity_type: PayableEntityType;
  amount_to_pay: number;
  amount_paid: number;
  balance_due: number;
  due_date: string;
  due_days: number;
  bill_reference?: string;
  notes?: string;
  status: PayableStatus;
  created_at: string;
  updated_at?: string;
}

export interface PayablePayment {
  id: string;
  payable_id: string;
  entity_name: string;
  payment_date: string;
  amount: number;
  payment_mode: string;
  notes?: string;
  created_at: string;
}

export interface AppSettings {
  id: number;
  shop_name: string;
  address: string;
  phone1: string;
  phone2?: string;
  email?: string;
  gstin: string;
  terms: string;
  upi_id: string;
  app_password_hash: string;
  security_question: string;
  security_answer: string;
  theme: 'light' | 'dark';
  prefix_sales_invoice: string;
  prefix_tax_invoice: string;
  prefix_order: string;
  prefix_estimate: string;
  next_si_seq: number;
  next_ti_seq: number;
  next_ord_seq: number;
  next_est_seq: number;
  round_off_default: boolean;
  bank_name?: string;
  bank_account_no?: string;
  bank_ifsc?: string;
  bank_branch?: string;
  state_name?: string;
  state_code?: string;
  gstin_api_key?: string;
}

export interface GSTSummaryReport {
  period_label: string;
  total_sales: number;
  sales_invoice_total: number;
  tax_invoice_total: number;
  total_purchases: number;
  total_expenses: number;
  taxable_sales_gst: number;
  output_gst_collected: number;
  cgst_collected: number;
  sgst_collected: number;
  total_gst_input: number; // from purchase bills dedicated field
  net_gst_payable: number; // output_gst - total_gst_input
  itc_credit_carry_forward: number; // if input > output
}
