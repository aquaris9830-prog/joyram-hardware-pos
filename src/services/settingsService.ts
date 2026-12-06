import { dbService } from '../database/db';
import { AppSettings, BillingMode } from '../types';

export const settingsService = {
  getSettings(): AppSettings {
    const rows = dbService.query<any>('SELECT * FROM settings WHERE id = 1');
    if (rows.length === 0) {
      throw new Error('Settings not initialized');
    }
    const r = rows[0];
    return {
      ...r,
      round_off_default: Boolean(r.round_off_default),
    };
  },

  updateSettings(data: Partial<AppSettings>): void {
    const current = this.getSettings();
    const updated = { ...current, ...data };
    
    dbService.run(
      `UPDATE settings SET
        shop_name = ?,
        address = ?,
        phone1 = ?,
        phone2 = ?,
        email = ?,
        gstin = ?,
        terms = ?,
        upi_id = ?,
        theme = ?,
        prefix_sales_invoice = ?,
        prefix_tax_invoice = ?,
        prefix_order = ?,
        prefix_estimate = ?,
        round_off_default = ?,
        bank_name = ?,
        bank_account_no = ?,
        bank_ifsc = ?,
        bank_branch = ?,
        state_name = ?,
        state_code = ?,
        gstin_api_key = ?,
        updated_at = datetime('now')
      WHERE id = 1`,
      [
        updated.shop_name,
        updated.address,
        updated.phone1,
        updated.phone2 || '',
        updated.email || '',
        updated.gstin || '',
        updated.terms || '',
        updated.upi_id || '',
        updated.theme || 'light',
        updated.prefix_sales_invoice || 'SI-',
        updated.prefix_tax_invoice || 'TI-',
        updated.prefix_order || 'ORD-',
        updated.prefix_estimate || 'EST-',
        updated.round_off_default ? 1 : 0,
        updated.bank_name || 'HDFC Bank',
        updated.bank_account_no || '50200012345678',
        updated.bank_ifsc || 'HDFC0001234',
        updated.bank_branch || 'Station Road Branch',
        updated.state_name || 'Delhi',
        updated.state_code || '07',
        updated.gstin_api_key || ''
      ]
    );
  },

  updateSecurity(password: string, question: string, answer: string): void {
    dbService.run(
      `UPDATE settings SET
        app_password_hash = ?,
        security_question = ?,
        security_answer = ?,
        updated_at = datetime('now')
      WHERE id = 1`,
      [password.trim(), question.trim(), answer.trim().toLowerCase()]
    );
  },

  verifyPassword(input: string): boolean {
    const settings = this.getSettings();
    return settings.app_password_hash === input.trim();
  },

  verifySecurityAnswer(input: string): boolean {
    const settings = this.getSettings();
    return settings.security_answer.toLowerCase().trim() === input.toLowerCase().trim();
  },

  resetPassword(newPassword: string): void {
    dbService.run(
      `UPDATE settings SET
        app_password_hash = ?,
        updated_at = datetime('now')
      WHERE id = 1`,
      [newPassword.trim()]
    );
  },

  getNextInvoiceNumber(mode: BillingMode): string {
    const s = this.getSettings();
    let prefix = s.prefix_sales_invoice || 'SI-';
    
    // Resolve starting default sequence (starts from 009)
    const resolveSeq = (val?: number) => {
      if (!val || val === 101 || val === 1001) return 9;
      return val;
    };

    let defaultSeq = resolveSeq(s.next_si_seq);

    switch (mode) {
      case 'SALES_INVOICE':
        prefix = s.prefix_sales_invoice || 'SI-';
        defaultSeq = resolveSeq(s.next_si_seq);
        break;
      case 'TAX_INVOICE':
        prefix = s.prefix_tax_invoice || 'TI-';
        defaultSeq = resolveSeq(s.next_ti_seq);
        break;
      case 'ORDER':
        prefix = s.prefix_order || 'ORD-';
        defaultSeq = resolveSeq(s.next_ord_seq);
        break;
      case 'ESTIMATE':
        prefix = s.prefix_estimate || 'EST-';
        defaultSeq = resolveSeq(s.next_est_seq);
        break;
    }

    try {
      const rows = dbService.query<{ invoice_number: string }>(
        'SELECT invoice_number FROM invoices WHERE invoice_type = ? AND is_draft = 0',
        [mode]
      );
      let maxNum = 0;
      for (const r of rows) {
        if (r.invoice_number && r.invoice_number.startsWith(prefix)) {
          const numPart = parseInt(r.invoice_number.slice(prefix.length), 10);
          if (!isNaN(numPart) && numPart > maxNum) {
            maxNum = numPart;
          }
        }
      }
      const nextNum = Math.max(defaultSeq, maxNum > 0 ? maxNum + 1 : defaultSeq);
      const padded = String(nextNum).padStart(3, '0');
      return `${prefix}${padded}`;
    } catch (e) {
      return `${prefix}${String(defaultSeq).padStart(3, '0')}`;
    }
  },

  getAvailableInvoiceGaps(mode: BillingMode): string[] {
    const s = this.getSettings();
    let prefix = s.prefix_sales_invoice || 'SI-';
    if (mode === 'TAX_INVOICE') prefix = s.prefix_tax_invoice || 'TI-';
    else if (mode === 'ORDER') prefix = s.prefix_order || 'ORD-';
    else if (mode === 'ESTIMATE') prefix = s.prefix_estimate || 'EST-';

    try {
      const rows = dbService.query<{ invoice_number: string }>(
        'SELECT invoice_number FROM invoices WHERE invoice_type = ? AND is_draft = 0',
        [mode]
      );

      const existingNums = new Set<number>();
      let minNum = Infinity;
      let maxNum = -Infinity;

      for (const r of rows) {
        if (r.invoice_number && r.invoice_number.startsWith(prefix)) {
          const numPart = parseInt(r.invoice_number.slice(prefix.length), 10);
          if (!isNaN(numPart)) {
            existingNums.add(numPart);
            if (numPart < minNum) minNum = numPart;
            if (numPart > maxNum) maxNum = numPart;
          }
        }
      }

      const gaps: string[] = [];
      if (minNum !== Infinity && maxNum !== -Infinity) {
        for (let i = minNum; i < maxNum; i++) {
          if (!existingNums.has(i)) {
            const padded = String(i).padStart(3, '0');
            gaps.push(`${prefix}${padded}`);
          }
        }
      }
      return gaps;
    } catch (e) {
      return [];
    }
  },

  isInvoiceNumberTaken(invoiceNumber: string, excludeId?: string): boolean {
    if (!invoiceNumber || !invoiceNumber.trim()) return false;
    try {
      const sql = excludeId
        ? 'SELECT id FROM invoices WHERE invoice_number = ? AND id != ? AND is_draft = 0'
        : 'SELECT id FROM invoices WHERE invoice_number = ? AND is_draft = 0';
      const params = excludeId ? [invoiceNumber.trim(), excludeId] : [invoiceNumber.trim()];
      const rows = dbService.query(sql, params);
      return rows.length > 0;
    } catch (e) {
      return false;
    }
  },

  incrementSequence(mode: BillingMode): void {
    switch (mode) {
      case 'SALES_INVOICE':
        dbService.run(`UPDATE settings SET next_si_seq = next_si_seq + 1 WHERE id = 1`);
        break;
      case 'TAX_INVOICE':
        dbService.run(`UPDATE settings SET next_ti_seq = next_ti_seq + 1 WHERE id = 1`);
        break;
      case 'ORDER':
        dbService.run(`UPDATE settings SET next_ord_seq = next_ord_seq + 1 WHERE id = 1`);
        break;
      case 'ESTIMATE':
        dbService.run(`UPDATE settings SET next_est_seq = next_est_seq + 1 WHERE id = 1`);
        break;
    }
  },

  getPaymentMethods(): string[] {
    const defaults = ['Cash', 'UPI', 'Card', 'Cheque', 'Bank Transfer'];
    try {
      const rows = dbService.query<{ name: string }>('SELECT name FROM payment_methods ORDER BY is_default DESC, name ASC');
      if (rows && rows.length > 0) {
        const set = new Set([...defaults, ...rows.map((r) => r.name)]);
        return Array.from(set);
      }
    } catch (e) {
      // Table might not exist yet before migration
    }
    // Fallback to localStorage
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('colorcraft_custom_payment_methods');
      if (stored) {
        try {
          const list = JSON.parse(stored);
          const set = new Set([...defaults, ...list]);
          return Array.from(set);
        } catch (e) {}
      }
    }
    return defaults;
  },

  addPaymentMethod(name: string): string[] {
    const trimmed = name.trim();
    if (!trimmed) return this.getPaymentMethods();
    try {
      const id = 'pm_' + Date.now();
      dbService.run(
        "INSERT OR IGNORE INTO payment_methods (id, name, is_default, created_at) VALUES (?, ?, 0, datetime('now'))",
        [id, trimmed]
      );
    } catch (e) {
      console.warn('Could not insert into payment_methods table, using localStorage', e);
    }
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('colorcraft_custom_payment_methods');
      let list: string[] = [];
      if (stored) {
        try {
          list = JSON.parse(stored);
        } catch (e) {}
      }
      if (!list.includes(trimmed)) {
        list.push(trimmed);
        localStorage.setItem('colorcraft_custom_payment_methods', JSON.stringify(list));
      }
    }
    return this.getPaymentMethods();
  }
};
