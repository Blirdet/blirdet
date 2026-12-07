// Henter fersk prognose (MET Locationforecast), Kp-prognose (NOAA) og snødybde nå (Frost, valgfritt).
// Kjøres automatisk fire ganger i døgnet av GitHub Actions. Resultat: data/live.json
import { readJson, writeJson, slug, sleep, exists } from './lib.mjs';

const cfg = readJson('config.json');
const UA = `${cfg.siteName.normalize('NFD').replace(/[^\x20-\x7e]/g, '')}/0.1 ${cfg.domain} ${cfg.contactEmail}`;
const places = readJson('data/places.json');
const aurora = readJson('data/aurora-places.json');
const history = exists('data/history.json') ? readJson('data/history.json') : null;
const FROST = process.env.FROST_CLIENT_ID;

async function getJson(url, headers = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try { res = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(30000) }); }
    catch (e) { console.warn(`Nettverksfeil (${e.cause?.code || e.name}) mot ${new URL(url).host}, forsøk ${attempt + 1} av 3`); await sleep(2000 * (attempt + 1)); continue; }
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
    if (res.status === 404 || res.status === 412) return null;
    throw new Error(`${res.status} fra ${url}`);
  }
  return null;
}

// Gjør MET-prognosen om til et kompakt format: timevis de første 48 timene, deretter hver 6. time.
function compact(json) {
  const series = json?.properties?.timeseries || [];
  return series.map((t) => {
    const d = t.data;
    const next = d.next_1_hours || d.next_6_hours || {};
    const hours = d.next_1_hours ? 1 : d.next_6_hours ? 6 : 0;
    return {
      t: t.time,
      temp: d.instant.details.air_temperature,
      cloud: d.instant.details.cloud_area_fraction,
      wind: d.instant.details.wind_speed,
      precip: next.details?.precipitation_amount ?? 0,
      hours,
      symbol: next.summary?.symbol_code || '',
    };
  });
}

const r4 = (x) => Math.round(x * 10000) / 10000;
const forecast = (p) => getJson(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${r4(p.lat)}&lon=${r4(p.lon)}`);

async function kpForecast() {
  const json = await getJson('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json');
  if (!Array.isArray(json)) return [];
  // NOAA har levert både tabell (første rad er overskrifter) og liste med objekter.
  const rows = Array.isArray(json[0]) ? json.slice(1).map((r) => ({ time: r[0], kp: +r[1] })) : json.map((r) => ({ time: r.time_tag, kp: +r.kp }));
  return rows.filter((r) => Number.isFinite(r.kp)).map((r) => ({ t: new Date(r.time.replace(' ', 'T') + (r.time.endsWith('Z') ? '' : 'Z')).toISOString(), kp: r.kp }));
}

async function snowNow(stationId) {
  if (!FROST || !stationId) return null;
  const auth = 'Basic ' + Buffer.from(FROST + ':').toString('base64');
  const json = await getJson(`https://frost.met.no/observations/v0.jsonld?sources=${stationId}&elements=surface_snow_thickness&referencetime=latest&maxage=P3D`, { Authorization: auth });
  const row = json?.data?.[0];
  const v = row?.observations?.[0]?.value;
  return typeof v === 'number' ? { cm: Math.max(0, v), time: row.referenceTime, station: stationId } : null;
}

const out = { generated: new Date().toISOString(), sample: false, kp: await kpForecast(), places: {}, aurora: {} };

for (const p of places) {
  const key = slug(p.name);
  const st = history?.places?.[key]?.stations?.[0];
  out.places[key] = { forecast: compact(await forecast(p)), snowNow: await snowNow(st?.id) };
  if (out.places[key].snowNow && st) out.places[key].snowNow.stationName = st.name;
  await sleep(150);
}
for (const p of aurora) {
  out.aurora[slug(p.name)] = { forecast: compact(await forecast(p)).slice(0, 48) };
  await sleep(150);
}

writeJson('data/live.json', out);
console.log(`Lagret data/live.json (${places.length} steder, ${aurora.length} nordlyssteder, ${out.kp.length} Kp-verdier)`);
