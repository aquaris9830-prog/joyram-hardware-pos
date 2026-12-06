// Vercel Serverless Function: /api/fetch-gst?gstin=...
// Runs server-side (Node runtime) to eliminate browser CORS blocks when querying GST registries.

const GST_STATE_MAP: Record<string, string> = {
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

function parseAddressFields(pradr: any): { address: string; city: string; pincode: string } {
  if (!pradr) return { address: '', city: '', pincode: '' };
  if (typeof pradr === 'string') {
    const pinMatch = pradr.match(/\b(\d{6})\b/);
    return {
      address: pradr.trim(),
      city: '',
      pincode: pinMatch ? pinMatch[1] : '',
    };
  }

  const addrObj = pradr.addr || pradr.principal_address || pradr;
  if (typeof addrObj === 'string') {
    const pinMatch = addrObj.match(/\b(\d{6})\b/);
    return {
      address: addrObj.trim(),
      city: '',
      pincode: pinMatch ? pinMatch[1] : '',
    };
  }

  const bno = addrObj.bno || addrObj.bnum || addrObj.building_number || addrObj.flno || '';
  const bnm = addrObj.bnm || addrObj.building_name || addrObj.premises || '';
  const st = addrObj.st || addrObj.street || addrObj.road || '';
  const loc = addrObj.loc || addrObj.locality || addrObj.area || '';
  const dst = addrObj.dst || addrObj.district || addrObj.city || '';
  const stcd = addrObj.stcd || addrObj.state || '';
  const pncd = String(addrObj.pncd || addrObj.pincode || addrObj.pin || '').trim();

  const parts: string[] = [];
  const building = [bno, bnm].filter(Boolean).join(' ');
  if (building) parts.push(building);
  if (st) parts.push(st);
  if (loc) parts.push(loc);
  if (dst && dst !== loc) parts.push(dst);
  if (stcd) parts.push(stcd);
  if (pncd) parts.push(`PIN: ${pncd}`);

  return {
    address: parts.join(', '),
    city: dst || loc || '',
    pincode: pncd,
  };
}

async function fetchJsonWithTimeout(url: string, headers: Record<string, string> = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ...headers,
      },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const text = await resp.text();
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const rawGstin = String(req.query?.gstin || '').trim().toUpperCase();
  const userApiKey = String(req.query?.apiKey || process.env.GSTIN_API_KEY || '').trim();

  if (!rawGstin) {
    return res.status(400).json({
      success: false,
      valid: false,
      message: 'Please provide a GSTIN parameter.',
    });
  }

  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (rawGstin.length !== 15 || !gstRegex.test(rawGstin)) {
    return res.status(200).json({
      success: false,
      valid: false,
      gstin: rawGstin,
      message: 'Invalid 15-digit GSTIN format. Expected format: 19AAACA6436E1ZC.',
    });
  }

  const stateCode = rawGstin.substring(0, 2);
  const stateName = GST_STATE_MAP[stateCode] || 'Unknown State';
  const pan = rawGstin.substring(2, 12);
  const placeOfSupply = `${stateName} (Code: ${stateCode})`;

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  // 1. Check Supabase gstin_cache or existing parties table first
  if (supabaseUrl && supabaseKey) {
    try {
      const cacheRes = await fetchJsonWithTimeout(
        `${supabaseUrl}/rest/v1/gstin_cache?gstin=eq.${rawGstin}&select=*&limit=1`,
        {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        2500
      );
      if (Array.isArray(cacheRes) && cacheRes.length > 0 && (cacheRes[0].trade_name || cacheRes[0].legal_name)) {
        const c = cacheRes[0];
        return res.status(200).json({
          success: true,
          valid: true,
          source: 'online',
          gstin: rawGstin,
          name: (c.trade_name || c.legal_name || '').trim(),
          trade_name: c.trade_name || '',
          legal_name: c.legal_name || '',
          status: c.status || 'Active',
          address: c.address || '',
          city: c.city || '',
          pincode: c.pincode || '',
          pan: c.pan || pan,
          state_code: stateCode,
          state_name: stateName,
          place_of_supply: placeOfSupply,
          message: 'GSTIN details loaded from verified cloud registry cache!',
        });
      }
    } catch {
      // Cache lookup is optional; continue to live endpoints
    }
  }

  // 2. Query server-side GSTIN endpoints (no browser CORS restrictions)
  const endpoints: Array<{ url: string; headers?: Record<string, string> }> = [];
  if (userApiKey) {
    endpoints.push(
      { url: `https://sheet.gstincheck.co.in/check/${userApiKey}/${rawGstin}` },
      { url: `https://api.gstincheck.co.in/check/${userApiKey}/${rawGstin}` },
      { url: `https://gstinapi.in/v1/gstin/${rawGstin}`, headers: { 'x-api-key': userApiKey } }
    );
  }

  endpoints.push(
    { url: `https://appyflow.in/api/verifyGST?gstNo=${rawGstin}` },
    { url: `https://sheet.gstincheck.co.in/check/demo/${rawGstin}` },
    { url: `https://api.gstincheck.co.in/check/demo/${rawGstin}` },
    { url: `https://commonapi.mastersindia.co/commonapis/searchgstin?gstin=${rawGstin}` }
  );

  let fetchedTarget: any = null;

  for (const ep of endpoints) {
    const json = await fetchJsonWithTimeout(ep.url, ep.headers || {}, 4500);
    if (!json || typeof json !== 'object') continue;
    if (json.error === true || json.flag === false) continue;

    const target = json.data || json.taxPayer || json.result || json;
    const candidateName = target?.tradeNam || target?.trade_name || target?.lgnm || target?.legal_name || target?.name;
    if (candidateName && String(candidateName).trim()) {
      fetchedTarget = target;
      break;
    }
  }

  if (fetchedTarget) {
    const tradeName = String(fetchedTarget.tradeNam || fetchedTarget.trade_name || '').trim();
    const legalName = String(fetchedTarget.lgnm || fetchedTarget.legal_name || '').trim();
    const name = tradeName || legalName || String(fetchedTarget.name || '').trim();
    const status = String(fetchedTarget.sts || fetchedTarget.status || 'Active').trim();
    const parsedAddr = parseAddressFields(fetchedTarget.pradr || fetchedTarget.principal_address || fetchedTarget.address);
    const phone = String(fetchedTarget.phone || fetchedTarget.mobNum || '').trim();

    // Save to Supabase gstin_cache in background (best-effort)
    if (supabaseUrl && supabaseKey) {
      try {
        await fetch(`${supabaseUrl}/rest/v1/gstin_cache`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            Prefer: 'resolution=merge-duplicates',
          },
          body: JSON.stringify({
            gstin: rawGstin,
            legal_name: legalName,
            trade_name: tradeName,
            status,
            address: parsedAddr.address,
            city: parsedAddr.city,
            pincode: parsedAddr.pincode,
            state_code: stateCode,
            state_name: stateName,
            pan,
            source: 'online',
            updated_at: new Date().toISOString(),
          }),
        });
      } catch {
        // non-blocking cache failure
      }
    }

    return res.status(200).json({
      success: true,
      valid: true,
      source: 'online',
      gstin: rawGstin,
      name,
      trade_name: tradeName,
      legal_name: legalName,
      status,
      address: parsedAddr.address,
      city: parsedAddr.city,
      pincode: parsedAddr.pincode,
      phone,
      pan,
      state_code: stateCode,
      state_name: stateName,
      place_of_supply: placeOfSupply,
      message: 'GSTIN details fetched and verified!',
    });
  }

  // 3. Fallback: Check Supabase parties table for previous saved record
  if (supabaseUrl && supabaseKey) {
    try {
      const partyRows = await fetchJsonWithTimeout(
        `${supabaseUrl}/rest/v1/parties?gstin=ilike.${rawGstin}&select=*&limit=1`,
        {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        2500
      );
      if (Array.isArray(partyRows) && partyRows.length > 0) {
        const p = partyRows[0];
        return res.status(200).json({
          success: true,
          valid: true,
          source: 'local',
          gstin: rawGstin,
          name: p.name,
          trade_name: p.name,
          legal_name: p.name,
          status: 'Saved Party',
          address: p.address || '',
          city: '',
          pincode: '',
          phone: p.phone || '',
          pan,
          state_code: stateCode,
          state_name: stateName,
          place_of_supply: placeOfSupply,
          party: p,
          message: `Matched existing party "${p.name}" from Cloud Khata.`,
        });
      }
    } catch {
      // continue to structural fallback
    }
  }

  // 4. Clean Fallback: Structural GSTIN parsing (State Code, State Name & PAN always auto-filled)
  return res.status(200).json({
    success: false,
    valid: true,
    source: 'state_detected',
    gstin: rawGstin,
    pan,
    state_code: stateCode,
    state_name: stateName,
    place_of_supply: placeOfSupply,
    status: 'Format Valid',
    message: `External GST portal is temporarily rate-limited or unreachable. Verified GSTIN structure: State ${stateName} (${stateCode}) & PAN ${pan} auto-detected — please enter business name manually or configure an API key in Settings.`,
  });
}
