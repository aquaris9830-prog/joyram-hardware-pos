import { dbService } from '../database/db';
import { Expense } from '../types';

export const expenseService = {
  getExpenses(startDate?: string, endDate?: string, category?: string): Expense[] {
    let sql = 'SELECT * FROM expenses WHERE 1=1';
    const params: any[] = [];

    if (startDate) {
      sql += ' AND date >= ?';
      params.push(startDate);
    }
    if (endDate) {
      sql += ' AND date <= ?';
      params.push(endDate);
    }
    if (category && category !== 'ALL') {
      sql += ' AND category = ?';
      params.push(category);
    }

    sql += ' ORDER BY date DESC, created_at DESC';
    return dbService.query<Expense>(sql, params);
  },

  getCategories(): string[] {
    const rows = dbService.query<{ name: string }>('SELECT name FROM expense_categories ORDER BY name ASC');
    return rows.map((r) => r.name);
  },

  addCategory(name: string): void {
    const id = 'exp_cat_' + Date.now();
    dbService.run('INSERT OR IGNORE INTO expense_categories (id, name) VALUES (?, ?)', [id, name.trim()]);
  },

  createExpense(data: Omit<Expense, 'id' | 'created_at'>): Expense {
    const id = 'exp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    dbService.run(
      `INSERT INTO expenses (id, date, category, paid_to, amount, payment_mode, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        id,
        data.date,
        data.category.trim(),
        data.paid_to.trim(),
        data.amount,
        data.payment_mode || 'Cash',
        data.notes || ''
      ]
    );

    // Also auto-add category if new
    this.addCategory(data.category);

    const rows = dbService.query<Expense>('SELECT * FROM expenses WHERE id = ?', [id]);
    return rows[0];
  },

  updateExpense(id: string, data: Partial<Expense>): void {
    dbService.run(
      `UPDATE expenses SET date = ?, category = ?, paid_to = ?, amount = ?, payment_mode = ?, notes = ? WHERE id = ?`,
      [
        data.date,
        data.category?.trim(),
        data.paid_to?.trim(),
        data.amount,
        data.payment_mode || 'Cash',
        data.notes || '',
        id
      ]
    );
  },

  deleteExpense(id: string): void {
    dbService.run('DELETE FROM expenses WHERE id = ?', [id]);
  },

  getExpenseSnapshot(id: string): Expense | null {
    const rows = dbService.query<Expense>('SELECT * FROM expenses WHERE id = ?', [id]);
    return rows.length > 0 ? rows[0] : null;
  },

  restoreExpense(exp: Expense): void {
    if (!exp) return;
    dbService.run(
      `INSERT OR REPLACE INTO expenses (id, date, category, paid_to, amount, payment_mode, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [exp.id, exp.date, exp.category, exp.paid_to, exp.amount, exp.payment_mode || 'Cash', exp.notes || '', exp.created_at || new Date().toISOString()]
    );
  }
};
