import { dbService } from '../database/db';
import { Party } from '../types';

export const GST_STATE_MAP: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
  '99': 'Centre Jurisdiction',
};

export interface GstFetchResult {
  success: boolean;
  valid?: boolean;
  source: 'online' | 'local' | 'state_detected';
  gstin: string;
  name?: string;
  legal_name?: string;
  trade_name?: string;
  address?: string;
  city?: string;
  pincode?: string;
  status?: string;
  pan?: string;
  phone?: string;
  state_name?: string;
  state_code?: string;
  place_of_supply?: string;
  party?: Party;
  message?: string;
}

export function formatGstAddress(pradr: any): string {
  if (!pradr) return '';
  if (typeof pradr === 'string') return pradr.trim();

  const addrObj = pradr.addr || pradr.principal_address || pradr;
  if (typeof addrObj === 'string') return addrObj.trim();

  const parts: string[] = [];
  const bno = addrObj.bno || addrObj.bnum || addrObj.building_number || addrObj.flno || '';
  const bnm = addrObj.bnm || addrObj.building_name || addrObj.premises || '';
  const st = addrObj.st || addrObj.street || addrObj.road || '';
  const loc = addrObj.loc || addrObj.locality || addrObj.area || '';
  const dst = addrObj.dst || addrObj.district || addrObj.city || '';
  const stcd = addrObj.stcd || addrObj.state || '';
  const pncd = addrObj.pncd || addrObj.pincode || addrObj.pin || '';

  const building = [bno, bnm].filter(Boolean).join(' ');
  if (building) parts.push(building);
  if (st) parts.push(st);
  if (loc) parts.push(loc);
  if (dst && dst !== loc) parts.push(dst);
  if (stcd) parts.push(stcd);
  if (pncd) parts.push(`PIN: ${pncd}`);

  return parts.join(', ');
}

export const gstinService = {
  validateGstin(
    gstin: string
  ): { valid: boolean; error?: string; stateCode?: string; stateName?: string; pan?: string } {
    const clean = gstin.trim().toUpperCase();
    if (!clean) {
      return { valid: false, error: 'Please enter a GSTIN number.' };
    }
    if (clean.length !== 15) {
      return { valid: false, error: 'GSTIN must be exactly 15 characters long.' };
    }
    const regex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    if (!regex.test(clean)) {
      return { valid: false, error: 'Invalid GSTIN format. Expected format: 19AAACA6436E1ZC.' };
    }
    const stateCode = clean.substring(0, 2);
    const stateName = GST_STATE_MAP[stateCode] || 'Unknown State';
    const pan = clean.substring(2, 12);
    return { valid: true, stateCode, stateName, pan };
  },

  lookupLocalParty(gstin: string): Party | null {
    try {
      const clean = gstin.trim().toUpperCase();
      const rows = dbService.query<Party>(
        'SELECT * FROM parties WHERE UPPER(TRIM(gstin)) = ? LIMIT 1',
        [clean]
      );
      if (rows && rows.length > 0) {
        return rows[0];
      }
    } catch (err) {
      console.warn('Local party lookup by GSTIN failed:', err);
    }
    return null;
  },

  async fetchGstinDetails(gstin: string, userApiKey?: string): Promise<GstFetchResult> {
    const clean = gstin.trim().toUpperCase();
    const validation = this.validateGstin(clean);
    if (!validation.valid || !validation.stateCode || !validation.stateName) {
      return {
        success: false,
        valid: false,
        source: 'state_detected',
        gstin: clean,
        message: validation.error || 'Invalid GSTIN format.',
      };
    }

    const { stateCode, stateName, pan } = validation;
    const placeOfSupply = `${stateName} (Code: ${stateCode})`;

    // 1. Check Cloud-synced local Party Registry first for existing saved customer/supplier
    const localParty = this.lookupLocalParty(clean);

    // 2. Call our CORS-free Vercel Serverless Endpoint (/api/fetch-gst)
    try {
      const params = new URLSearchParams({ gstin: clean });
      if (userApiKey && userApiKey.trim()) {
        params.set('apiKey', userApiKey.trim());
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(`/api/fetch-gst?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (data && data.success && (data.name || data.legal_name || data.trade_name)) {
          return {
            success: true,
            valid: true,
            source: data.source || 'online',
            gstin: clean,
            name: (data.name || data.trade_name || data.legal_name || '').trim(),
            legal_name: data.legal_name || '',
            trade_name: data.trade_name || '',
            status: data.status || 'Active',
            address: data.address || '',
            city: data.city || '',
            pincode: data.pincode || '',
            phone: data.phone || '',
            pan: data.pan || pan,
            state_code: data.state_code || stateCode,
            state_name: data.state_name || stateName,
            place_of_supply: data.place_of_supply || placeOfSupply,
            party: data.party,
            message: data.message || 'GSTIN details fetched successfully!',
          };
        }

        // If serverless returned state_detected fallback, check local party cache before returning fallback
        if (localParty) {
          return {
            success: true,
            valid: true,
            source: 'local',
            gstin: clean,
            party: localParty,
            name: localParty.name,
            trade_name: localParty.name,
            legal_name: localParty.name,
            address: localParty.address || '',
            phone: localParty.phone || '',
            pan,
            status: 'Saved Party',
            state_name: stateName,
            state_code: stateCode,
            place_of_supply: placeOfSupply,
            message: `Matched existing party "${localParty.name}" in Parties & Khata.`,
          };
        }

        if (data && data.valid) {
          return {
            success: false,
            valid: true,
            source: 'state_detected',
            gstin: clean,
            pan: data.pan || pan,
            status: data.status || 'Format Valid',
            state_code: data.state_code || stateCode,
            state_name: data.state_name || stateName,
            place_of_supply: data.place_of_supply || placeOfSupply,
            message:
              data.message ||
              `GST portal unreachable right now. Auto-filled State: ${stateName} (${stateCode}) & PAN: ${pan}.`,
          };
        }
      }
    } catch {
      // Network/offline error; fall back to localParty & structural extraction
    }

    if (localParty) {
      return {
        success: true,
        valid: true,
        source: 'local',
        gstin: clean,
        party: localParty,
        name: localParty.name,
        trade_name: localParty.name,
        legal_name: localParty.name,
        address: localParty.address || '',
        phone: localParty.phone || '',
        pan,
        status: 'Saved Party',
        state_name: stateName,
        state_code: stateCode,
        place_of_supply: placeOfSupply,
        message: `Matched existing party "${localParty.name}" in Parties & Khata.`,
      };
    }

    return {
      success: false,
      valid: true,
      source: 'state_detected',
      gstin: clean,
      pan,
      status: 'Format Valid',
      state_name: stateName,
      state_code: stateCode,
      place_of_supply: placeOfSupply,
      message: `Live GST portal temporarily unavailable. State auto-detected as ${stateName} (Code: ${stateCode}) & PAN ${pan}. Please type party name manually.`,
    };
  },
};
