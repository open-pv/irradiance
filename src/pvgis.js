// Fetch PVGIS TMY hourly irradiance and normalize it into internal rows.
// Returns { rows, meta } where rows are { time (Date, UTC), ghi, dhi, dni }.

const API = 'https://re.jrc.ec.europa.eu/api/tmy';

// Parse PVGIS "YYYYMMDD:HHMM" time(UTC) into a JS Date (UTC).
function parsePvgisTime(s) {
  const y = +s.slice(0, 4);
  const mo = +s.slice(4, 6);
  const d = +s.slice(6, 8);
  const h = +s.slice(9, 11);
  const mi = +s.slice(11, 13);
  return new Date(Date.UTC(y, mo - 1, d, h, mi));
}

// Normalize a parsed PVGIS TMY JSON body into internal rows + meta.
// Exported so offline tests can reuse it with a cached fixture body.
export function parseTMY(body) {
  if (!body || !body.outputs || !Array.isArray(body.outputs.tmy_hourly)) {
    const msg = body && body.message ? `: ${body.message}` : '';
    throw new Error(`PVGIS response missing tmy_hourly data${msg}`);
  }

  const hourly = body.outputs.tmy_hourly;
  const rows = hourly.map((r) => ({
    time: parsePvgisTime(r['time(UTC)']),
    ghi: Number(r['G(h)'] ?? 0),
    dhi: Number(r['Gd(h)'] ?? 0),
    dni: Number(r['Gb(n)'] ?? 0),
  }));
  if (rows.length < 24 * 365) {
    throw new Error(`PVGIS returned only ${rows.length} hourly rows (expected ~8760)`);
  }

  const loc = (body.inputs && body.inputs.location) || {};
  const meteo = (body.inputs && body.inputs.meteo_data) || {};
  return {
    rows,
    meta: {
      elevation: loc.elevation ?? null,
      radiation_db: meteo.radiation_db ?? null,
      meteo_db: meteo.meteo_db ?? null,
      months_selected: body.outputs.months_selected ?? null,
      start_date: rows[0].time.toISOString(),
      end_date: rows[rows.length - 1].time.toISOString(),
    },
  };
}

export async function fetchTMY(lat, lon, { timeoutMs = 30000 } = {}) {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    outputformat: 'json',
  });
  const url = `${API}?${params}`;

  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new Error(`PVGIS request failed: ${err.message}`);
  }
  if (!res.ok) {
    throw new Error(`PVGIS returned HTTP ${res.status}`);
  }

  let body;
  try {
    body = await res.json();
  } catch {
    throw new Error('PVGIS returned unparsable JSON');
  }
  return parseTMY(body);
}
