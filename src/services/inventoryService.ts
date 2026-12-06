import { dbService } from '../database/db';
import { Category, Location, PriceHistoryItem, Product, ProductVariant, Unit } from '../types';

export const inventoryService = {
  // Categories (Multi-level Tree with unlimited nesting)
  getCategories(): Category[] {
    const rows = dbService.query<Category>('SELECT * FROM categories ORDER BY name ASC');
    return this.buildCategoryTree(rows);
  },

  getAllFlatCategories(): Category[] {
    return dbService.query<Category>('SELECT * FROM categories ORDER BY name ASC');
  },

  buildCategoryTree(categories: Category[], parentId: string | null = null): Category[] {
    return categories
      .filter((c) => (c.parent_id || null) === parentId)
      .map((cat) => ({
        ...cat,
        children: this.buildCategoryTree(categories, cat.id),
      }));
  },

  addCategory(name: string, parentId: string | null = null, description: string = '', hsnCode: string = ''): Category {
    const id = 'cat_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    dbService.run(
      'INSERT INTO categories (id, name, parent_id, description, hsn_code, created_at) VALUES (?, ?, ?, ?, ?, datetime("now"))',
      [id, name.trim(), parentId || null, description, hsnCode.trim() || null]
    );
    return { id, name: name.trim(), parent_id: parentId, description, hsn_code: hsnCode.trim() || undefined, created_at: new Date().toISOString() };
  },

  updateCategory(id: string, name: string, parentId: string | null, description: string, hsnCode: string = '', autoApplyToProducts: boolean = true): void {
    dbService.run(
      'UPDATE categories SET name = ?, parent_id = ?, description = ?, hsn_code = ? WHERE id = ?',
      [name.trim(), parentId || null, description, hsnCode.trim() || null, id]
    );
    if (autoApplyToProducts && hsnCode && hsnCode.trim()) {
      dbService.run('UPDATE products SET hsn_code = ? WHERE category_id = ?', [hsnCode.trim(), id]);
    }
  },

  deleteCategory(id: string): void {
    // Recursively find all child category IDs and clean up their products and records
    const allCatIds = [id, ...this.getDescendantCategoryIds(id)];
    for (const catId of allCatIds) {
      const prods = dbService.query<{ id: string }>('SELECT id FROM products WHERE category_id = ?', [catId]);
      prods.forEach(p => this.deleteProduct(p.id));
      dbService.run('DELETE FROM categories WHERE id = ?', [catId]);
    }
  },

  getDescendantCategoryIds(categoryId: string): string[] {
    const all = this.getAllFlatCategories();
    const result: string[] = [];
    const findChildren = (pid: string) => {
      const children = all.filter(c => c.parent_id === pid);
      for (const child of children) {
        result.push(child.id);
        findChildren(child.id);
      }
    };
    findChildren(categoryId);
    return result;
  },

  moveCategory(categoryId: string, newParentId: string | null): void {
    if (categoryId === newParentId) {
      throw new Error('A category cannot be moved into itself.');
    }
    const descendants = this.getDescendantCategoryIds(categoryId);
    if (newParentId && descendants.includes(newParentId)) {
      throw new Error('Cannot move a category into one of its own sub-categories.');
    }
    dbService.run('UPDATE categories SET parent_id = ? WHERE id = ?', [newParentId || null, categoryId]);
  },

  moveProduct(productId: string, newCategoryId: string): void {
    dbService.run('UPDATE products SET category_id = ? WHERE id = ?', [newCategoryId, productId]);
  },

  // Units
  getUnits(): Unit[] {
    return dbService.query<Unit>('SELECT * FROM units ORDER BY name ASC');
  },

  addUnit(name: string, abbreviation: string): Unit {
    const id = 'unit_' + Date.now();
    dbService.run('INSERT INTO units (id, name, abbreviation) VALUES (?, ?, ?)', [id, name.trim(), abbreviation.trim()]);
    return { id, name: name.trim(), abbreviation: abbreviation.trim() };
  },

  // Locations
  getLocations(): Location[] {
    return dbService.query<Location>('SELECT * FROM locations ORDER BY is_default DESC, name ASC');
  },

  addLocation(name: string): Location {
    const trimmed = name.trim();
    const existing = dbService.query<Location>('SELECT * FROM locations WHERE LOWER(name) = LOWER(?)', [trimmed]);
    if (existing.length > 0) return existing[0];

    const id = 'loc_' + Date.now();
    dbService.run('INSERT INTO locations (id, name, is_default) VALUES (?, ?, 0)', [id, trimmed]);
    return { id, name: trimmed, is_default: 0 };
  },

  updateLocation(id: string, name: string): void {
    dbService.run('UPDATE locations SET name = ? WHERE id = ?', [name.trim(), id]);
  },

  deleteLocation(id: string): void {
    // Check if it's default
    const loc = dbService.query<Location>('SELECT * FROM locations WHERE id = ?', [id]);
    if (loc.length > 0 && loc[0].is_default) {
      throw new Error('Cannot delete default store location');
    }
    // Delete stock records associated with this location
    dbService.run('DELETE FROM inventory_stock WHERE location_id = ?', [id]);
    dbService.run('DELETE FROM locations WHERE id = ?', [id]);
  },

  // Products & Variants
  getProducts(): Product[] {
    const products = dbService.query<any>(`
      SELECT p.*, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      ORDER BY p.name ASC
    `);

    const variants = dbService.query<any>(`
      SELECT v.*, 
        COALESCE(SUM(s.quantity), 0) as current_stock
      FROM product_variants v
      LEFT JOIN inventory_stock s ON v.id = s.variant_id
      GROUP BY v.id
      ORDER BY v.pack_size ASC
    `);

    // Map stocks by location for each variant
    const stockRows = dbService.query<any>('SELECT * FROM inventory_stock');
    const locationStockMap: Record<string, Record<string, number>> = {};
    stockRows.forEach(s => {
      if (!locationStockMap[s.variant_id]) locationStockMap[s.variant_id] = {};
      locationStockMap[s.variant_id][s.location_id] = s.quantity;
    });

    const variantMap: Record<string, ProductVariant[]> = {};
    variants.forEach(v => {
      if (!variantMap[v.product_id]) variantMap[v.product_id] = [];
      variantMap[v.product_id].push({
        ...v,
        tax_inclusive: v.tax_inclusive !== undefined && v.tax_inclusive !== null ? Boolean(v.tax_inclusive) : true,
        has_secondary_unit: v.has_secondary_unit !== undefined && v.has_secondary_unit !== null ? Boolean(v.has_secondary_unit) : true,
        low_stock_alert_enabled: v.low_stock_alert_enabled !== undefined && v.low_stock_alert_enabled !== null ? Boolean(v.low_stock_alert_enabled) : true,
        current_stock: Number(v.current_stock) || 0,
        location_stocks: locationStockMap[v.id] || {}
      });
    });

    return products.map(p => ({
      ...p,
      tax_inclusive: p.tax_inclusive !== undefined && p.tax_inclusive !== null ? Boolean(p.tax_inclusive) : true,
      is_paint_base: Number(p.is_paint_base) || 0,
      variants: variantMap[p.id] || []
    }));
  },

  getProductById(id: string): Product | null {
    const products = this.getProducts();
    return products.find(p => p.id === id) || null;
  },

  saveProduct(data: {
    id?: string;
    name: string;
    category_id: string;
    hsn_code: string;
    gst_rate: number;
    tax_inclusive?: boolean;
    description?: string;
    is_paint_base: boolean;
    variants: Array<{
      id?: string;
      pack_size: string;
      base_unit: string;
      secondary_unit: string;
      conversion_factor: number;
      has_secondary_unit?: boolean | number;
      low_stock_alert_enabled?: boolean | number;
      purchase_price: number;
      wholesale_price: number;
      retail_price: number;
      tax_inclusive?: boolean;
      low_stock_threshold: number;
      sku_barcode?: string;
      initial_stocks?: Record<string, number>; // locationId -> qty
    }>;
  }): Product {
    const isEdit = Boolean(data.id);
    const productId = data.id || ('prod_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5));
    const isTaxIncl = data.tax_inclusive !== false ? 1 : 0;

    if (isEdit) {
      dbService.run(
        `UPDATE products SET 
          name = ?, category_id = ?, hsn_code = ?, gst_rate = ?, tax_inclusive = ?, description = ?, is_paint_base = ?
        WHERE id = ?`,
        [
          data.name.trim(),
          data.category_id,
          data.hsn_code.trim(),
          data.gst_rate,
          isTaxIncl,
          data.description || '',
          data.is_paint_base ? 1 : 0,
          productId
        ]
      );
    } else {
      dbService.run(
        `INSERT INTO products (id, name, category_id, hsn_code, gst_rate, tax_inclusive, description, is_paint_base, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          productId,
          data.name.trim(),
          data.category_id,
          data.hsn_code.trim(),
          data.gst_rate,
          isTaxIncl,
          data.description || '',
          data.is_paint_base ? 1 : 0
        ]
      );
    }

    if (isEdit) {
      // Find all existing variants in DB for this product and clean up any that were removed
      const existingDbVariants = dbService.query<{ id: string }>('SELECT id FROM product_variants WHERE product_id = ?', [productId]);
      const submittedVariantIds = new Set(data.variants.map(v => v.id).filter(Boolean));
      for (const ev of existingDbVariants) {
        if (!submittedVariantIds.has(ev.id)) {
          this.deleteVariant(ev.id);
        }
      }
    }

    // Save/update variants
    for (const v of data.variants) {
      const variantId = v.id || ('var_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6));
      const vTaxIncl = v.tax_inclusive !== undefined ? (v.tax_inclusive ? 1 : 0) : isTaxIncl;
      
      const existing = dbService.query<any>('SELECT * FROM product_variants WHERE id = ?', [variantId]);
      const hasSecondary = v.has_secondary_unit !== false && v.has_secondary_unit !== 0 ? 1 : 0;
      const lowStockAlert = v.low_stock_alert_enabled !== false && v.low_stock_alert_enabled !== 0 ? 1 : 0;

      if (existing.length > 0) {
        dbService.run(
          `UPDATE product_variants SET
            pack_size = ?, base_unit = ?, secondary_unit = ?, conversion_factor = ?,
            purchase_price = ?, wholesale_price = ?, retail_price = ?, tax_inclusive = ?, low_stock_threshold = ?, sku_barcode = ?,
            has_secondary_unit = ?, low_stock_alert_enabled = ?
          WHERE id = ?`,
          [
            v.pack_size.trim(),
            v.base_unit || 'Pieces',
            v.secondary_unit || 'Carton',
            v.conversion_factor || 1,
            v.purchase_price || 0,
            v.wholesale_price || 0,
            v.retail_price || 0,
            vTaxIncl,
            v.low_stock_threshold || 5,
            v.sku_barcode || '',
            hasSecondary,
            lowStockAlert,
            variantId
          ]
        );
      } else {
        dbService.run(
          `INSERT INTO product_variants (
            id, product_id, pack_size, base_unit, secondary_unit, conversion_factor,
            purchase_price, wholesale_price, retail_price, tax_inclusive, low_stock_threshold, sku_barcode,
            has_secondary_unit, low_stock_alert_enabled, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
          [
            variantId,
            productId,
            v.pack_size.trim(),
            v.base_unit || 'Pieces',
            v.secondary_unit || 'Carton',
            v.conversion_factor || 1,
            v.purchase_price || 0,
            v.wholesale_price || 0,
            v.retail_price || 0,
            vTaxIncl,
            v.low_stock_threshold || 5,
            v.sku_barcode || '',
            hasSecondary,
            lowStockAlert
          ]
        );

        // Seed initial price history if new
        if (v.purchase_price > 0) {
          dbService.run(
            `INSERT INTO price_history (id, variant_id, date, supplier_name, purchase_price, bill_reference, notes)
             VALUES (?, ?, date('now'), 'Initial Master Setup', ?, 'OPENING', 'Initial product entry')`,
            ['ph_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5), variantId, v.purchase_price]
          );
        }
      }

      // Update location stocks if provided
      if (v.initial_stocks) {
        for (const [locationId, qty] of Object.entries(v.initial_stocks)) {
          const stockRow = dbService.query<any>(
            'SELECT id FROM inventory_stock WHERE variant_id = ? AND location_id = ?',
            [variantId, locationId]
          );
          if (stockRow.length > 0) {
            dbService.run(
              'UPDATE inventory_stock SET quantity = ?, updated_at = datetime("now") WHERE id = ?',
              [qty, stockRow[0].id]
            );
          } else {
            dbService.run(
              'INSERT INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?, datetime("now"))',
              ['stk_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5), variantId, locationId, qty]
            );
          }
        }
      }
    }

    return this.getProductById(productId)!;
  },

  deleteProduct(id: string): void {
    const variants = dbService.query<any>('SELECT id FROM product_variants WHERE product_id = ?', [id]);
    variants.forEach(v => {
      dbService.run('DELETE FROM inventory_stock WHERE variant_id = ?', [v.id]);
      dbService.run('DELETE FROM price_history WHERE variant_id = ?', [v.id]);
    });
    dbService.run('DELETE FROM product_variants WHERE product_id = ?', [id]);
    dbService.run('DELETE FROM products WHERE id = ?', [id]);
  },

  deleteVariant(variantId: string): void {
    dbService.run('DELETE FROM inventory_stock WHERE variant_id = ?', [variantId]);
    dbService.run('DELETE FROM price_history WHERE variant_id = ?', [variantId]);
    dbService.run('DELETE FROM product_variants WHERE id = ?', [variantId]);
  },

  // Snapshots & Restore for Global Undo System
  getVariantSnapshot(variantId: string) {
    const variants = dbService.query<any>('SELECT * FROM product_variants WHERE id = ?', [variantId]);
    if (variants.length === 0) return null;
    const variant = variants[0];
    const stocks = dbService.query<any>('SELECT * FROM inventory_stock WHERE variant_id = ?', [variantId]);
    const priceHistories = dbService.query<any>('SELECT * FROM price_history WHERE variant_id = ?', [variantId]);
    return { variant, stocks, priceHistories };
  },

  restoreVariant(snapshot: any) {
    if (!snapshot || !snapshot.variant) return;
    const v = snapshot.variant;
    dbService.run(
      `INSERT OR REPLACE INTO product_variants (
        id, product_id, pack_size, base_unit, secondary_unit, conversion_factor,
        purchase_price, wholesale_price, retail_price, low_stock_threshold, sku_barcode, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        v.id,
        v.product_id,
        v.pack_size,
        v.base_unit,
        v.secondary_unit,
        v.conversion_factor,
        v.purchase_price,
        v.wholesale_price,
        v.retail_price,
        v.low_stock_threshold,
        v.sku_barcode,
        v.created_at || new Date().toISOString(),
      ]
    );
    if (snapshot.stocks) {
      for (const s of snapshot.stocks) {
        dbService.run(
          `INSERT OR REPLACE INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?, ?)`,
          [s.id, s.variant_id, s.location_id, s.quantity, s.updated_at || new Date().toISOString()]
        );
      }
    }
    if (snapshot.priceHistories) {
      for (const ph of snapshot.priceHistories) {
        dbService.run(
          `INSERT OR REPLACE INTO price_history (id, variant_id, date, supplier_name, purchase_price, bill_reference, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [ph.id, ph.variant_id, ph.date, ph.supplier_name, ph.purchase_price, ph.bill_reference, ph.notes]
        );
      }
    }
  },

  getProductSnapshot(productId: string) {
    const prods = dbService.query<any>('SELECT * FROM products WHERE id = ?', [productId]);
    if (prods.length === 0) return null;
    const product = prods[0];
    const variants = dbService.query<any>('SELECT id FROM product_variants WHERE product_id = ?', [productId]);
    const variantSnapshots = variants.map((v: any) => this.getVariantSnapshot(v.id)).filter(Boolean);
    return { product, variantSnapshots };
  },

  restoreProduct(snapshot: any) {
    if (!snapshot || !snapshot.product) return;
    const p = snapshot.product;
    dbService.run(
      `INSERT OR REPLACE INTO products (id, name, category_id, hsn_code, gst_rate, description, is_paint_base, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        p.name,
        p.category_id,
        p.hsn_code,
        p.gst_rate,
        p.description,
        p.is_paint_base,
        p.created_at || new Date().toISOString(),
      ]
    );
    if (snapshot.variantSnapshots) {
      for (const vs of snapshot.variantSnapshots) {
        this.restoreVariant(vs);
      }
    }
  },

  getCategorySnapshot(categoryId: string) {
    const cats = dbService.query<any>('SELECT * FROM categories WHERE id = ?', [categoryId]);
    if (cats.length === 0) return null;
    const descendantIds = this.getDescendantCategoryIds(categoryId);
    const allCatIds = [categoryId, ...descendantIds];
    const allCats = dbService.query<any>(
      `SELECT * FROM categories WHERE id IN (${allCatIds.map(() => '?').join(',')})`,
      allCatIds
    );
    const allProds = dbService.query<any>(
      `SELECT id FROM products WHERE category_id IN (${allCatIds.map(() => '?').join(',')})`,
      allCatIds
    );
    const prodSnapshots = allProds.map((p: any) => this.getProductSnapshot(p.id)).filter(Boolean);
    return { categories: allCats, prodSnapshots };
  },

  restoreCategory(snapshot: any) {
    if (!snapshot || !snapshot.categories) return;
    for (const c of snapshot.categories) {
      dbService.run(
        `INSERT OR REPLACE INTO categories (id, name, parent_id, description, created_at) VALUES (?, ?, ?, ?, ?)`,
        [c.id, c.name, c.parent_id, c.description, c.created_at || new Date().toISOString()]
      );
    }
    if (snapshot.prodSnapshots) {
      for (const ps of snapshot.prodSnapshots) {
        this.restoreProduct(ps);
      }
    }
  },

  // Price History Log
  getPriceHistory(variantId: string): PriceHistoryItem[] {
    return dbService.query<PriceHistoryItem>(
      'SELECT * FROM price_history WHERE variant_id = ? ORDER BY date DESC, id DESC',
      [variantId]
    );
  },

  addPriceHistoryLog(variantId: string, supplierName: string, purchasePrice: number, billRef: string = '', notes: string = ''): void {
    const id = 'ph_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5);
    dbService.run(
      'INSERT INTO price_history (id, variant_id, date, supplier_name, purchase_price, bill_reference, notes) VALUES (?, ?, date("now"), ?, ?, ?, ?)',
      [id, variantId, supplierName, purchasePrice, billRef, notes]
    );
  },

  // Stock Adjustments
  adjustStock(variantId: string, locationId: string, deltaQty: number): void {
    const rows = dbService.query<any>(
      'SELECT * FROM inventory_stock WHERE variant_id = ? AND location_id = ?',
      [variantId, locationId]
    );
    if (rows.length > 0) {
      const newQty = (Number(rows[0].quantity) || 0) + deltaQty;
      dbService.run(
        'UPDATE inventory_stock SET quantity = ?, updated_at = datetime("now") WHERE id = ?',
        [newQty, rows[0].id]
      );
    } else {
      const id = 'stk_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5);
      dbService.run(
        'INSERT INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?, datetime("now"))',
        [id, variantId, locationId, deltaQty]
      );
    }
  },

  setStock(variantId: string, locationId: string, absoluteQty: number): void {
    const rows = dbService.query<any>(
      'SELECT * FROM inventory_stock WHERE variant_id = ? AND location_id = ?',
      [variantId, locationId]
    );
    if (rows.length > 0) {
      dbService.run(
        'UPDATE inventory_stock SET quantity = ?, updated_at = datetime("now") WHERE id = ?',
        [absoluteQty, rows[0].id]
      );
    } else {
      const id = 'stk_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5);
      dbService.run(
        'INSERT INTO inventory_stock (id, variant_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?, datetime("now"))',
        [id, variantId, locationId, absoluteQty]
      );
    }
  },

  // Update Variant Purchase Price directly (from Billing screen or Inventory)
  updateVariantPurchasePrice(variantId: string, newPrice: number): void {
    if (!variantId) return;
    const price = Math.max(0, Number(newPrice) || 0);
    dbService.run('UPDATE product_variants SET purchase_price = ? WHERE id = ?', [price, variantId]);
    
    // Log to price_history
    const id = 'ph_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5);
    dbService.run(
      `INSERT INTO price_history (id, variant_id, date, supplier_name, purchase_price, bill_reference, notes)
       VALUES (?, ?, date('now'), 'Billing Screen Update', ?, 'BILLING_INLINE_EDIT', 'Purchase price updated inline during billing')`,
      [id, variantId, price]
    );
  },

  // Total Inventory Valuation (sum of Stock Quantity * Purchase Price Including GST across all items/locations)
  // CRITICAL: Inventory stock is strictly separated from Business Expenses!
  getTotalInventoryValuation(): number {
    const rows = dbService.query<any>(`
      SELECT v.purchase_price, v.tax_inclusive, p.gst_rate, COALESCE(SUM(s.quantity), 0) as stock
      FROM product_variants v
      JOIN products p ON v.product_id = p.id
      JOIN inventory_stock s ON v.id = s.variant_id
      WHERE s.quantity > 0
      GROUP BY v.id
    `);
    return rows.reduce((sum, r) => {
      const price = Number(r.purchase_price) || 0;
      const isTaxIncl = r.tax_inclusive !== undefined && r.tax_inclusive !== null ? Boolean(r.tax_inclusive) : true;
      const gstRate = Number(r.gst_rate) || 0;
      const priceInclGst = isTaxIncl ? price : price * (1 + gstRate / 100);
      return sum + (Number(r.stock) || 0) * priceInclGst;
    }, 0);
  },

  // Toggle Low Stock Alert Mute/Active for a Variant
  toggleLowStockAlert(variantId: string, enabled: boolean): void {
    if (!variantId) return;
    dbService.run('UPDATE product_variants SET low_stock_alert_enabled = ? WHERE id = ?', [enabled ? 1 : 0, variantId]);
  }
};
