import { dbService } from '../database/db';
import { Payable, PayablePayment, PayableEntityType, PayableStatus } from '../types';

export type PayableTimeframe =
  | 'ALL'
  | 'ALL_PENDING'
  | 'OVERDUE_TODAY'
  | 'NEXT_1_DAY'
  | 'NEXT_3_DAYS'
  | 'NEXT_7_DAYS'
  | 'NEXT_14_DAYS'
  | 'LAST_7_DAYS'
  | 'PAID_HISTORY'
  | 'CUSTOM';

export const payablesService = {
  getPayables(): Payable[] {
    this.ensureSyncPurchases();
    return dbService.query<Payable>(`
      SELECT * FROM payables
      ORDER BY due_date ASC, created_at DESC
    `);
  },

  getPayableById(id: string): Payable | null {
    const list = dbService.query<Payable>('SELECT * FROM payables WHERE id = ?', [id]);
    return list[0] || null;
  },

  addPayable(data: {
    entity_name: string;
    entity_type: PayableEntityType;
    amount_to_pay: number;
    due_date?: string;
    due_days?: number;
    bill_reference?: string;
    notes?: string;
  }): Payable {
    const id = 'payb_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const amount = Number(data.amount_to_pay) || 0;
    
    let dueDate = data.due_date;
    let dueDays = Number(data.due_days) || 0;
    const now = new Date();

    if (!dueDate) {
      const d = new Date(now);
      d.setDate(d.getDate() + dueDays);
      dueDate = d.toISOString().slice(0, 10);
    } else {
      const targetTime = new Date(dueDate).getTime();
      const nowTime = new Date(now.toISOString().slice(0, 10)).getTime();
      dueDays = Math.round((targetTime - nowTime) / (1000 * 3600 * 24));
    }

    const nowIso = new Date().toISOString();
    dbService.run(
      `INSERT INTO payables (
        id, entity_name, entity_type, amount_to_pay, amount_paid, balance_due,
        due_date, due_days, bill_reference, notes, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 0.0, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
      [
        id,
        data.entity_name.trim(),
        data.entity_type,
        amount,
        amount,
        dueDate,
        dueDays,
        data.bill_reference?.trim() || '',
        data.notes?.trim() || '',
        nowIso,
        nowIso,
      ]
    );

    return this.getPayableById(id)!;
  },

  updatePayable(
    id: string,
    data: {
      entity_name: string;
      entity_type: PayableEntityType;
      amount_to_pay: number;
      due_date: string;
      bill_reference?: string;
      notes?: string;
    }
  ): Payable {
    const existing = this.getPayableById(id);
    if (!existing) throw new Error('Payable schedule not found');

    const totalToPay = Number(data.amount_to_pay) || 0;
    const newBal = Math.max(0, totalToPay - (existing.amount_paid || 0));
    const status: PayableStatus = newBal <= 0.01 ? 'PAID' : (existing.amount_paid > 0 ? 'PARTIAL' : 'PENDING');

    const now = new Date();
    const targetTime = new Date(data.due_date).getTime();
    const nowTime = new Date(now.toISOString().slice(0, 10)).getTime();
    const dueDays = Math.round((targetTime - nowTime) / (1000 * 3600 * 24));

    dbService.run(
      `UPDATE payables SET
        entity_name = ?, entity_type = ?, amount_to_pay = ?, balance_due = ?,
        due_date = ?, due_days = ?, bill_reference = ?, notes = ?, status = ?, updated_at = ?
      WHERE id = ?`,
      [
        data.entity_name.trim(),
        data.entity_type,
        totalToPay,
        newBal,
        data.due_date,
        dueDays,
        data.bill_reference?.trim() || '',
        data.notes?.trim() || '',
        status,
        new Date().toISOString(),
        id,
      ]
    );

    return this.getPayableById(id)!;
  },

  deletePayable(id: string): void {
    dbService.run('DELETE FROM payable_payments WHERE payable_id = ?', [id]);
    dbService.run('DELETE FROM payables WHERE id = ?', [id]);
  },

  recordPayment(data: {
    payable_id: string;
    amount: number;
    payment_date: string;
    payment_mode: string;
    notes?: string;
  }): Payable {
    const payable = this.getPayableById(data.payable_id);
    if (!payable) throw new Error('Payable schedule not found');

    const paidAmt = Number(data.amount) || 0;
    if (paidAmt <= 0) throw new Error('Please enter a valid payment amount');

    const paymentId = 'payp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const nowIso = new Date().toISOString();

    // 1. Insert payment history record
    dbService.run(
      `INSERT INTO payable_payments (
        id, payable_id, entity_name, payment_date, amount, payment_mode, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId,
        payable.id,
        payable.entity_name,
        data.payment_date,
        paidAmt,
        data.payment_mode || 'Bank Transfer',
        data.notes?.trim() || '',
        nowIso,
      ]
    );

    // 2. Update payable balance & status
    const newAmountPaid = (payable.amount_paid || 0) + paidAmt;
    const newBalance = Math.max(0, payable.amount_to_pay - newAmountPaid);
    const status: PayableStatus = newBalance <= 0.01 ? 'PAID' : 'PARTIAL';

    dbService.run(
      `UPDATE payables SET amount_paid = ?, balance_due = ?, status = ?, updated_at = ? WHERE id = ?`,
      [newAmountPaid, newBalance, status, nowIso, payable.id]
    );

    return this.getPayableById(payable.id)!;
  },

  getPayablePayments(payableId?: string): PayablePayment[] {
    if (payableId) {
      return dbService.query<PayablePayment>(
        'SELECT * FROM payable_payments WHERE payable_id = ? ORDER BY payment_date DESC, created_at DESC',
        [payableId]
      );
    }
    return dbService.query<PayablePayment>(
      'SELECT * FROM payable_payments ORDER BY payment_date DESC, created_at DESC'
    );
  },

  // Automatically import any purchases that have an unpaid balance
  ensureSyncPurchases(): void {
    try {
      const unpaidPurchases = dbService.query<any>(
        "SELECT * FROM purchases WHERE balance_due > 0.01"
      );
      for (const p of unpaidPurchases) {
        const ref = `PUR-${p.bill_no}`;
        const existing = dbService.query<any>(
          "SELECT id FROM payables WHERE bill_reference = ?",
          [ref]
        );
        if (existing.length === 0) {
          const dueDate = p.due_date || p.date;
          const targetTime = new Date(dueDate).getTime();
          const nowTime = new Date(new Date().toISOString().slice(0, 10)).getTime();
          const dueDays = Math.round((targetTime - nowTime) / (1000 * 3600 * 24));
          const nowIso = new Date().toISOString();

          dbService.run(
            `INSERT INTO payables (
              id, entity_name, entity_type, amount_to_pay, amount_paid, balance_due,
              due_date, due_days, bill_reference, notes, status, created_at, updated_at
            ) VALUES (?, ?, 'Supplier', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              'payb_pur_' + p.id,
              p.supplier_name,
              p.grand_total,
              p.amount_paid || 0,
              p.balance_due,
              dueDate,
              dueDays,
              ref,
              `Inward Purchase Bill #${p.bill_no}`,
              p.balance_due <= 0.01 ? 'PAID' : (p.amount_paid > 0 ? 'PARTIAL' : 'PENDING'),
              nowIso,
              nowIso,
            ]
          );
        }
      }
    } catch (e) {
      // ignore sync errors
    }
  },
};
