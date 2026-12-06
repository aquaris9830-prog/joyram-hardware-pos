import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import { CREATE_TABLES_SQL } from './schema';
import { SEED_DATA_SQL } from './seed';
import { ALL_SYNC_TABLES_IN_ORDER } from '../services/supabaseClient';
import { supabaseSync } from '../services/supabaseSync';

const LOCAL_STORAGE_DB_KEY = 'colorcraft_pos_web_cache_v1';

function countUnquotedPlaceholders(sqlFragment: string): number {
  let count = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < sqlFragment.length; i++) {
    const ch = sqlFragment[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (ch === '?' && !inSingle && !inDouble) {
      count++;
    }
  }
  return count;
}

function sanitizeTableName(name: string): string {
  return name.replace(/["`\[\]]/g, '').trim();
}

class DatabaseService {
  private db: Database | null = null;
  private SQL: SqlJsStatic | null = null;
  private isInitializing = false;
  private initPromise: Promise<Database> | null = null;
  private saveTimeout: any = null;
  private isBulkSyncing = false;

  public async getDb(): Promise<Database> {
    if (this.db) return this.db;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.initialize();
    return this.initPromise;
  }

  private async initialize(): Promise<Database> {
    if (this.isInitializing) {
      while (this.isInitializing) {
        await new Promise((r) => setTimeout(r, 50));
      }
      if (this.db) return this.db;
    }
    this.isInitializing = true;

    try {
      this.SQL = await initSqlJs({
        locateFile: (file: string) => `/${file}`,
      });

      let loadedBuffer: Uint8Array | null = null;
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem(LOCAL_STORAGE_DB_KEY);
        if (stored) {
          try {
            const binary = atob(stored);
            const len = binary.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            loadedBuffer = bytes;
          } catch (e) {
            console.warn('Could not parse local cache:', e);
          }
        }
      }

      this.isBulkSyncing = true;
      try {
        if (loadedBuffer && loadedBuffer.length > 0) {
          try {
            this.db = new this.SQL.Database(loadedBuffer);
            this.runMigrations(this.db);
          } catch (e) {
            this.db = new this.SQL.Database();
            this.createSchemaAndSeed(this.db);
          }
        } else {
          this.db = new this.SQL.Database();
          this.createSchemaAndSeed(this.db);
        }
      } finally {
        this.isBulkSyncing = false;
      }

      // Sync with Supabase Postgres on startup
      await this.syncFromCloudInitial();

      // Start Supabase Realtime listener across all tables
      supabaseSync.startRealtime((localTable, eventType, newRow, oldRow) => {
        this.handleRealtimePayload(localTable, eventType, newRow, oldRow);
      });

      this.isInitializing = false;
      this.persist();
      return this.db;
    } catch (err) {
      this.isInitializing = false;
      console.error('Failed to initialize Web Database:', err);
      throw err;
    }
  }

  private async syncFromCloudInitial() {
    if (!this.db) return;
    const cloud = await supabaseSync.pullAllFromCloud();
    if (!cloud.schemaReady) {
      return;
    }

    if (cloud.hasData) {
      this.hydrateDbFromTableMap(this.db, cloud.tables);
      this.persist();
    } else {
      // Cloud database is empty -> bootstrap Supabase with initial seed data
      const initialData = this.extractAllTablesFromDb(this.db);
      await supabaseSync.pushTablesToCloud(initialData);
    }
  }

  public async forceCloudPull(): Promise<{ success: boolean; message: string }> {
    if (!this.db) return { success: false, message: 'Database not initialized' };
    const cloud = await supabaseSync.pullAllFromCloud();
    if (!cloud.schemaReady) {
      return { success: false, message: cloud.error || 'Run supabase_schema.sql in Supabase SQL Editor first.' };
    }
    if (cloud.hasData) {
      this.hydrateDbFromTableMap(this.db, cloud.tables);
      this.persist();
      this.emitSyncEvent();
      return { success: true, message: 'Latest cloud data pulled from Supabase!' };
    }
    return { success: true, message: 'Connected to Supabase (cloud database is empty).' };
  }

  private emitSyncEvent() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colorcraft-cloud-sync'));
    }
  }

  private handleRealtimePayload(
    localTable: string,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    newRow: any,
    oldRow: any
  ) {
    if (!this.db) return;
    supabaseSync.setApplyingRemote(true);
    try {
      if (eventType === 'DELETE') {
        const delId = oldRow?.id;
        if (delId !== undefined && delId !== null) {
          this.db.run(`DELETE FROM ${localTable} WHERE id = ?`, [delId]);
          this.schedulePersist();
          this.emitSyncEvent();
        }
      } else if (newRow && typeof newRow === 'object') {
        this.upsertSingleRowLocal(this.db, localTable, newRow);
        this.schedulePersist();
        this.emitSyncEvent();
      }
    } catch (err) {
      console.warn(`Realtime apply warning (${localTable}):`, err);
    } finally {
      supabaseSync.setApplyingRemote(false);
    }
  }

  private upsertSingleRowLocal(targetDb: Database, localTable: string, row: Record<string, any>) {
    const colInfo = targetDb.exec(`PRAGMA table_info(${localTable})`);
    if (!colInfo.length || !colInfo[0].values.length) return;
    const validCols = new Set(colInfo[0].values.map((v) => String(v[1])));
    const entries = Object.entries(row).filter(([k]) => validCols.has(k));
    if (entries.length === 0) return;

    const colsSql = entries.map(([k]) => k).join(', ');
    const placeholders = entries.map(() => '?').join(', ');
    const vals = entries.map(([, v]) => {
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (v === undefined) return null;
      return v;
    });
    targetDb.run(
      `INSERT OR REPLACE INTO ${localTable} (${colsSql}) VALUES (${placeholders})`,
      vals
    );
  }

  private hydrateDbFromTableMap(targetDb: Database, tables: Record<string, Record<string, any>[]>) {
    this.isBulkSyncing = true;
    supabaseSync.setApplyingRemote(true);
    try {
      targetDb.exec('BEGIN TRANSACTION;');
      // Reverse clear so child rows clear first
      for (const tbl of [...ALL_SYNC_TABLES_IN_ORDER].reverse()) {
        if (tables[tbl]) {
          targetDb.run(`DELETE FROM ${tbl}`);
        }
      }
      // Insert in parent-first order
      for (const tbl of ALL_SYNC_TABLES_IN_ORDER) {
        const rows = tables[tbl] || [];
        for (const r of rows) {
          this.upsertSingleRowLocal(targetDb, tbl, r);
        }
      }
      targetDb.exec('COMMIT;');
      this.runMigrations(targetDb);
    } catch (err) {
      try {
        targetDb.exec('ROLLBACK;');
      } catch {}
      console.error('Hydration failed:', err);
    } finally {
      supabaseSync.setApplyingRemote(false);
      this.isBulkSyncing = false;
    }
  }

  private extractAllTablesFromDb(sourceDb: Database): Record<string, Record<string, any>[]> {
    const result: Record<string, Record<string, any>[]> = {};
    for (const tbl of ALL_SYNC_TABLES_IN_ORDER) {
      try {
        const stmt = sourceDb.prepare(`SELECT * FROM ${tbl}`);
        const rows: Record<string, any>[] = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        stmt.free();
        result[tbl] = rows;
      } catch {
        result[tbl] = [];
      }
    }
    return result;
  }

  private runMigrations(targetDb: Database) {
    try {
      targetDb.run(CREATE_TABLES_SQL);
      const newCols = [
        "ALTER TABLE settings ADD COLUMN bank_name TEXT DEFAULT 'HDFC Bank'",
        "ALTER TABLE settings ADD COLUMN bank_account_no TEXT DEFAULT '50200012345678'",
        "ALTER TABLE settings ADD COLUMN bank_ifsc TEXT DEFAULT 'HDFC0001234'",
        "ALTER TABLE settings ADD COLUMN bank_branch TEXT DEFAULT 'Station Road Branch'",
        "ALTER TABLE settings ADD COLUMN state_name TEXT DEFAULT 'Delhi'",
        "ALTER TABLE settings ADD COLUMN state_code TEXT DEFAULT '07'",
        "ALTER TABLE settings ADD COLUMN gstin_api_key TEXT",
        "ALTER TABLE parties ADD COLUMN scheduled_pay_amount REAL DEFAULT 0.0",
        "ALTER TABLE parties ADD COLUMN description TEXT",
        "ALTER TABLE purchases ADD COLUMN amount_paid REAL DEFAULT 0.0",
        "ALTER TABLE purchases ADD COLUMN balance_due REAL DEFAULT 0.0",
        "ALTER TABLE purchases ADD COLUMN payment_status TEXT DEFAULT 'PAID'",
        "ALTER TABLE purchases ADD COLUMN due_date TEXT",
        "ALTER TABLE purchases ADD COLUMN scheduled_pay_amount REAL DEFAULT 0.0",
        "ALTER TABLE purchases ADD COLUMN discount REAL DEFAULT 0.0",
        "ALTER TABLE purchases ADD COLUMN extra_charges REAL DEFAULT 0.0",
        "ALTER TABLE purchases ADD COLUMN purchase_mode TEXT DEFAULT 'GST'",
        "ALTER TABLE purchase_items ADD COLUMN category_name TEXT",
        "ALTER TABLE purchase_items ADD COLUMN hsn_code TEXT",
        "ALTER TABLE purchase_items ADD COLUMN selling_rate REAL DEFAULT 0.0",
        "ALTER TABLE invoices ADD COLUMN due_date TEXT",
        "ALTER TABLE invoices ADD COLUMN due_amount REAL DEFAULT 0.0",
        "ALTER TABLE invoices ADD COLUMN is_draft INTEGER DEFAULT 0",
        "ALTER TABLE invoices ADD COLUMN previous_due_added REAL DEFAULT 0.0",
        "ALTER TABLE invoices ADD COLUMN shipping_name TEXT",
        "ALTER TABLE invoices ADD COLUMN shipping_phone TEXT",
        "ALTER TABLE invoices ADD COLUMN shipping_address TEXT",
        "ALTER TABLE invoices ADD COLUMN place_of_supply TEXT",
        "ALTER TABLE invoices ADD COLUMN follow_up_date TEXT",
        "ALTER TABLE invoices ADD COLUMN follow_up_note TEXT",
        "ALTER TABLE invoices ADD COLUMN follow_up_dismissed INTEGER DEFAULT 0",
        "ALTER TABLE invoices ADD COLUMN potential_profit REAL DEFAULT 0.0",
        "ALTER TABLE invoices ADD COLUMN realized_profit REAL DEFAULT 0.0",
        "ALTER TABLE invoices ADD COLUMN unrealized_profit REAL DEFAULT 0.0",
        "ALTER TABLE invoices ADD COLUMN return_amount REAL DEFAULT 0.0",
        "ALTER TABLE invoices ADD COLUMN return_items_json TEXT",
        "ALTER TABLE invoices ADD COLUMN return_notes TEXT",
        "ALTER TABLE invoice_items ADD COLUMN tax_inclusive INTEGER DEFAULT 1",
        "ALTER TABLE invoice_payments ADD COLUMN realized_profit REAL DEFAULT 0.0",
        "ALTER TABLE invoice_payments ADD COLUMN is_previous_due_recovery INTEGER DEFAULT 0",
        "ALTER TABLE products ADD COLUMN tax_inclusive INTEGER DEFAULT 1",
        "ALTER TABLE products ADD COLUMN low_stock_alert_enabled INTEGER DEFAULT 1",
        "ALTER TABLE product_variants ADD COLUMN tax_inclusive INTEGER DEFAULT 1",
        "ALTER TABLE product_variants ADD COLUMN has_secondary_unit INTEGER DEFAULT 1",
        "ALTER TABLE product_variants ADD COLUMN low_stock_alert_enabled INTEGER DEFAULT 1",
        "ALTER TABLE categories ADD COLUMN hsn_code TEXT",
      ];
      for (const sql of newCols) {
        try {
          targetDb.run(sql);
        } catch {
          // column already exists
        }
      }

      try {
        targetDb.run(
          "DELETE FROM invoice_payments WHERE notes LIKE '%Purchase Bill%' OR invoice_number LIKE 'PUR-%' OR party_id IN (SELECT id FROM parties WHERE party_type = 'Supplier')"
        );
      } catch {}

      try {
        targetDb.run("INSERT OR IGNORE INTO units (id, name, abbreviation) VALUES ('unit_bag', 'Bag', 'bag')");
      } catch {}
    } catch (e) {
      console.warn('Migration warning:', e);
    }
  }

  private createSchemaAndSeed(targetDb: Database) {
    try {
      targetDb.run(CREATE_TABLES_SQL);
      targetDb.run(SEED_DATA_SQL);
      this.runMigrations(targetDb);
    } catch (err) {
      console.error('Error creating schema or seeds:', err);
    }
  }

  public query<T = any>(sql: string, params: any[] = []): T[] {
    if (!this.db) return [];
    try {
      const stmt = this.db.prepare(sql);
      stmt.bind(params);
      const results: T[] = [];
      while (stmt.step()) {
        results.push(stmt.getAsObject() as unknown as T);
      }
      stmt.free();
      return results;
    } catch (err) {
      console.error('SQL Query Error:', sql, params, err);
      return [];
    }
  }

  public run(sql: string, params: any[] = []): void {
    if (!this.db) return;

    const shouldSync = !this.isBulkSyncing && !supabaseSync.getIsApplyingRemote();
    if (!shouldSync) {
      try {
        this.db.run(sql, params);
        this.schedulePersist();
      } catch (err) {
        console.error('SQL Run Error:', sql, params, err);
      }
      return;
    }

    try {
      const trimmed = sql.trim();

      // Case 1: INSERT / INSERT OR REPLACE / INSERT OR IGNORE
      const insertMatch = trimmed.match(/^INSERT\s+(?:OR\s+(?:IGNORE|REPLACE)\s+)?INTO\s+([^\s(]+)/i);
      if (insertMatch) {
        const table = sanitizeTableName(insertMatch[1]);
        this.db.run(sql, params);
        const changed = this.query<{ c: number }>('SELECT changes() as c')[0]?.c || 0;
        if (changed > 0) {
          const rows = this.query<Record<string, any>>(
            `SELECT * FROM ${table} WHERE rowid = last_insert_rowid()`
          );
          if (rows.length > 0) {
            supabaseSync.enqueueMutation({ type: 'upsert', localTable: table, rows });
          }
        }
        this.schedulePersist();
        return;
      }

      // Case 2: UPDATE <table> SET ... WHERE ...
      const updateMatch = trimmed.match(/^UPDATE\s+([^\s]+)\s+SET\s+([\s\S]+?)\s+WHERE\s+([\s\S]+)$/i);
      if (updateMatch) {
        const table = sanitizeTableName(updateMatch[1]);
        const setBody = updateMatch[2];
        const whereClause = updateMatch[3];
        const setParamCount = countUnquotedPlaceholders(setBody);
        const whereParams = params.slice(setParamCount);

        const targetIds = this.query<{ id: any }>(
          `SELECT id FROM ${table} WHERE ${whereClause}`,
          whereParams
        ).map((r) => r.id);

        this.db.run(sql, params);

        if (targetIds.length > 0) {
          const idListPlaceholders = targetIds.map(() => '?').join(', ');
          const updatedRows = this.query<Record<string, any>>(
            `SELECT * FROM ${table} WHERE id IN (${idListPlaceholders})`,
            targetIds
          );
          if (updatedRows.length > 0) {
            supabaseSync.enqueueMutation({ type: 'upsert', localTable: table, rows: updatedRows });
          }
        }
        this.schedulePersist();
        return;
      }

      // Case 3: DELETE FROM <table> [WHERE ...]
      const deleteMatch = trimmed.match(/^DELETE\s+FROM\s+([^\s;]+)(?:\s+WHERE\s+([\s\S]+))?/i);
      if (deleteMatch) {
        const table = sanitizeTableName(deleteMatch[1]);
        const whereClause = deleteMatch[2];
        const deleteIds = this.query<{ id: any }>(
          `SELECT id FROM ${table}${whereClause ? ' WHERE ' + whereClause : ''}`,
          whereClause ? params : []
        ).map((r) => r.id);

        this.db.run(sql, params);

        if (deleteIds.length > 0) {
          supabaseSync.enqueueMutation({ type: 'delete', localTable: table, ids: deleteIds });
        }
        this.schedulePersist();
        return;
      }

      // Fallback
      this.db.run(sql, params);
      this.schedulePersist();
    } catch (err) {
      console.error('SQL Run Error:', sql, params, err);
    }
  }

  public exec(sql: string): void {
    if (!this.db) return;
    try {
      this.db.exec(sql);
      this.schedulePersist();
    } catch (err) {
      console.error('SQL Exec Error:', sql, err);
    }
  }

  private schedulePersist() {
    if (this.saveTimeout) clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => {
      this.persist();
    }, 350);
  }

  public async persist(): Promise<void> {
    if (!this.db) return;
    try {
      const data = this.db.export();
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          let binary = '';
          const len = data.byteLength;
          for (let i = 0; i < len; i++) {
            binary += String.fromCharCode(data[i]);
          }
          localStorage.setItem(LOCAL_STORAGE_DB_KEY, btoa(binary));
        } catch (e) {
          console.warn('localStorage cache limit reached:', e);
        }
      }
    } catch (err) {
      console.error('Persist error:', err);
    }
  }

  public exportBinary(): Uint8Array {
    if (!this.db) throw new Error('Database not initialized');
    return this.db.export();
  }

  public exportJsonSnapshot(): Record<string, any[]> {
    if (!this.db) throw new Error('Database not initialized');
    return this.extractAllTablesFromDb(this.db);
  }

  /**
   * Read-only import from an uploaded .sqlite / .db binary copy (e.g. desktop release/win-unpacked/data/colorcraft_store.sqlite)
   * OR a .json snapshot, hydrates local state cleanly, and pushes all records into Supabase Postgres.
   */
  public async importBackupAndSyncCloud(
    file: File,
    onProgress?: (table: string, step: number, total: number) => void
  ): Promise<{ success: boolean; counts: Record<string, number>; message: string }> {
    if (!this.SQL) await this.initialize();
    if (!this.SQL || !this.db) {
      return { success: false, counts: {}, message: 'Database engine not ready.' };
    }

    let extractedTables: Record<string, Record<string, any>[]> = {};

    if (file.name.toLowerCase().endsWith('.json')) {
      const text = await file.text();
      const parsed = JSON.parse(text);
      for (const tbl of ALL_SYNC_TABLES_IN_ORDER) {
        if (Array.isArray(parsed[tbl])) {
          extractedTables[tbl] = parsed[tbl];
        }
      }
    } else {
      // .sqlite / .db binary read strictly from browser File memory (never modifies original disk file!)
      const buffer = await file.arrayBuffer();
      const tempDb = new this.SQL.Database(new Uint8Array(buffer));
      this.runMigrations(tempDb);
      extractedTables = this.extractAllTablesFromDb(tempDb);
      tempDb.close();
    }

    // Apply cleanly to active browser cache
    this.hydrateDbFromTableMap(this.db, extractedTables);
    await this.persist();

    // Push all rows into Supabase Postgres
    const pushRes = await supabaseSync.pushTablesToCloud(extractedTables, onProgress);
    if (!pushRes.success) {
      return {
        success: false,
        counts: pushRes.syncedCounts,
        message: `Loaded locally, but Cloud upload stopped: ${pushRes.error}`,
      };
    }

    this.emitSyncEvent();
    return {
      success: true,
      counts: pushRes.syncedCounts,
      message: 'Backup safely imported and synced to Supabase Cloud!',
    };
  }

  public async resetToDefaults(): Promise<void> {
    if (!this.SQL) await this.initialize();
    if (!this.SQL) return;

    this.isBulkSyncing = true;
    supabaseSync.setApplyingRemote(true);
    try {
      this.db = new this.SQL.Database();
      this.createSchemaAndSeed(this.db);
      await this.persist();
    } finally {
      supabaseSync.setApplyingRemote(false);
      this.isBulkSyncing = false;
    }

    // Clear cloud tables and push fresh seed
    for (const tbl of [...ALL_SYNC_TABLES_IN_ORDER].reverse()) {
      supabaseSync.enqueueMutation({ type: 'truncate', localTable: tbl });
    }
    const seedTables = this.extractAllTablesFromDb(this.db!);
    await supabaseSync.pushTablesToCloud(seedTables);
    this.emitSyncEvent();
  }
}

export const dbService = new DatabaseService();
