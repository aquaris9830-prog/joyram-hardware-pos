import { RealtimeChannel } from '@supabase/supabase-js';
import {
  supabase,
  isSupabaseConfigured,
  LOCAL_TO_CLOUD_TABLE,
  CLOUD_TO_LOCAL_TABLE,
  ALL_SYNC_TABLES_IN_ORDER,
} from './supabaseClient';

export type CloudSyncStatus = 'CONNECTING' | 'LIVE' | 'SYNCING' | 'SCHEMA_MISSING' | 'OFFLINE' | 'ERROR';

export interface CloudSyncState {
  status: CloudSyncStatus;
  lastSyncedAt: string | null;
  pendingWrites: number;
  errorMessage: string | null;
}

type MutationOp =
  | { type: 'upsert'; localTable: string; rows: Record<string, any>[] }
  | { type: 'delete'; localTable: string; ids: Array<string | number> }
  | { type: 'truncate'; localTable: string };

class SupabaseSyncService {
  private state: CloudSyncState = {
    status: isSupabaseConfigured ? 'CONNECTING' : 'OFFLINE',
    lastSyncedAt: null,
    pendingWrites: 0,
    errorMessage: isSupabaseConfigured ? null : 'Supabase credentials not configured in .env',
  };

  private listeners: Set<(state: CloudSyncState) => void> = new Set();
  private mutationQueue: MutationOp[] = [];
  private isFlushing = false;
  private realtimeChannel: RealtimeChannel | null = null;
  private isApplyingRemote = false;

  public getState(): CloudSyncState {
    return { ...this.state };
  }

  public subscribeStatus(cb: (state: CloudSyncState) => void): () => void {
    this.listeners.add(cb);
    cb(this.getState());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private setState(patch: Partial<CloudSyncState>) {
    this.state = { ...this.state, ...patch };
    const snap = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // ignore listener error
      }
    });
  }

  public setApplyingRemote(flag: boolean) {
    this.isApplyingRemote = flag;
  }

  public getIsApplyingRemote(): boolean {
    return this.isApplyingRemote;
  }

  public enqueueMutation(op: MutationOp) {
    if (!supabase || this.isApplyingRemote) return;
    if (!LOCAL_TO_CLOUD_TABLE[op.localTable]) return;
    if (op.type === 'upsert' && (!op.rows || op.rows.length === 0)) return;
    if (op.type === 'delete' && (!op.ids || op.ids.length === 0)) return;

    this.mutationQueue.push(op);
    this.setState({
      pendingWrites: this.mutationQueue.length,
      status: this.state.status === 'SCHEMA_MISSING' ? 'SCHEMA_MISSING' : 'SYNCING',
    });
    void this.flushQueue();
  }

  private async flushQueue() {
    if (!supabase || this.isFlushing) return;
    this.isFlushing = true;

    try {
      while (this.mutationQueue.length > 0) {
        const op = this.mutationQueue[0];
        const cloudTable = LOCAL_TO_CLOUD_TABLE[op.localTable];
        if (!cloudTable) {
          this.mutationQueue.shift();
          continue;
        }

        if (op.type === 'upsert') {
          const { error } = await supabase
            .from(cloudTable)
            .upsert(op.rows, { onConflict: 'id' });

          if (error) {
            if (this.isSchemaMissingError(error)) {
              this.mutationQueue = [];
              this.setState({
                status: 'SCHEMA_MISSING',
                pendingWrites: 0,
                errorMessage: 'Run supabase_schema.sql in Supabase SQL Editor to enable cloud sync.',
              });
              return;
            }
            console.warn(`Supabase upsert warning (${cloudTable}):`, error.message);
            // Drop failed item to avoid blocking subsequent mutations forever, report warning
            this.mutationQueue.shift();
            this.setState({
              status: 'ERROR',
              pendingWrites: this.mutationQueue.length,
              errorMessage: `Sync warning (${cloudTable}): ${error.message}`,
            });
            continue;
          }
        } else if (op.type === 'delete') {
          const { error } = await supabase
            .from(cloudTable)
            .delete()
            .in('id', op.ids);

          if (error) {
            if (this.isSchemaMissingError(error)) {
              this.mutationQueue = [];
              this.setState({
                status: 'SCHEMA_MISSING',
                pendingWrites: 0,
                errorMessage: 'Run supabase_schema.sql in Supabase SQL Editor to enable cloud sync.',
              });
              return;
            }
            console.warn(`Supabase delete warning (${cloudTable}):`, error.message);
          }
        } else if (op.type === 'truncate') {
          const { error } = await supabase
            .from(cloudTable)
            .delete()
            .neq('id', '__nonexistent__');
          if (error && !this.isSchemaMissingError(error)) {
            console.warn(`Supabase truncate warning (${cloudTable}):`, error.message);
          }
        }

        this.mutationQueue.shift();
      }

      this.setState({
        status: 'LIVE',
        pendingWrites: 0,
        lastSyncedAt: new Date().toISOString(),
        errorMessage: null,
      });
    } catch (err: any) {
      this.setState({
        status: 'OFFLINE',
        pendingWrites: this.mutationQueue.length,
        errorMessage: err?.message || 'Cloud sync paused (offline)',
      });
    } finally {
      this.isFlushing = false;
    }
  }

  private isSchemaMissingError(err: any): boolean {
    const msg = String(err?.message || '').toLowerCase();
    const code = String(err?.code || '');
    return (
      code === '42P01' ||
      code === 'PGRST205' ||
      msg.includes('does not exist') ||
      msg.includes('could not find the table') ||
      msg.includes('schema cache')
    );
  }

  /**
   * Pulls all tables from Supabase Postgres.
   * Returns { schemaReady, hasData, tables }
   */
  public async pullAllFromCloud(): Promise<{
    schemaReady: boolean;
    hasData: boolean;
    tables: Record<string, Record<string, any>[]>;
    error?: string;
  }> {
    if (!supabase) {
      this.setState({ status: 'OFFLINE', errorMessage: 'Supabase credentials missing' });
      return { schemaReady: false, hasData: false, tables: {}, error: 'Not configured' };
    }

    this.setState({ status: 'SYNCING' });
    const tables: Record<string, Record<string, any>[]> = {};
    let hasData = false;

    try {
      // Quick probe on shop_settings first
      const probe = await supabase.from('shop_settings').select('*').limit(10);
      if (probe.error) {
        if (this.isSchemaMissingError(probe.error)) {
          this.setState({
            status: 'SCHEMA_MISSING',
            errorMessage: 'Supabase tables not found yet. Run supabase_schema.sql in Supabase SQL Editor.',
          });
          return { schemaReady: false, hasData: false, tables: {}, error: probe.error.message };
        }
        throw probe.error;
      }

      // Fetch all tables in parallel (PostgREST default limit is 1000; paginate if >1000 rows)
      const results = await Promise.all(
        ALL_SYNC_TABLES_IN_ORDER.map(async (localTable) => {
          const cloudTable = LOCAL_TO_CLOUD_TABLE[localTable];
          const allRows: Record<string, any>[] = [];
          let from = 0;
          const pageSize = 1000;
          while (true) {
            const { data, error } = await supabase
              .from(cloudTable)
              .select('*')
              .range(from, from + pageSize - 1);
            if (error) {
              if (this.isSchemaMissingError(error)) {
                return { localTable, rows: [], missing: true };
              }
              console.warn(`Failed pulling ${cloudTable}:`, error.message);
              break;
            }
            if (data && data.length > 0) {
              allRows.push(...data);
            }
            if (!data || data.length < pageSize) break;
            from += pageSize;
          }
          return { localTable, rows: allRows, missing: false };
        })
      );

      for (const r of results) {
        if (r.missing) {
          this.setState({
            status: 'SCHEMA_MISSING',
            errorMessage: `Table missing for ${r.localTable}. Please run supabase_schema.sql.`,
          });
          return { schemaReady: false, hasData: false, tables: {} };
        }
        tables[r.localTable] = r.rows;
        if (r.rows.length > 0) hasData = true;
      }

      this.setState({
        status: 'LIVE',
        lastSyncedAt: new Date().toISOString(),
        errorMessage: null,
      });

      return { schemaReady: true, hasData, tables };
    } catch (err: any) {
      this.setState({
        status: 'ERROR',
        errorMessage: err?.message || 'Failed to pull from Supabase',
      });
      return { schemaReady: false, hasData: false, tables: {}, error: err?.message };
    }
  }

  /**
   * Pushes full dataset (e.g. initial seed or uploaded .sqlite/.json backup) to Supabase
   * in parent-first dependency order in chunks of 200 rows.
   */
  public async pushTablesToCloud(
    tableRows: Record<string, Record<string, any>[]>,
    onProgress?: (table: string, index: number, total: number) => void
  ): Promise<{ success: boolean; syncedCounts: Record<string, number>; error?: string }> {
    if (!supabase) {
      return { success: false, syncedCounts: {}, error: 'Supabase not configured' };
    }

    this.setState({ status: 'SYNCING' });
    const syncedCounts: Record<string, number> = {};

    try {
      for (let i = 0; i < ALL_SYNC_TABLES_IN_ORDER.length; i++) {
        const localTable = ALL_SYNC_TABLES_IN_ORDER[i];
        const cloudTable = LOCAL_TO_CLOUD_TABLE[localTable];
        const rows = tableRows[localTable] || [];
        if (onProgress) onProgress(localTable, i + 1, ALL_SYNC_TABLES_IN_ORDER.length);
        if (rows.length === 0) {
          syncedCounts[localTable] = 0;
          continue;
        }

        const chunkSize = 200;
        for (let offset = 0; offset < rows.length; offset += chunkSize) {
          const chunk = rows.slice(offset, offset + chunkSize);
          const { error } = await supabase
            .from(cloudTable)
            .upsert(chunk, { onConflict: 'id' });

          if (error) {
            if (this.isSchemaMissingError(error)) {
              this.setState({
                status: 'SCHEMA_MISSING',
                errorMessage: 'Run supabase_schema.sql in Supabase SQL Editor first.',
              });
              return { success: false, syncedCounts, error: `Missing table "${cloudTable}". Run supabase_schema.sql first.` };
            }
            throw new Error(`Error syncing ${cloudTable}: ${error.message}`);
          }
        }
        syncedCounts[localTable] = rows.length;
      }

      this.setState({
        status: 'LIVE',
        lastSyncedAt: new Date().toISOString(),
        errorMessage: null,
      });

      return { success: true, syncedCounts };
    } catch (err: any) {
      this.setState({
        status: 'ERROR',
        errorMessage: err?.message || 'Cloud upload error',
      });
      return { success: false, syncedCounts, error: err?.message };
    }
  }

  /**
   * Starts Supabase Realtime listener across all tables so Laptop/Desktop browser sessions stay live.
   */
  public startRealtime(
    onPayload: (localTable: string, eventType: 'INSERT' | 'UPDATE' | 'DELETE', newRow: any, oldRow: any) => void
  ) {
    if (!supabase) return;
    if (this.realtimeChannel) {
      supabase.removeChannel(this.realtimeChannel);
      this.realtimeChannel = null;
    }

    const channel = supabase.channel('colorcraft-pos-realtime');

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public' },
      (payload: any) => {
        const cloudTable = payload.table;
        const localTable = CLOUD_TO_LOCAL_TABLE[cloudTable];
        if (!localTable) return;
        onPayload(localTable, payload.eventType, payload.new, payload.old);
      }
    );

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        if (this.state.status !== 'SCHEMA_MISSING') {
          this.setState({ status: 'LIVE' });
        }
      }
    });

    this.realtimeChannel = channel;
  }
}

export const supabaseSync = new SupabaseSyncService();
