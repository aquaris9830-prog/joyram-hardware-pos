import { dbService } from '../database/db';
import { BillingMode, Invoice, InvoiceItem, SalesReportData } from '../types';
import { inventoryService } from './inventoryService';
import { partyService } from './partyService';
import { settingsService } from './settingsService';

export function calculateInvoicePotentialProfit(
  items: InvoiceItem[],
  discountAmount: number = 0,
  returnAmount: number = 0,
  returnItems?: any[]
): number {
  let profit = 0;
  for (const it of items) {
    const qty = Number(it.quantity) || 0;
    const sellRate = Number(it.bundled_rate) || Number(it.rate) || 0;
    const costPrice = Number(it.cost_price) || 0;
    const lineDiscount = Number(it.discount) || 0;
    profit += (sellRate - costPrice) * qty - lineDiscount;
  }
  profit -= Number(discountAmount) || 0;

  // Deduct profit of returned items
  if (returnItems && returnItems.length > 0) {
    for (const ret of returnItems) {
      const qty = Number(ret.quantity) || 1;
      const rate = Number(ret.rate) || Number(ret.amount) || 0;
      const cost = Number(ret.cost_price) || (rate * 0.85);
      profit -= Math.max(0, (rate - cost) * qty);
    }
  } else if (returnAmount > 0) {
    profit -= Number(returnAmount) * 0.15;
  }

  return Number(profit.toFixed(2));
}

export const salesService = {
  getInvoices(modeFilter?: BillingMode): Invoice[] {
    let sql = 'SELECT * FROM invoices';
    const params: any[] = [];
    if (modeFilter) {
      sql += ' WHERE invoice_type = ?';
      params.push(modeFilter);
    }
    sql += ' ORDER BY date DESC, created_at DESC';

    const invoices = dbService.query<any>(sql, params);
    const items = dbService.query<any>('SELECT * FROM invoice_items ORDER BY id ASC');

    const itemMap: Record<string, InvoiceItem[]> = {};
    items.forEach((it) => {
      if (!it.invoice_id) return;
      if (!itemMap[it.invoice_id]) itemMap[it.invoice_id] = [];
      itemMap[it.invoice_id].push({
        ...it,
        tax_inclusive: it.tax_inclusive !== undefined && it.tax_inclusive !== null ? Boolean(it.tax_inclusive) : true,
        is_paint_base: Boolean(it.is_paint_base),
        custom_fields: it.custom_fields_json ? JSON.parse(it.custom_fields_json) : undefined
      });
    });

    return invoices.map((inv) => {
      let partyName = inv.party_name;
      let partyPhone = inv.party_phone;
      let partyAddress = inv.party_address;
      let partyGstin = inv.party_gstin;

      if (inv.party_id && (!partyName || partyName === 'Cash Customer')) {
        try {
          const party = partyService.getPartyById(inv.party_id);
          if (party) {
            partyName = party.name;
            if (!partyPhone) partyPhone = party.phone;
            if (!partyAddress) partyAddress = party.address;
            if (!partyGstin) partyGstin = party.gstin;
          }
        } catch (e) {}
      }

      return {
        ...inv,
        party_name: partyName || 'Cash Customer',
        party_phone: partyPhone || '',
        party_address: partyAddress || '',
        party_gstin: partyGstin || '',
        potential_profit: Number(inv.potential_profit) || 0,
        realized_profit: Number(inv.realized_profit) || 0,
        unrealized_profit: Number(inv.unrealized_profit) || 0,
        is_draft: Boolean(inv.is_draft),
        follow_up_dismissed: inv.follow_up_dismissed ? 1 : 0,
        due_amount: Number(inv.due_amount) || Number(inv.balance_due) || 0,
        return_amount: Number(inv.return_amount) || 0,
        return_items: inv.return_items_json ? JSON.parse(inv.return_items_json) : [],
        return_items_json: inv.return_items_json || '',
        return_notes: inv.return_notes || '',
        items: itemMap[inv.id] || []
      };
    });
  },

  getInvoiceById(id: string): Invoice | null {
    const invoices = this.getInvoices();
    return invoices.find((inv) => inv.id === id) || null;
  },

  createInvoice(invoiceData: {
    invoice_type: BillingMode;
    invoice_number?: string;
    date: string;
    due_date?: string;
    due_amount?: number;
    is_draft?: boolean;
    party_id?: string;
    party_name: string;
    party_phone?: string;
    party_address?: string;
    shipping_name?: string;
    shipping_phone?: string;
    shipping_address?: string;
    place_of_supply?: string;
    party_gstin?: string;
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
    payment_status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'CONVERTED' | 'DRAFT';
    payment_mode: string;
    notes?: string;
    return_amount?: number;
    return_items?: any[];
    return_items_json?: string;
    return_notes?: string;
    follow_up_date?: string;
    follow_up_note?: string;
    follow_up_dismissed?: number;
    items: InvoiceItem[];
  }): Invoice {
    const id = 'inv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const isDraft = Boolean(invoiceData.is_draft || invoiceData.payment_status === 'DRAFT');
    const invoiceNumber = invoiceData.invoice_number || (isDraft ? `DFT-${Date.now().toString().slice(-4)}` : settingsService.getNextInvoiceNumber(invoiceData.invoice_type));

    let resolvedPartyName = invoiceData.party_name?.trim() || '';
    let resolvedPartyPhone = invoiceData.party_phone?.trim() || '';
    let resolvedPartyAddress = invoiceData.party_address?.trim() || '';
    let resolvedPartyGstin = invoiceData.party_gstin?.trim() || '';

    if (invoiceData.party_id) {
      try {
        const party = partyService.getPartyById(invoiceData.party_id);
        if (party) {
          if (!resolvedPartyName || resolvedPartyName === 'Cash Customer') {
            resolvedPartyName = party.name;
          }
          if (!resolvedPartyPhone) resolvedPartyPhone = party.phone || '';
          if (!resolvedPartyAddress) resolvedPartyAddress = party.address || '';
          if (!resolvedPartyGstin) resolvedPartyGstin = party.gstin || '';
        }
      } catch (e) {}
    }

    if (!resolvedPartyName) {
      resolvedPartyName = 'Cash Customer';
    }

    let customerGstin = resolvedPartyGstin;
    if (invoiceData.invoice_type === 'TAX_INVOICE' && !customerGstin) {
      customerGstin = 'Unregistered';
    }

    const potentialProfit = calculateInvoicePotentialProfit(invoiceData.items, invoiceData.discount_amount);
    let currentBillPaid = 0;
    let currentBillRealized = 0;
    let currentBillDue = invoiceData.grand_total;
    let currentBillUnrealized = potentialProfit;

    const isFinalSale = !isDraft && (invoiceData.invoice_type === 'SALES_INVOICE' || invoiceData.invoice_type === 'TAX_INVOICE');

    if (isFinalSale) {
      const prevDueAdded = Number(invoiceData.previous_due_added) || 0;
      let remainingCash = Number(invoiceData.amount_paid) || 0;

      // Rule 2: Combined Bill with "Add Previous Due" Checked — Strict FIFO
      if (prevDueAdded > 0 && invoiceData.party_id && remainingCash > 0) {
        const unpaidPastInvoices = dbService.query<any>(
          "SELECT * FROM invoices WHERE party_id = ? AND balance_due > 0.01 AND is_draft = 0 AND invoice_type IN ('SALES_INVOICE', 'TAX_INVOICE') ORDER BY date ASC, created_at ASC",
          [invoiceData.party_id]
        );

        for (const oldInv of unpaidPastInvoices) {
          if (remainingCash <= 0.001) break;
          const oldBalanceDue = Number(oldInv.balance_due) || 0;
          const settleAmt = Math.min(remainingCash, oldBalanceDue);

          if (settleAmt > 0) {
            const oldPotential = Number(oldInv.potential_profit) || 0;
            const oldGrandTotal = Number(oldInv.grand_total) > 0 ? Number(oldInv.grand_total) : 1;
            const oldUnrealized = oldInv.unrealized_profit !== undefined && oldInv.unrealized_profit !== null
              ? Number(oldInv.unrealized_profit)
              : oldPotential;
            const oldRealized = Math.min(oldUnrealized, Number(((settleAmt * oldPotential) / oldGrandTotal).toFixed(2)));

            // 1. Insert payment against previous invoice with is_previous_due_recovery = 1
            dbService.run(
              `INSERT INTO invoice_payments (
                id, invoice_id, invoice_number, party_id, party_name, payment_date, amount,
                realized_profit, is_previous_due_recovery, payment_mode, notes, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, datetime('now'))`,
              [
                'pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
                oldInv.id,
                oldInv.invoice_number,
                invoiceData.party_id,
                resolvedPartyName,
                invoiceData.date,
                settleAmt,
                oldRealized,
                invoiceData.payment_mode || 'Cash',
                `Settled via Bill #${invoiceNumber} (FIFO Previous Due)`
              ]
            );

            // 2. Update older invoice record
            const newOldPaid = Number(((oldInv.amount_paid || 0) + settleAmt).toFixed(2));
            const newOldDue = Math.max(0, Number((oldBalanceDue - settleAmt).toFixed(2)));
            const newOldStatus = newOldDue <= 0.01 ? 'PAID' : 'PARTIAL';
            const newOldRealized = Number(((oldInv.realized_profit || 0) + oldRealized).toFixed(2));
            const newOldUnrealized = Math.max(0, Number((oldUnrealized - oldRealized).toFixed(2)));

            dbService.run(
              `UPDATE invoices SET amount_paid = ?, balance_due = ?, payment_status = ?, realized_profit = ?, unrealized_profit = ? WHERE id = ?`,
              [newOldPaid, newOldDue, newOldStatus, newOldRealized, newOldUnrealized, oldInv.id]
            );

            remainingCash -= settleAmt;
          }
        }
      }

      // Remaining payment goes strictly to this current bill
      if (invoiceData.grand_total < 0) {
        currentBillPaid = invoiceData.amount_paid || 0;
        currentBillDue = invoiceData.amount_paid !== 0 ? 0 : invoiceData.grand_total;
        currentBillRealized = potentialProfit;
        currentBillUnrealized = 0;
      } else {
        currentBillPaid = Math.min(remainingCash, invoiceData.grand_total);
        currentBillDue = Math.max(0, Number((invoiceData.grand_total - currentBillPaid).toFixed(2)));
        currentBillRealized = invoiceData.grand_total > 0
          ? Math.min(potentialProfit, Number(((currentBillPaid * potentialProfit) / invoiceData.grand_total).toFixed(2)))
          : 0;
        currentBillUnrealized = Math.max(0, Number((potentialProfit - currentBillRealized).toFixed(2)));
      }

      // Record direct payment for current bill if > 0
      if (currentBillPaid > 0) {
        dbService.run(
          `INSERT INTO invoice_payments (
            id, invoice_id, invoice_number, party_id, party_name, payment_date, amount,
            realized_profit, is_previous_due_recovery, payment_mode, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now'))`,
          [
            'pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
            id,
            invoiceNumber,
            invoiceData.party_id || null,
            resolvedPartyName,
            invoiceData.date,
            currentBillPaid,
            currentBillRealized,
            invoiceData.payment_mode || 'Cash',
            'Initial Bill Payment'
          ]
        );
      }
    }

    const calculatedPaymentStatus = isDraft
      ? 'DRAFT'
      : currentBillDue <= 0.01
      ? 'PAID'
      : currentBillPaid > 0
      ? 'PARTIAL'
      : 'UNPAID';

    const retAmount = Number(invoiceData.return_amount) || 0;
    const retItemsJson = invoiceData.return_items_json || (invoiceData.return_items ? JSON.stringify(invoiceData.return_items) : null);
    const retNotes = invoiceData.return_notes || '';

    dbService.run(
      `INSERT INTO invoices (
        id, invoice_type, invoice_number, date, due_date, due_amount, is_draft,
        party_id, party_name, party_phone, party_address, shipping_name, shipping_phone, shipping_address, place_of_supply, party_gstin,
        subtotal, discount_type, discount_val, discount_amount,
        cgst_amount, sgst_amount, igst_amount, total_tax, round_off, grand_total, previous_due_added,
        amount_paid, balance_due, potential_profit, realized_profit, unrealized_profit,
        payment_status, payment_mode, notes, return_amount, return_items_json, return_notes,
        follow_up_date, follow_up_note, follow_up_dismissed, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        id,
        invoiceData.invoice_type,
        invoiceNumber,
        invoiceData.date,
        invoiceData.due_date || null,
        invoiceData.due_amount || currentBillDue,
        isDraft ? 1 : 0,
        invoiceData.party_id || null,
        resolvedPartyName,
        resolvedPartyPhone,
        resolvedPartyAddress,
        invoiceData.shipping_name || '',
        invoiceData.shipping_phone || '',
        invoiceData.shipping_address || '',
        invoiceData.place_of_supply || '',
        customerGstin,
        invoiceData.subtotal,
        invoiceData.discount_type,
        invoiceData.discount_val,
        invoiceData.discount_amount,
        invoiceData.cgst_amount,
        invoiceData.sgst_amount,
        invoiceData.igst_amount,
        invoiceData.total_tax,
        invoiceData.round_off,
        invoiceData.grand_total,
        invoiceData.previous_due_added || 0,
        currentBillPaid,
        currentBillDue,
        potentialProfit,
        currentBillRealized,
        currentBillUnrealized,
        calculatedPaymentStatus,
        invoiceData.payment_mode,
        invoiceData.notes || '',
        retAmount,
        retItemsJson,
        retNotes,
        invoiceData.follow_up_date || null,
        invoiceData.follow_up_note || '',
        invoiceData.follow_up_dismissed || 0
      ]
    );

    // Increment Sequence Number ONLY if not draft
    if (!isDraft) {
      settingsService.incrementSequence(invoiceData.invoice_type);
    }

    // Save line items
    if (invoiceData.items && invoiceData.items.length > 0) {
      for (const item of invoiceData.items) {
        const itemId = 'ii_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
        dbService.run(
          `INSERT INTO invoice_items (
            id, invoice_id, product_id, variant_id, product_name, pack_size, hsn_code,
            quantity, unit, cost_price, rate, tax_inclusive, is_paint_base, color_code, stainer_price,
            bundled_rate, gst_rate, gst_amount, discount, total, custom_fields_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            itemId,
            id,
            item.product_id,
            item.variant_id,
            item.product_name,
            item.pack_size,
            item.hsn_code || '3208',
            item.quantity,
            item.unit || 'Pieces',
            item.cost_price || 0,
            item.rate,
            item.tax_inclusive !== false ? 1 : 0,
            item.is_paint_base ? 1 : 0,
            item.color_code || '',
            item.stainer_price || 0,
            item.bundled_rate,
            item.gst_rate || 0,
            item.gst_amount || 0,
            item.discount || 0,
            item.total,
            item.custom_fields ? JSON.stringify(item.custom_fields) : null
          ]
        );

        // Inventory Deduction Logic:
        // Only Finalized Sales Invoice and Tax Invoice automatically deduct from Inventory!
        if (!isDraft && (invoiceData.invoice_type === 'SALES_INVOICE' || invoiceData.invoice_type === 'TAX_INVOICE')) {
          const locations = inventoryService.getLocations();
          const primaryLoc = locations[0]?.id || 'loc_shop';
          inventoryService.adjustStock(item.variant_id, primaryLoc, -item.quantity);
        }
      }
    } else if (retAmount > 0) {
      // Standalone Return: Insert a line item so bill is structured and printable
      const retItemId = 'ii_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
      dbService.run(
        `INSERT INTO invoice_items (
          id, invoice_id, product_id, variant_id, product_name, pack_size, hsn_code,
          quantity, unit, cost_price, rate, tax_inclusive, is_paint_base, color_code, stainer_price,
          bundled_rate, gst_rate, gst_amount, discount, total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          retItemId,
          id,
          'ret_item',
          'ret_var',
          retNotes || 'Returned Goods / Sales Return Adjustment',
          '',
          'RETURN',
          1,
          'Unit',
          0,
          -retAmount,
          1,
          0,
          '',
          0,
          -retAmount,
          0,
          0,
          0,
          -retAmount
        ]
      );
    }

    // Restock returned items into inventory if specified
    if (!isDraft && (invoiceData.invoice_type === 'SALES_INVOICE' || invoiceData.invoice_type === 'TAX_INVOICE')) {
      const locations = inventoryService.getLocations();
      const primaryLoc = locations[0]?.id || 'loc_shop';
      if (invoiceData.return_items && invoiceData.return_items.length > 0) {
        for (const rItem of invoiceData.return_items) {
          if (rItem.variant_id && rItem.restock !== false) {
            inventoryService.adjustStock(rItem.variant_id, primaryLoc, Number(rItem.quantity) || 1);
          }
        }
      }
    }

    // Party Ledger / Khata Integration (ONLY if finalized):
    if (!isDraft && invoiceData.party_id && (invoiceData.invoice_type === 'SALES_INVOICE' || invoiceData.invoice_type === 'TAX_INVOICE')) {
      const party = partyService.getPartyById(invoiceData.party_id);
      if (party) {
        const isReturnBill = invoiceData.grand_total < 0;
        const newBal = party.current_balance + invoiceData.grand_total - invoiceData.amount_paid;
        const ledgerDebit = isReturnBill ? 0 : invoiceData.grand_total;
        const ledgerCredit = isReturnBill ? Math.abs(invoiceData.grand_total) : invoiceData.amount_paid;

        dbService.run(
          `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
           VALUES (?, ?, ?, 'BILL', ?, ?, ?, ?, ?, ?)`,
          [
            'pl_' + Date.now(),
            invoiceData.party_id,
            invoiceData.date,
            invoiceNumber,
            ledgerDebit,
            ledgerCredit,
            newBal,
            invoiceData.payment_mode,
            isReturnBill ? `Return Note #${invoiceNumber} (Goods Return Adjustment)` : `Bill #${invoiceNumber} (${invoiceData.invoice_type === 'TAX_INVOICE' ? 'GST Tax Invoice' : 'Sales Invoice'})`
          ]
        );
        dbService.run('UPDATE parties SET current_balance = ? WHERE id = ?', [newBal, invoiceData.party_id]);
      }

      // Update party target due date & scheduled amount if specified
      if (invoiceData.due_date) {
        partyService.updatePartyDueSchedule(invoiceData.party_id, invoiceData.due_date, invoiceData.balance_due);
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
    }

    return this.getInvoiceById(id)!;
  },

  // Edit an existing saved/finalized invoice in-place under the EXACT SAME bill number
  updateFinalizedInvoice(
    invoiceId: string,
    invoiceData: {
      invoice_type: BillingMode;
      invoice_number: string;
      date: string;
      due_date?: string;
      due_amount?: number;
      party_id?: string;
      party_name: string;
      party_phone?: string;
      party_address?: string;
      shipping_name?: string;
      shipping_phone?: string;
      shipping_address?: string;
      place_of_supply?: string;
      party_gstin?: string;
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
      payment_status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'CONVERTED' | 'DRAFT';
      payment_mode: string;
      notes?: string;
      return_amount?: number;
      return_items?: any[];
      return_items_json?: string;
      return_notes?: string;
      follow_up_date?: string;
      follow_up_note?: string;
      follow_up_dismissed?: number;
      items: InvoiceItem[];
    }
  ): Invoice {
    const existing = this.getInvoiceById(invoiceId);
    if (!existing) {
      throw new Error(`Invoice with ID ${invoiceId} not found.`);
    }

    const locations = inventoryService.getLocations();
    const primaryLoc = locations[0]?.id || 'loc_shop';

    // 1. Compute delta stock adjustments for items
    const oldVariantQty: Record<string, number> = {};
    (existing.items || []).forEach((it) => {
      if (it.variant_id) {
        oldVariantQty[it.variant_id] = (oldVariantQty[it.variant_id] || 0) + Number(it.quantity || 0);
      }
    });

    const newVariantQty: Record<string, number> = {};
    (invoiceData.items || []).forEach((it) => {
      if (it.variant_id) {
        newVariantQty[it.variant_id] = (newVariantQty[it.variant_id] || 0) + Number(it.quantity || 0);
      }
    });

    const allVariantIds = Array.from(new Set([...Object.keys(oldVariantQty), ...Object.keys(newVariantQty)]));
    for (const vId of allVariantIds) {
      const oldQty = oldVariantQty[vId] || 0;
      const newQty = newVariantQty[vId] || 0;
      const delta = newQty - oldQty;
      if (delta !== 0) {
        inventoryService.adjustStock(vId, primaryLoc, -delta);
      }
    }

    // 2. Compute delta stock adjustments for returned restocked items
    const oldReturnItems: any[] = existing.return_items || (existing.return_items_json ? JSON.parse(existing.return_items_json) : []);
    const newReturnItems: any[] = invoiceData.return_items || (invoiceData.return_items_json ? JSON.parse(invoiceData.return_items_json) : []);

    const oldRestockQty: Record<string, number> = {};
    oldReturnItems.forEach((r) => {
      if (r.variant_id && r.restock !== false) {
        oldRestockQty[r.variant_id] = (oldRestockQty[r.variant_id] || 0) + Number(r.quantity || 1);
      }
    });

    const newRestockQty: Record<string, number> = {};
    newReturnItems.forEach((r) => {
      if (r.variant_id && r.restock !== false) {
        newRestockQty[r.variant_id] = (newRestockQty[r.variant_id] || 0) + Number(r.quantity || 1);
      }
    });

    const allReturnVariantIds = Array.from(new Set([...Object.keys(oldRestockQty), ...Object.keys(newRestockQty)]));
    for (const vId of allReturnVariantIds) {
      const oldRQty = oldRestockQty[vId] || 0;
      const newRQty = newRestockQty[vId] || 0;
      const deltaR = newRQty - oldRQty;
      if (deltaR !== 0) {
        inventoryService.adjustStock(vId, primaryLoc, deltaR);
      }
    }

    // 3. Reconcile Party Khata & Ledger
    const oldPartyId = existing.party_id;
    const newPartyId = invoiceData.party_id;
    const oldNetDebt = existing.grand_total - (existing.amount_paid || 0);
    const newNetDebt = invoiceData.grand_total - (invoiceData.amount_paid || 0);

    if (oldPartyId && oldPartyId === newPartyId) {
      const deltaBalance = newNetDebt - oldNetDebt;
      if (Math.abs(deltaBalance) > 0.001) {
        dbService.run('UPDATE parties SET current_balance = current_balance + ? WHERE id = ?', [deltaBalance, newPartyId]);
      }

      const isReturnBill = invoiceData.grand_total < 0;
      const ledgerDebit = isReturnBill ? 0 : invoiceData.grand_total;
      const ledgerCredit = isReturnBill ? Math.abs(invoiceData.grand_total) : (invoiceData.amount_paid || 0);

      dbService.run(
        `UPDATE party_ledger
         SET date = ?, debit = ?, credit = ?, payment_mode = ?, notes = ?
         WHERE reference_no = ? AND party_id = ?`,
        [
          invoiceData.date,
          ledgerDebit,
          ledgerCredit,
          invoiceData.payment_mode || 'Cash',
          isReturnBill ? `Return Note #${existing.invoice_number} (Goods Return Adjustment - Updated)` : `Bill #${existing.invoice_number} (${invoiceData.invoice_type === 'TAX_INVOICE' ? 'GST Tax Invoice' : 'Sales Invoice'} - Updated)`,
          existing.invoice_number,
          newPartyId
        ]
      );
    } else {
      if (oldPartyId) {
        dbService.run('UPDATE parties SET current_balance = current_balance - ? WHERE id = ?', [oldNetDebt, oldPartyId]);
        dbService.run('DELETE FROM party_ledger WHERE reference_no = ? AND party_id = ?', [existing.invoice_number, oldPartyId]);
      }
      if (newPartyId) {
        const party = partyService.getPartyById(newPartyId);
        if (party) {
          const newBal = party.current_balance + newNetDebt;
          dbService.run('UPDATE parties SET current_balance = ? WHERE id = ?', [newBal, newPartyId]);

          const isReturnBill = invoiceData.grand_total < 0;
          const ledgerDebit = isReturnBill ? 0 : invoiceData.grand_total;
          const ledgerCredit = isReturnBill ? Math.abs(invoiceData.grand_total) : (invoiceData.amount_paid || 0);

          dbService.run(
            `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
             VALUES (?, ?, ?, 'BILL', ?, ?, ?, ?, ?, ?)`,
            [
              'pl_' + Date.now(),
              newPartyId,
              invoiceData.date,
              existing.invoice_number,
              ledgerDebit,
              ledgerCredit,
              newBal,
              invoiceData.payment_mode || 'Cash',
              isReturnBill ? `Return Note #${existing.invoice_number} (Goods Return Adjustment)` : `Bill #${existing.invoice_number} (${invoiceData.invoice_type === 'TAX_INVOICE' ? 'GST Tax Invoice' : 'Sales Invoice'})`
            ]
          );
        }
      }
    }

    // 4. Update Profit Calculations
    const potentialProfit = calculateInvoicePotentialProfit(invoiceData.items, invoiceData.discount_amount);
    let currentBillPaid = invoiceData.amount_paid || 0;
    let currentBillDue = invoiceData.grand_total < 0 ? (currentBillPaid !== 0 ? 0 : invoiceData.grand_total) : Math.max(0, Number((invoiceData.grand_total - currentBillPaid).toFixed(2)));
    let currentBillRealized = invoiceData.grand_total > 0
      ? Math.min(potentialProfit, Number(((currentBillPaid * potentialProfit) / invoiceData.grand_total).toFixed(2)))
      : (invoiceData.grand_total < 0 ? potentialProfit : 0);
    let currentBillUnrealized = Math.max(0, Number((potentialProfit - currentBillRealized).toFixed(2)));

    // 5. Update or insert payment record
    const existingPayments = dbService.query<any>(
      'SELECT id FROM invoice_payments WHERE invoice_id = ? AND is_previous_due_recovery = 0 ORDER BY created_at ASC',
      [invoiceId]
    );

    if (existingPayments.length > 0) {
      if (currentBillPaid > 0) {
        dbService.run(
          'UPDATE invoice_payments SET payment_date = ?, amount = ?, realized_profit = ?, payment_mode = ? WHERE id = ?',
          [invoiceData.date, currentBillPaid, currentBillRealized, invoiceData.payment_mode || 'Cash', existingPayments[0].id]
        );
      } else {
        dbService.run('DELETE FROM invoice_payments WHERE id = ?', [existingPayments[0].id]);
      }
    } else if (currentBillPaid > 0) {
      dbService.run(
        `INSERT INTO invoice_payments (
          id, invoice_id, invoice_number, party_id, party_name, payment_date, amount,
          realized_profit, is_previous_due_recovery, payment_mode, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now'))`,
        [
          'pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          invoiceId,
          existing.invoice_number,
          newPartyId || null,
          invoiceData.party_name,
          invoiceData.date,
          currentBillPaid,
          currentBillRealized,
          invoiceData.payment_mode || 'Cash',
          'Initial Bill Payment (Updated)'
        ]
      );
    }

    // 6. Delete old line items and insert new line items
    dbService.run('DELETE FROM invoice_items WHERE invoice_id = ?', [invoiceId]);

    if (invoiceData.items && invoiceData.items.length > 0) {
      for (const item of invoiceData.items) {
        const itemId = 'ii_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
        dbService.run(
          `INSERT INTO invoice_items (
            id, invoice_id, product_id, variant_id, product_name, pack_size, hsn_code,
            quantity, unit, cost_price, rate, tax_inclusive, is_paint_base, color_code, stainer_price,
            bundled_rate, gst_rate, gst_amount, discount, total, custom_fields_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            itemId,
            invoiceId,
            item.product_id,
            item.variant_id,
            item.product_name,
            item.pack_size,
            item.hsn_code || '3208',
            item.quantity,
            item.unit || 'Pieces',
            item.cost_price || 0,
            item.rate,
            item.tax_inclusive !== false ? 1 : 0,
            item.is_paint_base ? 1 : 0,
            item.color_code || '',
            item.stainer_price || 0,
            item.bundled_rate,
            item.gst_rate || 0,
            item.gst_amount || 0,
            item.discount || 0,
            item.total,
            item.custom_fields ? JSON.stringify(item.custom_fields) : null
          ]
        );
      }
    }

    const calculatedPaymentStatus = currentBillDue <= 0.01 ? 'PAID' : (currentBillPaid > 0 ? 'PARTIAL' : 'UNPAID');
    const retAmount = Number(invoiceData.return_amount) || 0;
    const retItemsJson = invoiceData.return_items_json || (invoiceData.return_items ? JSON.stringify(invoiceData.return_items) : null);
    const retNotes = invoiceData.return_notes || '';

    // 7. Update invoices table record in-place under the SAME id & invoice_number
    dbService.run(
      `UPDATE invoices SET
        invoice_type = ?, date = ?, due_date = ?, due_amount = ?,
        party_id = ?, party_name = ?, party_phone = ?, party_address = ?,
        shipping_name = ?, shipping_phone = ?, shipping_address = ?, place_of_supply = ?, party_gstin = ?,
        subtotal = ?, discount_type = ?, discount_val = ?, discount_amount = ?,
        cgst_amount = ?, sgst_amount = ?, igst_amount = ?, total_tax = ?, round_off = ?, grand_total = ?,
        amount_paid = ?, balance_due = ?, potential_profit = ?, realized_profit = ?, unrealized_profit = ?,
        payment_status = ?, payment_mode = ?, notes = ?, return_amount = ?, return_items_json = ?, return_notes = ?,
        follow_up_date = ?, follow_up_note = ?
       WHERE id = ?`,
      [
        invoiceData.invoice_type,
        invoiceData.date,
        invoiceData.due_date || null,
        invoiceData.due_amount || currentBillDue,
        newPartyId || null,
        invoiceData.party_name,
        invoiceData.party_phone || '',
        invoiceData.party_address || '',
        invoiceData.shipping_name || '',
        invoiceData.shipping_phone || '',
        invoiceData.shipping_address || '',
        invoiceData.place_of_supply || '',
        invoiceData.party_gstin || '',
        invoiceData.subtotal,
        invoiceData.discount_type,
        invoiceData.discount_val,
        invoiceData.discount_amount,
        invoiceData.cgst_amount,
        invoiceData.sgst_amount,
        invoiceData.igst_amount,
        invoiceData.total_tax,
        invoiceData.round_off,
        invoiceData.grand_total,
        currentBillPaid,
        currentBillDue,
        potentialProfit,
        currentBillRealized,
        currentBillUnrealized,
        calculatedPaymentStatus,
        invoiceData.payment_mode,
        invoiceData.notes || '',
        retAmount,
        retItemsJson,
        retNotes,
        invoiceData.follow_up_date || null,
        invoiceData.follow_up_note || '',
        invoiceId
      ]
    );

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
      window.dispatchEvent(new CustomEvent('parties-data-changed'));
      window.dispatchEvent(new CustomEvent('inventory-data-changed'));
    }

    return this.getInvoiceById(invoiceId)!;
  },

  // Finalize a Draft Invoice into an active bill
  finalizeDraft(draftId: string): Invoice {
    const draft = this.getInvoiceById(draftId);
    if (!draft) throw new Error('Draft not found');
    if (!draft.is_draft && draft.payment_status !== 'DRAFT') return draft;

    const newNumber = settingsService.getNextInvoiceNumber(draft.invoice_type);
    const newStatus = draft.balance_due <= 0.01 ? 'PAID' : draft.amount_paid > 0 ? 'PARTIAL' : 'UNPAID';
    const potProfit = calculateInvoicePotentialProfit(draft.items, draft.discount_amount);
    const relProfit = draft.grand_total > 0 ? Math.min(potProfit, Number(((draft.amount_paid * potProfit) / draft.grand_total).toFixed(2))) : 0;
    const unrelProfit = Math.max(0, Number((potProfit - relProfit).toFixed(2)));

    // 1. Deduct Inventory Stock
    if (draft.invoice_type === 'SALES_INVOICE' || draft.invoice_type === 'TAX_INVOICE') {
      const locations = inventoryService.getLocations();
      const primaryLoc = locations[0]?.id || 'loc_shop';
      for (const item of draft.items) {
        if (item.variant_id) {
          inventoryService.adjustStock(item.variant_id, primaryLoc, -item.quantity);
        }
      }
    }

    // 2. Update Invoice record
    dbService.run(
      `UPDATE invoices SET
        invoice_number = ?,
        is_draft = 0,
        payment_status = ?,
        potential_profit = ?,
        realized_profit = ?,
        unrealized_profit = ?
       WHERE id = ?`,
      [newNumber, newStatus, potProfit, relProfit, unrelProfit, draft.id]
    );

    // 3. Increment Sequence Number
    settingsService.incrementSequence(draft.invoice_type);

    // 4. Log initial payment if any
    if (draft.amount_paid > 0) {
      dbService.run(
        `INSERT INTO invoice_payments (
          id, invoice_id, invoice_number, party_id, party_name, payment_date, amount,
          realized_profit, is_previous_due_recovery, payment_mode, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now'))`,
        [
          'pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          draft.id,
          newNumber,
          draft.party_id || null,
          draft.party_name,
          draft.date,
          draft.amount_paid,
          relProfit,
          draft.payment_mode || 'Cash',
          'Initial Bill Payment on Finalize'
        ]
      );
    }

    // 5. Update Party Ledger & Due Date if party linked
    if (draft.party_id) {
      const party = partyService.getPartyById(draft.party_id);
      if (party) {
        const newBal = party.current_balance + draft.grand_total - draft.amount_paid;
        dbService.run(
          `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
           VALUES (?, ?, ?, 'BILL', ?, ?, ?, ?, ?, ?)`,
          [
            'pl_' + Date.now(),
            draft.party_id,
            draft.date,
            newNumber,
            draft.grand_total,
            draft.amount_paid,
            newBal,
            draft.payment_mode,
            `Bill #${newNumber} (${draft.invoice_type === 'TAX_INVOICE' ? 'GST Tax Invoice' : 'Sales Invoice'})`
          ]
        );
        dbService.run('UPDATE parties SET current_balance = ? WHERE id = ?', [newBal, draft.party_id]);
      }

      if (draft.due_date) {
        partyService.updatePartyDueSchedule(draft.party_id, draft.due_date, draft.balance_due);
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
    }

    return this.getInvoiceById(draft.id)!;
  },

  // Update an existing Draft Invoice in-place
  updateDraft(
    draftId: string,
    invoiceData: {
      invoice_type: BillingMode;
      invoice_number?: string;
      date: string;
      due_date?: string;
      due_amount?: number;
      party_id?: string;
      party_name: string;
      party_phone?: string;
      party_address?: string;
      shipping_name?: string;
      shipping_phone?: string;
      shipping_address?: string;
      place_of_supply?: string;
      party_gstin?: string;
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
      amount_paid: number;
      balance_due: number;
      payment_mode: string;
      notes?: string;
      return_amount?: number;
      return_items?: any[];
      return_items_json?: string;
      return_notes?: string;
      follow_up_date?: string;
      follow_up_note?: string;
      follow_up_dismissed?: number;
      items: InvoiceItem[];
    }
  ): Invoice {
    const existing = this.getInvoiceById(draftId);
    if (!existing) throw new Error('Draft not found');

    let resolvedPartyName = invoiceData.party_name?.trim() || '';
    let resolvedPartyPhone = invoiceData.party_phone?.trim() || '';
    let resolvedPartyAddress = invoiceData.party_address?.trim() || '';
    let resolvedPartyGstin = invoiceData.party_gstin?.trim() || '';

    if (invoiceData.party_id) {
      try {
        const party = partyService.getPartyById(invoiceData.party_id);
        if (party) {
          if (!resolvedPartyName || resolvedPartyName === 'Cash Customer') {
            resolvedPartyName = party.name;
          }
          if (!resolvedPartyPhone) resolvedPartyPhone = party.phone || '';
          if (!resolvedPartyAddress) resolvedPartyAddress = party.address || '';
          if (!resolvedPartyGstin) resolvedPartyGstin = party.gstin || '';
        }
      } catch (e) {}
    }

    if (!resolvedPartyName) {
      resolvedPartyName = 'Cash Customer';
    }

    let customerGstin = resolvedPartyGstin;
    if (invoiceData.invoice_type === 'TAX_INVOICE' && !customerGstin) {
      customerGstin = 'Unregistered';
    }

    // 1. Update invoice record
    dbService.run(
      `UPDATE invoices SET
        invoice_type = ?,
        invoice_number = ?,
        date = ?,
        due_date = ?,
        due_amount = ?,
        is_draft = 1,
        party_id = ?,
        party_name = ?,
        party_phone = ?,
        party_address = ?,
        shipping_name = ?,
        shipping_phone = ?,
        shipping_address = ?,
        place_of_supply = ?,
        party_gstin = ?,
        subtotal = ?,
        discount_type = ?,
        discount_val = ?,
        discount_amount = ?,
        cgst_amount = ?,
        sgst_amount = ?,
        igst_amount = ?,
        total_tax = ?,
        round_off = ?,
        grand_total = ?,
        amount_paid = ?,
        balance_due = ?,
        payment_status = 'DRAFT',
        payment_mode = ?,
        notes = ?,
        return_amount = ?,
        return_items_json = ?,
        return_notes = ?,
        follow_up_date = ?,
        follow_up_note = ?,
        follow_up_dismissed = ?
       WHERE id = ?`,
      [
        invoiceData.invoice_type,
        invoiceData.invoice_number || existing.invoice_number,
        invoiceData.date,
        invoiceData.due_date || null,
        invoiceData.due_amount ?? invoiceData.balance_due,
        invoiceData.party_id || null,
        resolvedPartyName,
        resolvedPartyPhone || null,
        resolvedPartyAddress || null,
        invoiceData.shipping_name || '',
        invoiceData.shipping_phone || '',
        invoiceData.shipping_address || '',
        invoiceData.place_of_supply || '',
        customerGstin || null,
        invoiceData.subtotal,
        invoiceData.discount_type,
        invoiceData.discount_val,
        invoiceData.discount_amount,
        invoiceData.cgst_amount,
        invoiceData.sgst_amount,
        invoiceData.igst_amount,
        invoiceData.total_tax,
        invoiceData.round_off,
        invoiceData.grand_total,
        invoiceData.amount_paid,
        invoiceData.balance_due,
        invoiceData.payment_mode,
        invoiceData.notes || '',
        Number(invoiceData.return_amount) || 0,
        invoiceData.return_items_json || (invoiceData.return_items ? JSON.stringify(invoiceData.return_items) : null),
        invoiceData.return_notes || '',
        invoiceData.follow_up_date || null,
        invoiceData.follow_up_note || '',
        invoiceData.follow_up_dismissed ?? 0,
        draftId
      ]
    );

    // 2. Replace invoice items
    dbService.run('DELETE FROM invoice_items WHERE invoice_id = ?', [draftId]);
    for (const item of invoiceData.items) {
      const itemId = item.id && !item.id.startsWith('temp_') ? item.id : 'item_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
      dbService.run(
        `INSERT INTO invoice_items (
          id, invoice_id, product_id, variant_id, product_name, pack_size, hsn_code,
          quantity, unit, cost_price, rate, tax_inclusive, is_paint_base, color_code, stainer_price,
          bundled_rate, gst_rate, gst_amount, discount, total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          itemId,
          draftId,
          item.product_id || null,
          item.variant_id || null,
          item.product_name,
          item.pack_size || '',
          item.hsn_code || '3208',
          item.quantity,
          item.unit || 'Pieces',
          item.cost_price || 0,
          item.rate,
          item.tax_inclusive !== false ? 1 : 0,
          item.is_paint_base ? 1 : 0,
          item.color_code || '',
          item.stainer_price || 0,
          item.bundled_rate || item.rate,
          item.gst_rate || 0,
          item.gst_amount || 0,
          item.discount || 0,
          item.total
        ]
      );
    }

    return this.getInvoiceById(draftId)!;
  },

  // 1-Click Order Conversion to Sales Invoice or Tax Invoice
  convertOrder(orderId: string, targetType: 'SALES_INVOICE' | 'TAX_INVOICE'): Invoice {
    const order = this.getInvoiceById(orderId);
    if (!order) throw new Error('Order not found');
    if (order.invoice_type !== 'ORDER') throw new Error('Only Orders can be converted');

    const newInvoiceNumber = settingsService.getNextInvoiceNumber(targetType);

    // Calculate taxes if converting to Tax Invoice
    let cgst = 0;
    let sgst = 0;
    let totalTax = 0;
    let grandTotal = order.subtotal - order.discount_amount;

    const convertedItems: InvoiceItem[] = order.items.map((item) => {
      let itemTax = 0;
      if (targetType === 'TAX_INVOICE') {
        const rateTax = (item.bundled_rate * (item.gst_rate || 18)) / 100;
        itemTax = rateTax * item.quantity;
      }
      return {
        ...item,
        gst_amount: itemTax,
        total: item.quantity * item.bundled_rate + itemTax
      };
    });

    if (targetType === 'TAX_INVOICE') {
      totalTax = convertedItems.reduce((acc, it) => acc + (it.gst_amount || 0), 0);
      cgst = totalTax / 2;
      sgst = totalTax / 2;
      grandTotal += totalTax;
    }

    const roundOff = Math.round(grandTotal) - grandTotal;
    const finalGrandTotal = Math.round(grandTotal);

    const newInvoice = this.createInvoice({
      invoice_type: targetType,
      invoice_number: newInvoiceNumber,
      date: new Date().toISOString().slice(0, 10),
      party_id: order.party_id,
      party_name: order.party_name,
      party_phone: order.party_phone,
      party_address: order.party_address,
      party_gstin: order.party_gstin,
      subtotal: order.subtotal,
      discount_type: order.discount_type,
      discount_val: order.discount_val,
      discount_amount: order.discount_amount,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: 0,
      total_tax: totalTax,
      round_off: roundOff,
      grand_total: finalGrandTotal,
      amount_paid: order.amount_paid,
      balance_due: finalGrandTotal - order.amount_paid,
      payment_status: order.amount_paid >= finalGrandTotal ? 'PAID' : (order.amount_paid > 0 ? 'PARTIAL' : 'UNPAID'),
      payment_mode: order.payment_mode,
      notes: `Converted from Order #${order.invoice_number}`,
      items: convertedItems
    });

    // Mark original order as CONVERTED
    dbService.run(
      `UPDATE invoices SET payment_status = 'CONVERTED', converted_to_id = ?, converted_to_type = ? WHERE id = ?`,
      [newInvoice.id, targetType, orderId]
    );

    return newInvoice;
  },

  // 1-Click Estimate Conversion to Sales Invoice or Tax Invoice
  convertEstimate(estimateId: string, targetType: 'SALES_INVOICE' | 'TAX_INVOICE'): Invoice {
    const est = this.getInvoiceById(estimateId);
    if (!est) throw new Error('Estimate not found');
    if (est.invoice_type !== 'ESTIMATE') throw new Error('Only Estimates can be converted');

    const newInvoiceNumber = settingsService.getNextInvoiceNumber(targetType);

    // Calculate taxes if converting to Tax Invoice
    let cgst = 0;
    let sgst = 0;
    let totalTax = 0;
    let grandTotal = est.subtotal - est.discount_amount;

    const convertedItems: InvoiceItem[] = est.items.map((item) => {
      let itemTax = 0;
      if (targetType === 'TAX_INVOICE') {
        const rateTax = (item.bundled_rate * (item.gst_rate || 18)) / 100;
        itemTax = rateTax * item.quantity;
      }
      return {
        ...item,
        gst_amount: itemTax,
        total: item.quantity * item.bundled_rate + itemTax
      };
    });

    if (targetType === 'TAX_INVOICE') {
      totalTax = convertedItems.reduce((acc, it) => acc + (it.gst_amount || 0), 0);
      cgst = totalTax / 2;
      sgst = totalTax / 2;
      grandTotal += totalTax;
    }

    const roundOff = Math.round(grandTotal) - grandTotal;
    const finalGrandTotal = Math.round(grandTotal);

    const newInvoice = this.createInvoice({
      invoice_type: targetType,
      invoice_number: newInvoiceNumber,
      date: new Date().toISOString().slice(0, 10),
      party_id: est.party_id,
      party_name: est.party_name,
      party_phone: est.party_phone,
      party_address: est.party_address,
      party_gstin: est.party_gstin,
      subtotal: est.subtotal,
      discount_type: est.discount_type,
      discount_val: est.discount_val,
      discount_amount: est.discount_amount,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: 0,
      total_tax: totalTax,
      round_off: roundOff,
      grand_total: finalGrandTotal,
      amount_paid: est.amount_paid,
      balance_due: finalGrandTotal - est.amount_paid,
      payment_status: est.amount_paid >= finalGrandTotal ? 'PAID' : (est.amount_paid > 0 ? 'PARTIAL' : 'UNPAID'),
      payment_mode: est.payment_mode,
      notes: `Converted from Estimate #${est.invoice_number}`,
      items: convertedItems
    });

    // Mark original estimate as CONVERTED
    dbService.run(
      `UPDATE invoices SET payment_status = 'CONVERTED', converted_to_id = ?, converted_to_type = ? WHERE id = ?`,
      [newInvoice.id, targetType, estimateId]
    );

    return newInvoice;
  },

  getDueEstimateReminders(): Invoice[] {
    const today = new Date().toISOString().slice(0, 10);
    const invoices = this.getInvoices('ESTIMATE');
    return invoices.filter(
      (inv) =>
        inv.follow_up_date &&
        inv.follow_up_date <= today &&
        !inv.follow_up_dismissed &&
        inv.payment_status !== 'CONVERTED'
    );
  },

  setEstimateReminder(invoiceId: string, reminderDate: string, note?: string): void {
    dbService.run(
      `UPDATE invoices SET follow_up_date = ?, follow_up_note = ?, follow_up_dismissed = 0 WHERE id = ?`,
      [reminderDate, note || '', invoiceId]
    );
  },

  dismissEstimateReminder(invoiceId: string): void {
    dbService.run(`UPDATE invoices SET follow_up_dismissed = 1 WHERE id = ?`, [invoiceId]);
  },

  rescheduleEstimateReminder(invoiceId: string, newDate: string): void {
    dbService.run(`UPDATE invoices SET follow_up_date = ?, follow_up_dismissed = 0 WHERE id = ?`, [
      newDate,
      invoiceId
    ]);
  },

  deleteInvoice(id: string): void {
    const inv = this.getInvoiceById(id);
    if (!inv) return;

    // 1. Rollback inventory stock if Sales Invoice or Tax Invoice AND NOT a draft
    if (!inv.is_draft && inv.payment_status !== 'DRAFT' && (inv.invoice_type === 'SALES_INVOICE' || inv.invoice_type === 'TAX_INVOICE')) {
      const locations = inventoryService.getLocations();
      const primaryLoc = locations[0]?.id || 'loc_shop';
      for (const item of (inv.items || [])) {
        if (item.variant_id) {
          inventoryService.adjustStock(item.variant_id, primaryLoc, item.quantity);
        }
      }
    }

    // 2. Reverse Party Ledger and recalculate party balance if linked
    if (inv.party_id) {
      dbService.run('DELETE FROM party_ledger WHERE party_id = ? AND reference_no = ?', [inv.party_id, inv.invoice_number]);
      const balRows = dbService.query<{ bal: number }>(
        `SELECT (p.opening_balance + COALESCE((SELECT SUM(debit - credit) FROM party_ledger WHERE party_id = p.id), 0)) as bal
         FROM parties p WHERE p.id = ?`,
        [inv.party_id]
      );
      const newBal = balRows.length > 0 && balRows[0].bal !== null ? Number(balRows[0].bal) : 0;
      dbService.run('UPDATE parties SET current_balance = ? WHERE id = ?', [newBal, inv.party_id]);
    }

    // 3. Delete from invoice_items, invoice_payments, and invoices
    dbService.run('DELETE FROM invoice_items WHERE invoice_id = ?', [id]);
    dbService.run('DELETE FROM invoice_payments WHERE invoice_id = ?', [id]);
    dbService.run('DELETE FROM invoices WHERE id = ?', [id]);
  },

  getInvoiceSnapshot(id: string) {
    const inv = this.getInvoiceById(id);
    if (!inv) return null;
    const items = dbService.query<any>('SELECT * FROM invoice_items WHERE invoice_id = ?', [id]);
    const payments = dbService.query<any>('SELECT * FROM invoice_payments WHERE invoice_id = ?', [id]);
    const ledger = inv.party_id
      ? dbService.query<any>('SELECT * FROM party_ledger WHERE party_id = ? AND reference_no = ?', [
          inv.party_id,
          inv.invoice_number,
        ])
      : [];
    return { inv, items, payments, ledger };
  },

  restoreInvoice(snapshot: any): void {
    if (!snapshot || !snapshot.inv) return;
    const inv = snapshot.inv;

    dbService.run(
      `INSERT OR REPLACE INTO invoices (
        id, invoice_type, invoice_number, date, party_id, party_name, party_phone, party_address, party_gstin,
        subtotal, discount_type, discount_val, discount_amount, cgst_amount, sgst_amount, igst_amount,
        total_tax, round_off, grand_total, previous_due_added, amount_paid, balance_due, due_date, due_amount,
        is_draft, payment_status, payment_mode, converted_to_id, converted_to_type, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        inv.id,
        inv.invoice_type,
        inv.invoice_number,
        inv.date,
        inv.party_id,
        inv.party_name,
        inv.party_phone,
        inv.party_address,
        inv.party_gstin,
        inv.subtotal,
        inv.discount_type || 'FLAT',
        inv.discount_val || 0,
        inv.discount_amount || 0,
        inv.cgst_amount || 0,
        inv.sgst_amount || 0,
        inv.igst_amount || 0,
        inv.total_tax || 0,
        inv.round_off || 0,
        inv.grand_total,
        inv.previous_due_added || 0,
        inv.amount_paid,
        inv.balance_due,
        inv.due_date,
        inv.due_amount || 0,
        inv.is_draft ? 1 : 0,
        inv.payment_status,
        inv.payment_mode || 'Cash',
        inv.converted_to_id || null,
        inv.converted_to_type || null,
        inv.notes || '',
        inv.created_at || new Date().toISOString(),
      ]
    );

    if (snapshot.items) {
      for (const item of snapshot.items) {
        dbService.run(
          `INSERT OR REPLACE INTO invoice_items (
            id, invoice_id, product_id, variant_id, product_name, pack_size, hsn_code, quantity, unit,
            cost_price, rate, is_paint_base, color_code, stainer_price, bundled_rate, gst_rate, gst_amount, discount, total, custom_fields_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.id,
            item.invoice_id,
            item.product_id,
            item.variant_id,
            item.product_name,
            item.pack_size,
            item.hsn_code,
            item.quantity,
            item.unit,
            item.cost_price,
            item.rate,
            item.is_paint_base,
            item.color_code,
            item.stainer_price,
            item.bundled_rate,
            item.gst_rate,
            item.gst_amount,
            item.discount,
            item.total,
            item.custom_fields_json,
          ]
        );
      }
    }

    // Re-deduct inventory stock if finalized bill
    if (
      !inv.is_draft &&
      inv.payment_status !== 'DRAFT' &&
      (inv.invoice_type === 'SALES_INVOICE' || inv.invoice_type === 'TAX_INVOICE')
    ) {
      const locations = inventoryService.getLocations();
      const primaryLoc = locations[0]?.id || 'loc_shop';
      for (const item of snapshot.items || []) {
        if (item.variant_id) {
          inventoryService.adjustStock(item.variant_id, primaryLoc, -item.quantity);
        }
      }
    }

    if (snapshot.payments) {
      for (const p of snapshot.payments) {
        dbService.run(
          `INSERT OR REPLACE INTO invoice_payments (
            id, invoice_id, invoice_number, party_id, party_name, payment_date, amount, payment_mode, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            p.id,
            p.invoice_id,
            p.invoice_number,
            p.party_id,
            p.party_name,
            p.payment_date,
            p.amount,
            p.payment_mode,
            p.notes,
            p.created_at || new Date().toISOString(),
          ]
        );
      }
    }

    if (snapshot.ledger && inv.party_id) {
      for (const l of snapshot.ledger) {
        dbService.run(
          `INSERT OR REPLACE INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [l.id, l.party_id, l.date, l.type, l.reference_no, l.debit, l.credit, l.balance, l.payment_mode, l.notes]
        );
      }
      const balRows = dbService.query<{ bal: number }>(
        `SELECT (p.opening_balance + COALESCE((SELECT SUM(debit - credit) FROM party_ledger WHERE party_id = p.id AND type != 'OPENING_BAL'), 0)) as bal
         FROM parties p WHERE p.id = ?`,
        [inv.party_id]
      );
      const newBal = balRows.length > 0 && balRows[0].bal !== null ? Number(balRows[0].bal) : 0;
      dbService.run('UPDATE parties SET current_balance = ? WHERE id = ?', [newBal, inv.party_id]);
    }
  },

  getAvailableInvoiceGaps(mode: BillingMode): string[] {
    return settingsService.getAvailableInvoiceGaps(mode);
  },

  isInvoiceNumberTaken(invoiceNumber: string, excludeId?: string): boolean {
    return settingsService.isInvoiceNumberTaken(invoiceNumber, excludeId);
  },

  // Record an installment / subsequent due payment on a specific date
  recordInvoiceDuePayment(data: {
    invoice_id: string;
    amount: number;
    payment_date: string;
    payment_mode: string;
    notes?: string;
  }): Invoice {
    const inv = this.getInvoiceById(data.invoice_id);
    if (!inv) throw new Error('Invoice not found');

    const paymentAmount = Number(data.amount) || 0;
    if (paymentAmount <= 0) throw new Error('Invalid payment amount');

    const newAmountPaid = Number(((inv.amount_paid || 0) + paymentAmount).toFixed(2));
    const newBalanceDue = Math.max(0, Number((inv.grand_total - newAmountPaid).toFixed(2)));
    const newStatus: 'PAID' | 'PARTIAL' | 'UNPAID' = newBalanceDue <= 0.01 ? 'PAID' : 'PARTIAL';

    const potentialProfit = inv.potential_profit !== undefined && inv.potential_profit !== null && inv.potential_profit > 0
      ? Number(inv.potential_profit)
      : calculateInvoicePotentialProfit(inv.items, inv.discount_amount);

    const invGrandTotal = Number(inv.grand_total) > 0 ? Number(inv.grand_total) : 1;
    const currentUnrealized = inv.unrealized_profit !== undefined && inv.unrealized_profit !== null
      ? Number(inv.unrealized_profit)
      : Math.max(0, potentialProfit - (inv.realized_profit || 0));

    const proportionalProfit = Math.min(
      currentUnrealized,
      Number(((paymentAmount * potentialProfit) / invGrandTotal).toFixed(2))
    );

    const newRealizedProfit = Number(((inv.realized_profit || 0) + proportionalProfit).toFixed(2));
    const newUnrealizedProfit = Math.max(0, Number((potentialProfit - newRealizedProfit).toFixed(2)));

    // 1. Log payment in invoice_payments table with realized_profit and is_previous_due_recovery = 1
    dbService.run(
      `INSERT INTO invoice_payments (
        id, invoice_id, invoice_number, party_id, party_name, payment_date, amount,
        realized_profit, is_previous_due_recovery, payment_mode, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, datetime('now'))`,
      [
        'pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        inv.id,
        inv.invoice_number,
        inv.party_id || null,
        inv.party_name,
        data.payment_date,
        paymentAmount,
        proportionalProfit,
        data.payment_mode || 'Cash',
        data.notes || 'Subsequent Due Collection'
      ]
    );

    // 2. Update invoice's amount_paid, balance_due, payment_status, realized_profit, unrealized_profit
    let updatedPaymentMode = inv.payment_mode;
    if (!updatedPaymentMode || updatedPaymentMode === 'Credit / Due') {
      updatedPaymentMode = data.payment_mode || 'Cash';
    } else if (data.payment_mode && !updatedPaymentMode.includes(data.payment_mode)) {
      updatedPaymentMode = `${updatedPaymentMode}, ${data.payment_mode}`;
    }

    dbService.run(
      `UPDATE invoices SET amount_paid = ?, balance_due = ?, payment_status = ?, payment_mode = ?, potential_profit = ?, realized_profit = ?, unrealized_profit = ? WHERE id = ?`,
      [newAmountPaid, newBalanceDue, newStatus, updatedPaymentMode, potentialProfit, newRealizedProfit, newUnrealizedProfit, inv.id]
    );

    // 3. Update customer party ledger if linked
    if (inv.party_id) {
      partyService.recordPartyPayment({
        party_id: inv.party_id,
        amount: paymentAmount,
        type: 'PAYMENT_RECEIVED',
        payment_mode: data.payment_mode || 'Cash',
        notes: `Due payment collected for Bill #${inv.invoice_number} on ${data.payment_date}${data.notes ? ` (${data.notes})` : ''}`,
        reference_no: `DUE-${inv.invoice_number}`
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
    }

    return this.getInvoiceById(inv.id)!;
  },

  // Delete a recorded collection / previous due recovery and restore pending due in Digital Khata
  deletePaymentCollection(paymentId: string): void {
    const payments = dbService.query<any>('SELECT * FROM invoice_payments WHERE id = ?', [paymentId]);
    const pay = payments[0];
    if (!pay) throw new Error('Payment record not found');

    const amount = Number(pay.amount) || 0;
    const relProfit = Number(pay.realized_profit) || 0;

    // 1. If linked to an invoice, rollback invoice amount_paid, balance_due, and profit
    if (pay.invoice_id && !pay.invoice_id.startsWith('OPENING_BAL_')) {
      const inv = this.getInvoiceById(pay.invoice_id);
      if (inv) {
        const newPaid = Math.max(0, Number(((inv.amount_paid || 0) - amount).toFixed(2)));
        const newDue = Number((inv.grand_total - newPaid).toFixed(2));
        const newStatus: 'PAID' | 'PARTIAL' | 'UNPAID' = newDue <= 0.01 ? 'PAID' : (newPaid > 0 ? 'PARTIAL' : 'UNPAID');
        const newRealized = Math.max(0, Number(((inv.realized_profit || 0) - relProfit).toFixed(2)));
        const newUnrealized = Math.max(0, Number(((inv.potential_profit || 0) - newRealized).toFixed(2)));

        dbService.run(
          'UPDATE invoices SET amount_paid = ?, balance_due = ?, payment_status = ?, realized_profit = ?, unrealized_profit = ? WHERE id = ?',
          [newPaid, newDue, newStatus, newRealized, newUnrealized, inv.id]
        );
      }
    }

    // 2. Restore pending due in Party Khata (add amount back to customer's current_balance)
    if (pay.party_id) {
      dbService.run(
        'UPDATE parties SET current_balance = current_balance + ? WHERE id = ?',
        [amount, pay.party_id]
      );

      // Add a ledger reversal entry so running balance is accurate
      const p = dbService.query<any>('SELECT current_balance FROM parties WHERE id = ?', [pay.party_id])[0];
      const runningBal = p ? p.current_balance : 0;
      dbService.run(
        `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
         VALUES (?, ?, date('now'), 'REVERSAL', ?, ?, 0, ?, ?, ?)`,
        [
          'pl_rev_' + Date.now(),
          pay.party_id,
          'REV-' + (pay.invoice_number || 'PAY'),
          amount,
          runningBal,
          pay.payment_mode || 'Cash',
          `Reversal / deletion of payment collection (was ₹${amount})`
        ]
      );
    }

    // 3. Delete from invoice_payments
    dbService.run('DELETE FROM invoice_payments WHERE id = ?', [paymentId]);

    // 4. Dispatch events
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
      window.dispatchEvent(new CustomEvent('parties-data-changed'));
    }
  },

  // Manually update payment status on past bill
  updateInvoicePaymentStatus(
    invoiceId: string,
    newStatus: 'PAID' | 'PARTIAL' | 'UNPAID',
    paymentData?: {
      amount?: number;
      payment_date?: string;
      payment_mode?: string;
      notes?: string;
    }
  ): Invoice {
    const inv = this.getInvoiceById(invoiceId);
    if (!inv) throw new Error('Invoice not found');

    const paymentDate = paymentData?.payment_date || new Date().toISOString().slice(0, 10);
    const paymentMode = paymentData?.payment_mode || 'Cash';

    if (newStatus === 'PAID') {
      const remainingDue = inv.balance_due;
      if (remainingDue > 0) {
        this.recordInvoiceDuePayment({
          invoice_id: invoiceId,
          amount: remainingDue,
          payment_date: paymentDate,
          payment_mode: paymentMode,
          notes: paymentData?.notes || 'Marked as Fully Paid'
        });
      } else {
        dbService.run("UPDATE invoices SET payment_status = 'PAID' WHERE id = ?", [invoiceId]);
      }
    } else if (newStatus === 'UNPAID') {
      dbService.run(
        "UPDATE invoices SET amount_paid = 0, balance_due = grand_total, payment_status = 'UNPAID', realized_profit = 0, unrealized_profit = potential_profit WHERE id = ?",
        [invoiceId]
      );
    } else if (newStatus === 'PARTIAL' && paymentData?.amount && paymentData.amount > 0) {
      this.recordInvoiceDuePayment({
        invoice_id: invoiceId,
        amount: paymentData.amount,
        payment_date: paymentDate,
        payment_mode: paymentMode,
        notes: paymentData?.notes || 'Partial installment collected'
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
    }

    return this.getInvoiceById(invoiceId)!;
  },

  // Get invoice payment logs
  getInvoicePayments(invoiceId?: string): any[] {
    if (invoiceId) {
      return dbService.query<any>(
        'SELECT * FROM invoice_payments WHERE invoice_id = ? ORDER BY payment_date DESC, created_at DESC',
        [invoiceId]
      );
    }
    return dbService.query<any>('SELECT * FROM invoice_payments ORDER BY payment_date DESC, created_at DESC');
  },

  // Dedicated Sales Report Computation (Daily & Custom Duration Credit/Collection Breakdown)
  getSalesReport(startDate: string, endDate: string): SalesReportData {
    // 1. Invoices generated in this date window with line items fully populated
    const allInvoices = this.getInvoices();
    const invoices = allInvoices.filter(
      (inv) =>
        (inv.invoice_type === 'SALES_INVOICE' || inv.invoice_type === 'TAX_INVOICE') &&
        inv.date >= startDate &&
        inv.date <= endDate &&
        !inv.is_draft
    );

    const totalBilled = invoices.reduce((sum, inv) => sum + (inv.grand_total || 0), 0);
    const totalCreditGiven = invoices.reduce((sum, inv) => sum + (inv.balance_due || 0), 0);
    const totalPotentialProfit = invoices.reduce((sum, inv) => sum + (inv.potential_profit || 0), 0);
    const totalUnrealizedProfit = invoices.reduce((sum, inv) => sum + (inv.unrealized_profit || 0), 0);

    // GST Liability / Output Tax strictly from Tax Invoice (GST) bills ONLY
    const taxInvoices = invoices.filter((inv) => inv.invoice_type === 'TAX_INVOICE');
    const salesInvoices = invoices.filter((inv) => inv.invoice_type === 'SALES_INVOICE');

    const totalSalesInvoiceBilled = salesInvoices.reduce((sum, inv) => sum + (inv.grand_total || 0), 0);
    const totalTaxInvoiceBilled = taxInvoices.reduce((sum, inv) => sum + (inv.grand_total || 0), 0);

    const cgstCollected = taxInvoices.reduce((sum, inv) => sum + (inv.cgst_amount || 0), 0);
    const sgstCollected = taxInvoices.reduce((sum, inv) => sum + (inv.sgst_amount || 0), 0);
    const igstCollected = taxInvoices.reduce((sum, inv) => sum + (inv.igst_amount || 0), 0);
    const outputTaxCollected = taxInvoices.reduce((sum, inv) => sum + (inv.total_tax || ((inv.cgst_amount || 0) + (inv.sgst_amount || 0) + (inv.igst_amount || 0))), 0);

    // 2. Collections received during this period (all invoice_payments where payment_date is within window)
    const collections = dbService.query<any>(
      `SELECT p.*, i.date as invoice_original_date, i.grand_total as invoice_grand_total, i.potential_profit as invoice_potential_profit
       FROM invoice_payments p
       LEFT JOIN invoices i ON p.invoice_id = i.id
       WHERE p.payment_date >= ? AND p.payment_date <= ?
         AND (p.party_id IS NULL OR p.party_id NOT IN (SELECT id FROM parties WHERE party_type = 'Supplier'))
         AND (p.notes IS NULL OR p.notes NOT LIKE '%Purchase Bill%')
       ORDER BY p.payment_date DESC, p.created_at DESC`,
      [startDate, endDate]
    );

    // Calculate direct bill payments vs previous dues collected, and their cash-realized profits
    let directSalesCash = 0;
    let directSalesProfit = 0;
    let previousDuesCollected = 0;
    let previousDuesRealizedProfit = 0;

    collections.forEach((col) => {
      const amt = Number(col.amount) || 0;
      const relProfit = Number(col.realized_profit) || 0;
      const isDueRecovery =
        col.is_previous_due_recovery === 1 ||
        col.is_previous_due_recovery === true ||
        (col.notes && col.notes !== 'Initial Bill Payment') ||
        (col.invoice_original_date && col.invoice_original_date < startDate);

      if (isDueRecovery) {
        previousDuesCollected += amt;
        previousDuesRealizedProfit += relProfit;
      } else {
        directSalesCash += amt;
        directSalesProfit += relProfit;
      }
    });

    const totalNetCollection = directSalesCash + previousDuesCollected;
    const totalRealizedProfit = Number((directSalesProfit + previousDuesRealizedProfit).toFixed(2));

    // Total Cost of goods for period invoices
    let totalCostOfGoods = 0;
    const invoicesWithProfit = invoices.map((inv) => {
      let invCost = 0;
      (inv.items || []).forEach((it: InvoiceItem) => {
        const qty = Number(it.quantity) || 0;
        const costPrice = Number(it.cost_price) || 0;
        invCost += costPrice * qty;
      });
      totalCostOfGoods += invCost;
      return {
        ...inv,
        profit: inv.realized_profit || 0,
        cost_total: invCost
      };
    });

    const profitMarginPct = totalCostOfGoods > 0 ? (totalRealizedProfit / totalCostOfGoods) * 100 : 0;

    // Group credit given by party
    const partyCreditMap: Record<string, { party_id?: string; party_name: string; party_phone?: string; invoice_count: number; credit_amount: number }> = {};
    invoices.forEach((inv) => {
      if (inv.balance_due > 0) {
        const key = inv.party_id || inv.party_name;
        if (!partyCreditMap[key]) {
          partyCreditMap[key] = {
            party_id: inv.party_id,
            party_name: inv.party_name,
            party_phone: inv.party_phone,
            invoice_count: 0,
            credit_amount: 0
          };
        }
        partyCreditMap[key].invoice_count++;
        partyCreditMap[key].credit_amount += inv.balance_due;
      }
    });
    const creditByParty = Object.values(partyCreditMap).sort((a, b) => b.credit_amount - a.credit_amount);

    return {
      startDate,
      endDate,
      totalBilled,
      directSalesCash,
      totalCreditGiven,
      previousDuesCollected,
      totalNetCollection,
      totalRealizedProfit,
      directSalesProfit: Number(directSalesProfit.toFixed(2)),
      previousDuesRealizedProfit: Number(previousDuesRealizedProfit.toFixed(2)),
      totalPotentialProfit: Number(totalPotentialProfit.toFixed(2)),
      totalUnrealizedProfit: Number(totalUnrealizedProfit.toFixed(2)),
      totalProfit: totalRealizedProfit,
      profitMarginPct,
      totalSalesInvoiceBilled: Number(totalSalesInvoiceBilled.toFixed(2)),
      totalTaxInvoiceBilled: Number(totalTaxInvoiceBilled.toFixed(2)),
      outputTaxCollected: Number(outputTaxCollected.toFixed(2)),
      cgstCollected: Number(cgstCollected.toFixed(2)),
      sgstCollected: Number(sgstCollected.toFixed(2)),
      igstCollected: Number(igstCollected.toFixed(2)),
      invoices: invoicesWithProfit,
      collections,
      creditByParty
    };
  }
};
