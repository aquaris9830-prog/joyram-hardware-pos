import { dbService } from '../database/db';
import { Party, PartyLedgerEntry } from '../types';

export const partyService = {
  getParties(): Party[] {
    return dbService.query<Party>(`
      SELECT p.*,
        (
          p.opening_balance + 
          COALESCE((SELECT SUM(debit - credit) FROM party_ledger WHERE party_id = p.id AND type != 'OPENING_BAL'), 0)
        ) as current_balance
      FROM parties p
      ORDER BY p.name ASC
    `);
  },

  getPartyById(id: string): Party | null {
    const list = this.getParties();
    return list.find((p) => p.id === id) || null;
  },

  getPartyCategories(): string[] {
    try {
      const rows = dbService.query<{ name: string }>('SELECT name FROM party_categories ORDER BY is_default DESC, name ASC');
      if (rows.length > 0) {
        return rows.map((r) => r.name).filter((n) => n !== 'Painter (রং মিস্ত্রি)');
      }
    } catch (e) {
      // fallback
    }
    const rows = dbService.query<{ party_type: string }>('SELECT DISTINCT party_type FROM parties');
    const defaults = ['Customer', 'Painter', 'Shopkeeper (B2B/Dealer)', 'Supplier', 'Company', 'Manufacturer'];
    const types = new Set([...defaults, ...rows.map(r => r.party_type)]);
    types.delete('Painter (রং মিস্ত্রি)');
    return Array.from(types);
  },

  addPartyCategory(name: string): string {
    const clean = name.trim();
    if (!clean) throw new Error('Category name cannot be empty');
    if (clean === 'Painter (রং মিস্ত্রি)') throw new Error('Please use "Painter" as category name');
    const id = 'pcat_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    dbService.run('INSERT OR IGNORE INTO party_categories (id, name, is_default) VALUES (?, ?, 0)', [id, clean]);
    return clean;
  },

  deletePartyCategory(name: string): void {
    const clean = name.trim();
    if (!clean) return;
    dbService.run('DELETE FROM party_categories WHERE name = ?', [clean]);
    dbService.run("UPDATE parties SET party_type = 'Customer' WHERE party_type = ?", [clean]);
  },

  saveParty(party: Partial<Party>): Party {
    const isEdit = Boolean(party.id);
    const id = party.id || ('pty_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6));

    let reminderDate: string | null = party.reminder_due_date || null;
    if (party.payment_reminder_days && party.payment_reminder_days > 0 && !party.reminder_due_date) {
      const d = new Date();
      d.setDate(d.getDate() + party.payment_reminder_days);
      reminderDate = d.toISOString().slice(0, 10);
    }

    const desc = party.description !== undefined ? party.description : (party.notes || '');

    if (isEdit) {
      const openingBal = party.opening_balance !== undefined ? party.opening_balance : 0;
      dbService.run(
        `UPDATE parties SET
          name = ?, phone = ?, email = ?, address = ?, gstin = ?, party_type = ?,
          opening_balance = ?, payment_reminder_days = ?, reminder_due_date = ?, scheduled_pay_amount = ?, notes = ?, description = ?
        WHERE id = ?`,
        [
          party.name?.trim(),
          party.phone?.trim() || '',
          party.email?.trim() || '',
          party.address?.trim() || '',
          party.gstin?.trim() || '',
          party.party_type || 'Customer',
          openingBal,
          party.payment_reminder_days || 0,
          reminderDate,
          party.scheduled_pay_amount || 0,
          party.notes || desc,
          desc,
          id,
        ]
      );

      // Also update opening ledger record if exists
      const existingOpening = dbService.query<{ id: string }>(
        'SELECT id FROM party_ledger WHERE party_id = ? AND type = "OPENING_BAL"',
        [id]
      );
      if (existingOpening.length > 0) {
        dbService.run('UPDATE party_ledger SET debit = ?, credit = ?, balance = ? WHERE id = ?', [
          openingBal > 0 ? openingBal : 0,
          openingBal < 0 ? Math.abs(openingBal) : 0,
          openingBal,
          existingOpening[0].id,
        ]);
      } else if (openingBal !== 0) {
        dbService.run(
          `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, notes)
           VALUES (?, ?, date('now'), 'OPENING_BAL', 'OPENING', ?, ?, ?, 'Opening Balance recorded')`,
          [
            'pl_' + Date.now(),
            id,
            openingBal > 0 ? openingBal : 0,
            openingBal < 0 ? Math.abs(openingBal) : 0,
            openingBal,
          ]
        );
      }
    } else {
      const openingBal = party.opening_balance || 0;
      dbService.run(
        `INSERT INTO parties (
          id, name, phone, email, address, gstin, party_type, opening_balance,
          current_balance, payment_reminder_days, reminder_due_date, scheduled_pay_amount, notes, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          id,
          party.name?.trim(),
          party.phone?.trim() || '',
          party.email?.trim() || '',
          party.address?.trim() || '',
          party.gstin?.trim() || '',
          party.party_type || 'Customer',
          openingBal,
          openingBal,
          party.payment_reminder_days || 0,
          reminderDate,
          party.scheduled_pay_amount || 0,
          party.notes || desc,
          desc
        ]
      );

      // Add opening ledger record if not zero
      if (openingBal !== 0) {
        dbService.run(
          `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, notes)
           VALUES (?, ?, date('now'), 'OPENING_BAL', 'OPENING', ?, ?, ?, 'Opening Balance recorded')`,
          [
            'pl_' + Date.now(),
            id,
            openingBal > 0 ? openingBal : 0,
            openingBal < 0 ? Math.abs(openingBal) : 0,
            openingBal
          ]
        );
      }
    }

    return this.getPartyById(id)!;
  },

  deleteParty(id: string): void {
    dbService.run('DELETE FROM party_ledger WHERE party_id = ?', [id]);
    dbService.run('DELETE FROM parties WHERE id = ?', [id]);
  },

  getPartySnapshot(partyId: string) {
    const parties = dbService.query<any>('SELECT * FROM parties WHERE id = ?', [partyId]);
    if (parties.length === 0) return null;
    const ledger = dbService.query<any>('SELECT * FROM party_ledger WHERE party_id = ?', [partyId]);
    return { party: parties[0], ledger };
  },

  restoreParty(snapshot: any) {
    if (!snapshot || !snapshot.party) return;
    const p = snapshot.party;
    dbService.run(
      `INSERT OR REPLACE INTO parties (
        id, name, phone, email, address, gstin, party_type, opening_balance,
        current_balance, payment_reminder_days, reminder_due_date, scheduled_pay_amount, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        p.name,
        p.phone,
        p.email,
        p.address,
        p.gstin,
        p.party_type,
        p.opening_balance,
        p.current_balance,
        p.payment_reminder_days,
        p.reminder_due_date,
        p.scheduled_pay_amount,
        p.notes,
        p.created_at || new Date().toISOString(),
      ]
    );
    if (snapshot.ledger) {
      for (const l of snapshot.ledger) {
        dbService.run(
          `INSERT OR REPLACE INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [l.id, l.party_id, l.date, l.type, l.reference_no, l.debit, l.credit, l.balance, l.payment_mode, l.notes]
        );
      }
    }
  },

  getPartyLedger(partyId: string): PartyLedgerEntry[] {
    return dbService.query<PartyLedgerEntry>(
      'SELECT * FROM party_ledger WHERE party_id = ? ORDER BY date ASC, id ASC',
      [partyId]
    );
  },

  recordPartyPayment(data: {
    party_id: string;
    amount: number;
    type: 'PAYMENT_RECEIVED' | 'PAYMENT_GIVEN';
    payment_mode: string;
    notes?: string;
    reference_no?: string;
    payment_date?: string;
    payments?: Array<{ amount: number; payment_mode: string; notes?: string }>;
  }): void {
    const party = this.getPartyById(data.party_id);
    if (!party) throw new Error('Party not found');

    const paymentDate = data.payment_date || new Date().toISOString().slice(0, 10);
    const splitPayments = data.payments && data.payments.length > 0 ? data.payments : null;
    const totalAmount = splitPayments
      ? splitPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0)
      : (Number(data.amount) || 0);

    if (totalAmount <= 0) return;

    const debit = data.type === 'PAYMENT_GIVEN' ? totalAmount : 0;
    const credit = data.type === 'PAYMENT_RECEIVED' ? totalAmount : 0;
    let runningBalance = party.current_balance + (debit - credit);

    // 1. Record in party_ledger
    if (splitPayments && splitPayments.length > 1) {
      let tempBal = party.current_balance;
      for (const sp of splitPayments) {
        const spAmt = Number(sp.amount) || 0;
        if (spAmt <= 0) continue;
        const spDebit = data.type === 'PAYMENT_GIVEN' ? spAmt : 0;
        const spCredit = data.type === 'PAYMENT_RECEIVED' ? spAmt : 0;
        tempBal = tempBal + (spDebit - spCredit);

        dbService.run(
          `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            'pl_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
            data.party_id,
            paymentDate,
            data.type,
            data.reference_no || `PAY-${Date.now().toString().slice(-4)}`,
            spDebit,
            spCredit,
            tempBal,
            sp.payment_mode || 'Cash',
            sp.notes || data.notes || ''
          ]
        );
      }
    } else {
      const pMode = splitPayments?.[0]?.payment_mode || data.payment_mode || 'Cash';
      const pNotes = splitPayments?.[0]?.notes || data.notes || '';
      dbService.run(
        `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'pl_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
          data.party_id,
          paymentDate,
          data.type,
          data.reference_no || `PAY-${Date.now().toString().slice(-4)}`,
          debit,
          credit,
          runningBalance,
          pMode,
          pNotes
        ]
      );
    }

    // 2. If this payment came from Digital Khata (not already handled by salesService.recordPayment)
    // and is a PAYMENT_RECEIVED, sync with invoice_payments & settle unpaid invoices via FIFO
    // CRITICAL: Suppliers are ACCOUNTS PAYABLE and MUST NEVER create entries in customer invoice_payments / Sales Report!
    if (party.party_type === 'Supplier') {
      return;
    }

    const isFromSalesInvoicePayment = data.reference_no && data.reference_no.startsWith('DUE-');
    if (data.type === 'PAYMENT_RECEIVED' && !isFromSalesInvoicePayment) {
      const allModes = splitPayments
        ? Array.from(new Set(splitPayments.map((p) => p.payment_mode || 'Cash'))).join(', ')
        : (data.payment_mode || 'Cash');

      let remainingToSettle = totalAmount;

      // Find unpaid invoices for this party (FIFO order: oldest first)
      const unpaidInvoices = dbService.query<any>(
        `SELECT * FROM invoices 
         WHERE party_id = ? AND invoice_type != 'ESTIMATE' AND is_draft = 0 AND balance_due > 0.01 
         ORDER BY date ASC, created_at ASC`,
        [data.party_id]
      );

      for (const inv of unpaidInvoices) {
        if (remainingToSettle <= 0.005) break;

        const invBalanceDue = Number(inv.balance_due) || 0;
        const settleAmt = Math.min(remainingToSettle, invBalanceDue);

        const invGrandTotal = Number(inv.grand_total) > 0 ? Number(inv.grand_total) : 1;
        const potentialProfit = Number(inv.potential_profit) || 0;
        const currentUnrealized = inv.unrealized_profit !== undefined && inv.unrealized_profit !== null
          ? Number(inv.unrealized_profit)
          : Math.max(0, potentialProfit - (inv.realized_profit || 0));

        const propProfit = Math.min(
          currentUnrealized,
          Number(((settleAmt * potentialProfit) / invGrandTotal).toFixed(2))
        );

        const newRealized = Number(((inv.realized_profit || 0) + propProfit).toFixed(2));
        const newUnrealized = Math.max(0, Number((potentialProfit - newRealized).toFixed(2)));
        const newPaid = Number(((inv.amount_paid || 0) + settleAmt).toFixed(2));
        const newDue = Math.max(0, Number((inv.grand_total - newPaid).toFixed(2)));
        const newStatus = newDue <= 0.01 ? 'PAID' : 'PARTIAL';

        // Log into invoice_payments
        dbService.run(
          `INSERT INTO invoice_payments (
            id, invoice_id, invoice_number, party_id, party_name, payment_date, amount,
            realized_profit, is_previous_due_recovery, payment_mode, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, datetime('now'))`,
          [
            'pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
            inv.id,
            inv.invoice_number,
            party.id,
            party.name,
            paymentDate,
            settleAmt,
            propProfit,
            allModes,
            data.notes || `Digital Khata payment for Bill #${inv.invoice_number}`
          ]
        );

        // Update invoice
        dbService.run(
          `UPDATE invoices SET amount_paid = ?, balance_due = ?, payment_status = ?, realized_profit = ?, unrealized_profit = ? WHERE id = ?`,
          [newPaid, newDue, newStatus, newRealized, newUnrealized, inv.id]
        );

        remainingToSettle = Number((remainingToSettle - settleAmt).toFixed(2));
      }

      // If there is still remaining payment (e.g., party has negative opening balance / ledger opening due, or payment exceeds bills)
      if (remainingToSettle > 0.005) {
        dbService.run(
          `INSERT INTO invoice_payments (
            id, invoice_id, invoice_number, party_id, party_name, payment_date, amount,
            realized_profit, is_previous_due_recovery, payment_mode, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, datetime('now'))`,
          [
            'pay_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
            'OPENING_BAL_' + party.id,
            'OPENING-DUE',
            party.id,
            party.name,
            paymentDate,
            remainingToSettle,
            allModes,
            data.notes || 'Digital Khata Opening / Due Balance Collection'
          ]
        );
      }
    }

    // 3. Update party balance in parties table
    dbService.run(
      'UPDATE parties SET current_balance = ? WHERE id = ?',
      [runningBalance, data.party_id]
    );

    // 4. Dispatch system-wide broadcast events for instant UI synchronization without restart
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sales-data-changed'));
      window.dispatchEvent(new CustomEvent('parties-data-changed'));
    }
  },

  setPaymentReminder(partyId: string, days: number): void {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const reminderDate = d.toISOString().slice(0, 10);

    dbService.run(
      'UPDATE parties SET payment_reminder_days = ?, reminder_due_date = ? WHERE id = ?',
      [days, reminderDate, partyId]
    );
  },

  getDuePaymentReminders(): Party[] {
    const today = new Date().toISOString().slice(0, 10);
    return dbService.query<Party>(`
      SELECT p.*,
        (
          p.opening_balance + 
          COALESCE((SELECT SUM(debit - credit) FROM party_ledger WHERE party_id = p.id), 0)
        ) as current_balance
      FROM parties p
      WHERE reminder_due_date IS NOT NULL 
        AND reminder_due_date <= ?
        AND current_balance > 0
      ORDER BY reminder_due_date ASC
    `, [today]);
  },

  // Record payment given to a Supplier on a specific date
  recordSupplierPayment(data: {
    supplier_id: string;
    amount: number;
    payment_mode: string;
    payment_date?: string;
    notes?: string;
    purchase_id?: string;
  }): void {
    const supplier = this.getPartyById(data.supplier_id);
    if (!supplier) throw new Error('Supplier not found');

    const paymentDate = data.payment_date || new Date().toISOString().slice(0, 10);
    const debit = data.amount; // Money paid to supplier reduces our liability
    const newBalance = supplier.current_balance + debit;

    // 1. Insert into party_ledger
    dbService.run(
      `INSERT INTO party_ledger (id, party_id, date, type, reference_no, debit, credit, balance, payment_mode, notes)
       VALUES (?, ?, ?, 'PAYMENT_GIVEN', ?, ?, 0, ?, ?, ?)`,
      [
        'pl_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
        data.supplier_id,
        paymentDate,
        `SUP-PAY-${Date.now().toString().slice(-4)}`,
        debit,
        newBalance,
        data.payment_mode || 'Bank Transfer',
        data.notes || `Payment made to supplier ${supplier.name}`
      ]
    );

    // 2. Insert into supplier_payments table
    dbService.run(
      `INSERT INTO supplier_payments (id, supplier_id, supplier_name, purchase_id, bill_no, payment_date, amount, payment_mode, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        'sp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
        supplier.id,
        supplier.name,
        data.purchase_id || null,
        data.notes || '',
        paymentDate,
        data.amount,
        data.payment_mode || 'Bank Transfer',
        data.notes || ''
      ]
    );

    // 3. Update supplier's current balance in parties table
    dbService.run(
      'UPDATE parties SET current_balance = ? WHERE id = ?',
      [newBalance, supplier.id]
    );

    // 4. Update associated purchase bill balance if purchase_id provided
    if (data.purchase_id) {
      const purRows = dbService.query<any>('SELECT * FROM purchases WHERE id = ?', [data.purchase_id]);
      if (purRows.length > 0) {
        const pur = purRows[0];
        const newPaid = (pur.amount_paid || 0) + data.amount;
        const newDue = Math.max(0, pur.grand_total - newPaid);
        const status = newDue <= 0.01 ? 'PAID' : 'PARTIAL';
        dbService.run(
          'UPDATE purchases SET amount_paid = ?, balance_due = ?, payment_status = ? WHERE id = ?',
          [newPaid, newDue, status, data.purchase_id]
        );
      }
    }
  },

  // Set target payment due date & scheduled payment amount for a Supplier
  setSupplierSchedule(supplierId: string, dueDate: string, scheduledAmount: number): void {
    dbService.run(
      'UPDATE parties SET reminder_due_date = ?, scheduled_pay_amount = ? WHERE id = ?',
      [dueDate, scheduledAmount, supplierId]
    );
  },

  // Set target payment due date & scheduled due amount for any Party (Customer, Supplier, Painter, etc.)
  updatePartyDueSchedule(partyId: string, dueDate: string, scheduledAmount: number): void {
    dbService.run(
      'UPDATE parties SET reminder_due_date = ?, scheduled_pay_amount = ? WHERE id = ?',
      [dueDate, scheduledAmount, partyId]
    );
  }
};
