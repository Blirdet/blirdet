// Henter snødybde julaften fra MET sitt Frost-API for hvert sted og regner ut historisk sjanse for hvit jul.
// Kjøres én gang (og deretter én gang i året etter jul):
//   FROST_CLIENT_ID=din-id node scripts/fetch-history.mjs
// Resultat: data/history.json
import { readJson, writeJson, slug, distKm, sleep } from './lib.mjs';

const CLIENT_ID = process.env.FROST_CLIENT_ID;
if (!CLIENT_ID) {
  console.error('Mangler FROST_CLIENT_ID. Registrer deg gratis på https://frost.met.no/auth/requestCredentials.html');
  process.exit(1);
}
const cfg = readJson('config.json');
const places = readJson('data/places.json');
const AUTH = 'Basic ' + Buffer.from(CLIENT_ID + ':').toString('base64');
const BASE = 'https://frost.met.no';

async function frost(path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(BASE + path, { headers: { Authorization: AUTH } });
    if (res.status === 404 || res.status === 412) return { data: [] }; // ingen data for perioden
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
    throw new Error(`Frost ${res.status}: ${await res.text()}`);
  }
  throw new Error('Frost svarte ikke etter tre forsøk: ' + path);
}

// Nærmeste stasjoner som har målt snødybde.
async function nearbyStations(p) {
  const q = `/sources/v0.jsonld?types=SensorSystem&geometry=nearest(POINT(${p.lon} ${p.lat}))&nearestmaxcount=12&fields=id,name,masl,geometry`;
  let json;
  try { json = await frost(q + '&elements=surface_snow_thickness'); }
  catch { json = await frost(q); } // eldre API-versjoner godtar ikke elements-filteret
  if (!json.data?.length) json = await frost(q);
  return (json.data || [])
    .map((s) => ({ id: s.id, name: s.name, masl: s.masl, km: Math.round(distKm(p, { lat: s.geometry.coordinates[1], lon: s.geometry.coordinates[0] })) }))
    .filter((s) => s.km <= 35)
    .sort((a, b) => a.km - b.km);
}

async function snowOnChristmasEve(stations, year) {
  const ids = stations.map((s) => s.id).join(',');
  const q = `/observations/v0.jsonld?sources=${ids}&elements=surface_snow_thickness&referencetime=${year}-12-24T00:00:00Z/${year}-12-24T23:59:59Z`;
  const json = await frost(q);
  const bySource = new Map();
  for (const row of json.data || []) {
    const id = row.sourceId.split(':')[0];
    const v = row.observations?.[0]?.value;
    if (typeof v === 'number' && !bySource.has(id)) bySource.set(id, Math.max(0, v));
  }
  // Bruk nærmeste stasjon som har en måling det året.
  for (const s of stations) if (bySource.has(s.id)) return { cm: bySource.get(s.id), station: s.id };
  return null;
}

const out = { generated: new Date().toISOString(), sample: false, minCm: cfg.whiteChristmasMinCm, from: cfg.historyFromYear, to: cfg.historyToYear, places: {} };

for (const p of places) {
  const key = slug(p.name);
  process.stdout.write(`${p.name} … `);
  const stations = await nearbyStations(p);
  if (!stations.length) { console.log('ingen stasjon innen 35 km, hopper over'); continue; }
  const years = [];
  for (let y = cfg.historyFromYear; y <= cfg.historyToYear; y++) {
    const r = await snowOnChristmasEve(stations, y);
    if (r) years.push({ year: y, cm: r.cm, station: r.station });
    await sleep(120);
  }
  const used = [...new Set(years.map((y) => y.station))];
  out.places[key] = {
    stations: stations.filter((s) => used.includes(s.id)),
    years: years.map(({ year, cm }) => ({ year, cm })),
  };
  console.log(`${years.length} år med målinger`);
}

writeJson('data/history.json', out);
console.log('Lagret data/history.json');
