import { dbService } from '../database/db';
import { Purchase, PurchaseItem } from '../types';
import { inventoryService } from './inventoryService';
import { partyService } from './partyService';

export const purchaseService = {
  getPurchases(): Purchase[] {
    const purchases = dbService.query<any>('SELECT * FROM purchases ORDER BY date DESC, created_at DESC');
    const items = dbService.query<PurchaseItem>('SELECT * FROM purchase_items ORDER BY id ASC');

    const itemMap: Record<string, PurchaseItem[]> = {};
    items.forEach(it => {
      if (!it.purchase_id) return;
      if (!itemMap[it.purchase_id]) itemMap[it.purchase_id] = [];
      itemMap[it.purchase_id].push(it);
    });

    return purchases.map(p => ({
      ...p,
      items: itemMap[p.id] || []
    }));
  },

  getPurchaseById(id: string): Purchase | null {
    const p = this.getPurchases();
    return p.find(x => x.id === id) || null;
  },

  createPurchase(purchase: Omit<Purchase, 'id' | 'created_at'>): Purchase {
    const id = 'pur_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const amountPaid = purchase.amount_paid !== undefined ? purchase.amount_paid : (purchase.payment_mode === 'Credit / Due (Khata)' ? 0 : purchase.grand_total);
    const balanceDue = Math.max(0, purchase.grand_total - amountPaid);
    const paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID' = balanceDue <= 0.01 ? 'PAID' : (amountPaid > 0 ? 'PARTIAL' : 'UNPAID');

    dbService.run(
      `INSERT INTO purchases (
        id, bill_no, date, supplier_id, supplier_name, supplier_gstin,
        total_taxable, total_gst_input, discount, extra_charges, round_off, grand_total, amount_paid, balance_due,
        payment_status, due_date, scheduled_pay_amount, payment_mode, purchase_mode, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        id,
        purchase.bill_no.trim(),
        purchase.date,
        purchase.supplier_id,
        purchase.supplier_name.trim(),
        purchase.supplier_gstin || '',
        purchase.total_taxable || 0,
        purchase.total_gst_input || 0, // Dedicated Total GST Input (₹) field for ITC tracking!
        purchase.discount || 0,
        purchase.extra_charges || 0,
        purchase.round_off || 0,
        purchase.grand_total || 0,
        amountPaid,
        balanceDue,
        paymentStatus,
        purchase.due_date || null,
        purchase.scheduled_pay_amount || 0,
        purchase.payment_mode || 'Cash',
        purchase.purchase_mode || 'GST',
        purchase.notes || ''
      ]
    );

    // CRITICAL REQUIREMENT: Purchases and Inventory Stock updates MUST NEVER auto-add entries into Business Expenses!
    // The Expenses module is strictly for operational expenses (electricity, rent, labor, etc.).

    // Save items & Auto-Increment Inventory & Auto-Update Purchase Price
    for (const item of purchase.items) {
      const itemId = 'pi_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
      
      // Determine base quantity (Carton -> Pieces conversion)
      const variantRows = dbService.query<any>('SELECT * FROM product_variants WHERE id = ?', [item.variant_id]);
      const variant = variantRows[0];
      let baseQty = item.quantity;
      if (variant && item.unit === variant.secondary_unit) {
        baseQty = item.quantity * (variant.conversion_factor || 1);
      }

      dbService.run(
        `INSERT INTO purchase_items (
          id, purchase_id, product_id, variant_id, product_name, category_name, hsn_code, pack_size,
          location_id, location_name, unit, quantity, base_quantity, rate, selling_rate, gst_rate, gst_amount, total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          itemId,
          id,
          item.product_id,
          item.variant_id,
          item.product_name,
          item.category_name || '',
          item.hsn_code || '',
          item.pack_size,
          item.location_id,
          item.location_name,
          item.unit,
          item.quantity,
          baseQty,
          item.rate,
          item.selling_rate || 0,
          item.gst_rate || 18,
          item.gst_amount || 0,
          item.total
        ]
      );

      // 1. Auto-Increment Inventory in selected Location
      inventoryService.adjustStock(item.variant_id, item.location_id, baseQty);

      // 2. Auto-Update Purchase Price & append to Purchase Price History Log
      // Calculate unit rate in base units if purchased in cartons
      const unitRate = item.unit === variant?.secondary_unit && variant?.conversion_factor > 0
        ? item.rate / variant.conversion_factor
        : item.rate;

      if (variant && Math.abs(variant.purchase_price - unitRate) > 0.01) {
        dbService.run(
          'UPDATE product_variants SET purchase_price = ? WHERE id = ?',
          [unitRate, item.variant_id]
        );

        inventoryService.addPriceHistoryLog(
          item.variant_id,
          purchase.supplier_name,
          unitRate,
          purchase.bill_no,
          `Auto-updated via Purchase Bill #${purchase.bill_no} (${item.quantity} ${item.unit} @ ₹${item.rate})`
        );
      }

      // 3. Auto-Update Selling Rate (Retail / MRP) if changed
      if (variant && item.selling_rate && item.selling_rate > 0 && Math.abs((variant.retail_price || 0) - item.selling_rate) > 0.01) {
        dbService.run(
          'UPDATE product_variants SET retail_price = ? WHERE id = ?',
          [item.selling_rate, item.variant_id]
        );
      }
    }

    // 4. Update Supplier Khata & Ledger without EVER inserting into customer invoice_payments!
    if (purchase.supplier_id) {
      const supplierRows = dbService.query<any>('SELECT * FROM parties WHERE id = ?', [purchase.supplier_id]);
      const supplier = supplierRows[0];
      if (supplier) {
        const curBal = Number(supplier.current_balance) || 0;
        // In this POS: for a supplier, money we owe is negative balance (liability increases by balanceDue)
        const newBalance = Number((curBal - balanceDue).toFixed(2));

        // Insert purchase bill entry in party_ledger
        dbService.run(
          `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
           VALUES (?, ?, ?, 'PURCHASE_BILL', ?, 0, ?, ?, ?, ?)`,
          [
            'pl_pur_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
            purchase.supplier_id,
            purchase.date,
            purchase.bill_no,
            purchase.grand_total,
            Number((curBal - purchase.grand_total).toFixed(2)),
            purchase.payment_mode,
            `Inward Purchase Bill #${purchase.bill_no}`
          ]
        );

        // If initial payment was made, insert payment given entry
        if (amountPaid > 0) {
          dbService.run(
            `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
             VALUES (?, ?, ?, 'PAYMENT_GIVEN', ?, ?, 0, ?, ?, ?)`,
            [
              'pl_pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
              purchase.supplier_id,
              purchase.date,
              `PAY-${purchase.bill_no}`,
              amountPaid,
              newBalance,
              purchase.payment_mode,
              `Initial payment for Purchase Bill #${purchase.bill_no}`
            ]
          );
        }

        // Update supplier current balance in parties table
        dbService.run('UPDATE parties SET current_balance = ? WHERE id = ?', [newBalance, purchase.supplier_id]);

        // Set due date and scheduled payment if provided
        if (purchase.due_date && balanceDue > 0) {
          partyService.setSupplierSchedule(purchase.supplier_id, purchase.due_date, purchase.scheduled_pay_amount || balanceDue);
        }
      }
    }

    // Dispatch global events so Inventory, Khata and Analytics refresh in-place
    try {
      window.dispatchEvent(new CustomEvent('inventory-data-changed'));
      window.dispatchEvent(new CustomEvent('parties-data-changed'));
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
    } catch (e) {
      // ignore
    }

    return this.getPurchaseById(id)!;
  },

  updatePurchase(id: string, purchase: Omit<Purchase, 'id' | 'created_at'>): Purchase {
    const oldPurchase = this.getPurchaseById(id);
    if (!oldPurchase) throw new Error('Purchase bill not found');

    // 1. Rollback old line item stock
    for (const oldIt of oldPurchase.items) {
      inventoryService.adjustStock(oldIt.variant_id, oldIt.location_id, -oldIt.base_quantity);
    }
    dbService.run('DELETE FROM purchase_items WHERE purchase_id = ?', [id]);

    // 2. Rollback old supplier balance
    const oldDue = Number(oldPurchase.balance_due) || 0;
    if (oldPurchase.supplier_id && oldDue > 0) {
      dbService.run('UPDATE parties SET current_balance = current_balance + ? WHERE id = ?', [oldDue, oldPurchase.supplier_id]);
      dbService.run(
        "DELETE FROM party_ledger WHERE party_id = ? AND (reference_no = ? OR reference_no = ?)",
        [oldPurchase.supplier_id, oldPurchase.bill_no, `PAY-${oldPurchase.bill_no}`]
      );
    }

    // 3. Compute new purchase totals
    const amountPaid = purchase.amount_paid !== undefined ? purchase.amount_paid : (purchase.payment_mode === 'Credit / Due (Khata)' ? 0 : purchase.grand_total);
    const balanceDue = Math.max(0, purchase.grand_total - amountPaid);
    const paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID' = balanceDue <= 0.01 ? 'PAID' : (amountPaid > 0 ? 'PARTIAL' : 'UNPAID');

    // 4. Update purchases table in-place under the SAME ID and Bill Number
    dbService.run(
      `UPDATE purchases SET
        bill_no = ?, date = ?, supplier_id = ?, supplier_name = ?, supplier_gstin = ?,
        total_taxable = ?, total_gst_input = ?, discount = ?, extra_charges = ?, round_off = ?, grand_total = ?,
        amount_paid = ?, balance_due = ?, payment_status = ?, due_date = ?, scheduled_pay_amount = ?,
        payment_mode = ?, purchase_mode = ?, notes = ?
      WHERE id = ?`,
      [
        purchase.bill_no.trim(),
        purchase.date,
        purchase.supplier_id,
        purchase.supplier_name.trim(),
        purchase.supplier_gstin || '',
        purchase.total_taxable || 0,
        purchase.total_gst_input || 0,
        purchase.discount || 0,
        purchase.extra_charges || 0,
        purchase.round_off || 0,
        purchase.grand_total || 0,
        amountPaid,
        balanceDue,
        paymentStatus,
        purchase.due_date || null,
        purchase.scheduled_pay_amount || 0,
        purchase.payment_mode || 'Cash',
        purchase.purchase_mode || 'GST',
        purchase.notes || '',
        id
      ]
    );

    // 5. Ingest new line items and apply new stock
    for (const item of purchase.items) {
      const itemId = 'pi_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
      const variantRows = dbService.query<any>('SELECT * FROM product_variants WHERE id = ?', [item.variant_id]);
      const variant = variantRows[0];
      let baseQty = item.quantity;
      if (variant && item.unit === variant.secondary_unit) {
        baseQty = item.quantity * (variant.conversion_factor || 1);
      }

      dbService.run(
        `INSERT INTO purchase_items (
          id, purchase_id, product_id, variant_id, product_name, category_name, hsn_code, pack_size,
          location_id, location_name, unit, quantity, base_quantity, rate, selling_rate, gst_rate, gst_amount, total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          itemId,
          id,
          item.product_id,
          item.variant_id,
          item.product_name,
          item.category_name || '',
          item.hsn_code || '',
          item.pack_size,
          item.location_id,
          item.location_name,
          item.unit,
          item.quantity,
          baseQty,
          item.rate,
          item.selling_rate || 0,
          item.gst_rate || 18,
          item.gst_amount || 0,
          item.total
        ]
      );

      inventoryService.adjustStock(item.variant_id, item.location_id, baseQty);

      const unitRate = item.unit === variant?.secondary_unit && variant?.conversion_factor > 0
        ? item.rate / variant.conversion_factor
        : item.rate;

      if (variant && Math.abs(variant.purchase_price - unitRate) > 0.01) {
        dbService.run('UPDATE product_variants SET purchase_price = ? WHERE id = ?', [unitRate, item.variant_id]);
        inventoryService.addPriceHistoryLog(
          item.variant_id,
          purchase.supplier_name,
          unitRate,
          purchase.bill_no,
          `Updated via Purchase Bill #${purchase.bill_no} (${item.quantity} ${item.unit} @ ₹${item.rate})`
        );
      }

      if (variant && item.selling_rate && item.selling_rate > 0 && Math.abs((variant.retail_price || 0) - item.selling_rate) > 0.01) {
        dbService.run('UPDATE product_variants SET retail_price = ? WHERE id = ?', [item.selling_rate, item.variant_id]);
      }
    }

    // 6. Apply new supplier balance
    if (purchase.supplier_id) {
      const supplierRows = dbService.query<any>('SELECT * FROM parties WHERE id = ?', [purchase.supplier_id]);
      const supplier = supplierRows[0];
      if (supplier) {
        const curBal = Number(supplier.current_balance) || 0;
        const newBalance = Number((curBal - balanceDue).toFixed(2));

        dbService.run(
          `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
           VALUES (?, ?, ?, 'PURCHASE_BILL', ?, 0, ?, ?, ?, ?)`,
          [
            'pl_pur_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
            purchase.supplier_id,
            purchase.date,
            purchase.bill_no,
            purchase.grand_total,
            Number((curBal - purchase.grand_total).toFixed(2)),
            purchase.payment_mode,
            `Updated Inward Purchase Bill #${purchase.bill_no}`
          ]
        );

        if (amountPaid > 0) {
          dbService.run(
            `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
             VALUES (?, ?, ?, 'PAYMENT_GIVEN', ?, ?, 0, ?, ?, ?)`,
            [
              'pl_pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
              purchase.supplier_id,
              purchase.date,
              `PAY-${purchase.bill_no}`,
              amountPaid,
              newBalance,
              purchase.payment_mode,
              `Payment for Purchase Bill #${purchase.bill_no}`
            ]
          );
        }

        dbService.run('UPDATE parties SET current_balance = ? WHERE id = ?', [newBalance, purchase.supplier_id]);

        if (purchase.due_date && balanceDue > 0) {
          partyService.setSupplierSchedule(purchase.supplier_id, purchase.due_date, purchase.scheduled_pay_amount || balanceDue);
        }
      }
    }

    // 7. Update payables table
    try {
      dbService.run(
        `UPDATE payables SET
          amount_to_pay = ?, amount_paid = ?, balance_due = ?, status = ?, due_date = ?, updated_at = datetime('now')
        WHERE bill_reference = ?`,
        [
          purchase.grand_total,
          amountPaid,
          balanceDue,
          balanceDue <= 0.01 ? 'PAID' : (amountPaid > 0 ? 'PARTIAL' : 'PENDING'),
          purchase.due_date || purchase.date,
          `PUR-${purchase.bill_no}`
        ]
      );
    } catch (e) {}

    try {
      window.dispatchEvent(new CustomEvent('inventory-data-changed'));
      window.dispatchEvent(new CustomEvent('parties-data-changed'));
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
    } catch (e) {}

    return this.getPurchaseById(id)!;
  },

  deletePurchase(id: string): void {
    const purchase = this.getPurchaseById(id);
    if (!purchase) return;

    // Rollback stock
    for (const item of purchase.items) {
      inventoryService.adjustStock(item.variant_id, item.location_id, -item.base_quantity);
    }

    // Rollback supplier balance
    const due = Number(purchase.balance_due) || 0;
    if (purchase.supplier_id && due > 0) {
      dbService.run('UPDATE parties SET current_balance = current_balance + ? WHERE id = ?', [due, purchase.supplier_id]);
      dbService.run(
        "DELETE FROM party_ledger WHERE party_id = ? AND (reference_no = ? OR reference_no = ?)",
        [purchase.supplier_id, purchase.bill_no, `PAY-${purchase.bill_no}`]
      );
    }

    // Delete payables record
    try {
      dbService.run('DELETE FROM payables WHERE bill_reference = ?', [`PUR-${purchase.bill_no}`]);
    } catch (e) {}

    dbService.run('DELETE FROM purchase_items WHERE purchase_id = ?', [id]);
    dbService.run('DELETE FROM purchases WHERE id = ?', [id]);

    try {
      window.dispatchEvent(new CustomEvent('inventory-data-changed'));
      window.dispatchEvent(new CustomEvent('parties-data-changed'));
    } catch (e) {}
  },

  getPurchaseSnapshot(id: string) {
    return this.getPurchaseById(id);
  },

  restorePurchase(purchase: Purchase): void {
    if (!purchase) return;
    dbService.run(
      `INSERT OR REPLACE INTO purchases (
        id, bill_no, date, supplier_id, supplier_name, supplier_gstin,
        total_taxable, total_gst_input, discount, extra_charges, round_off, grand_total, amount_paid, balance_due,
        payment_status, due_date, scheduled_pay_amount, payment_mode, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        purchase.id,
        purchase.bill_no,
        purchase.date,
        purchase.supplier_id,
        purchase.supplier_name,
        purchase.supplier_gstin || '',
        purchase.total_taxable,
        purchase.total_gst_input,
        purchase.discount || 0,
        purchase.extra_charges || 0,
        purchase.round_off,
        purchase.grand_total,
        purchase.amount_paid || 0,
        purchase.balance_due || 0,
        purchase.payment_status || 'PAID',
        purchase.due_date || null,
        purchase.scheduled_pay_amount || 0,
        purchase.payment_mode || 'Cash',
        purchase.notes || '',
        purchase.created_at || new Date().toISOString(),
      ]
    );

    for (const item of purchase.items || []) {
      dbService.run(
        `INSERT OR REPLACE INTO purchase_items (
          id, purchase_id, product_id, variant_id, product_name, category_name, hsn_code, pack_size, location_id, location_name, unit, quantity, base_quantity, rate, selling_rate, gst_rate, gst_amount, total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          purchase.id,
          item.product_id,
          item.variant_id,
          item.product_name,
          item.category_name || '',
          item.hsn_code || '',
          item.pack_size,
          item.location_id,
          item.location_name,
          item.unit,
          item.quantity,
          item.base_quantity,
          item.rate,
          item.selling_rate || 0,
          item.gst_rate,
          item.gst_amount,
          item.total,
        ]
      );
      // Re-add stock
      inventoryService.adjustStock(item.variant_id, item.location_id, item.base_quantity);
    }
  }
};
