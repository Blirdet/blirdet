// Henter været ved midnatt nyttårsaften fra MET sitt Frost-API for hvert sted:
// vind, nedbør og temperatur kl. 23–01 norsk tid, hvert år i perioden.
// Kjøres én gang, og deretter én gang i året etter nyttår:
//   FROST_CLIENT_ID=din-id node scripts/fetch-nyttar.mjs [antall steder for test]
// Resultat: data/nyttar.json
import { readJson, writeJson, slug, distKm, sleep } from './lib.mjs';

const CLIENT_ID = process.env.FROST_CLIENT_ID;
if (!CLIENT_ID) {
  console.error('Mangler FROST_CLIENT_ID.');
  process.exit(1);
}
const cfg = readJson('config.json');
const limit = Number(process.argv[2]) || Infinity;
const places = readJson('data/places.json').slice(0, limit);
const AUTH = 'Basic ' + Buffer.from(CLIENT_ID + ':').toString('base64');
const BASE = 'https://frost.met.no';
// Siste nyttårsaften med fasit: 31. desember året før inneværende januar, ellers i fjor.
const now = new Date();
const TO = now.getUTCFullYear() - 1;
const FROM = TO - 29;
const WIND_LIMIT = 8; // m/s ved midnatt: over dette blåser raketter og røyk av gårde
const PRECIP_LIMIT = 0.2; // mm i timene rundt midnatt

async function frost(path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(BASE + path, { headers: { Authorization: AUTH } });
    if (res.status === 404 || res.status === 412) return { data: [] };
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
    throw new Error(`Frost ${res.status}: ${await res.text()}`);
  }
  throw new Error('Frost svarte ikke etter tre forsøk: ' + path);
}

async function nearbyStations(p) {
  const q = `/sources/v0.jsonld?types=SensorSystem&geometry=nearest(POINT(${p.lon} ${p.lat}))&nearestmaxcount=20&fields=id,name,masl,geometry`;
  let json;
  try { json = await frost(q + '&elements=wind_speed'); } catch { json = await frost(q); }
  if (!json.data?.length) json = await frost(q);
  return (json.data || [])
    .map((s) => ({ id: s.id, name: s.name, masl: s.masl, km: Math.round(distKm(p, { lat: s.geometry.coordinates[1], lon: s.geometry.coordinates[0] })) }))
    .filter((s) => s.km <= 35)
    .sort((a, b) => a.km - b.km)
    .slice(0, 12);
}

// Alle år i én spørring: et gjentatt tidsrom fra kl. 22 til 23.30 UTC (23–00.30 norsk tid) hvert 31. desember.
async function newYearsNights(stations) {
  const ids = stations.map((s) => s.id).join(',');
  const elements = encodeURIComponent('wind_speed,sum(precipitation_amount PT1H),air_temperature');
  const ref = `R${TO - FROM + 1}/${FROM}-12-31T22:00:00Z/${FROM}-12-31T23:30:00Z/P1Y`;
  const json = await frost(`/observations/v0.jsonld?sources=${ids}&elements=${elements}&referencetime=${ref}&timeresolutions=PT1H&timeoffsets=PT0H`);
  // år -> stasjon -> verdier
  const byYear = new Map();
  for (const row of json.data || []) {
    const id = row.sourceId.split(':')[0];
    const year = Number(row.referenceTime.slice(0, 4));
    const hour = Number(row.referenceTime.slice(11, 13));
    if (!byYear.has(year)) byYear.set(year, new Map());
    const st = byYear.get(year);
    if (!st.has(id)) st.set(id, { precip: {}, wind: {}, temp: {} });
    const v = st.get(id);
    for (const o of row.observations || []) {
      if (typeof o.value !== 'number') continue;
      if (o.elementId === 'wind_speed' && v.wind[hour] === undefined) v.wind[hour] = o.value;
      else if (o.elementId.startsWith('sum(precipitation') && v.precip[hour] === undefined) v.precip[hour] = Math.max(0, o.value);
      else if (o.elementId === 'air_temperature' && v.temp[hour] === undefined) v.temp[hour] = o.value;
    }
  }
  const years = [];
  for (let y = FROM; y <= TO; y++) {
    const st = byYear.get(y);
    if (!st) continue;
    // Vind og nedbør kan komme fra hver sin stasjon: den nærmeste som har målt akkurat det.
    const w = stations.find((s) => st.get(s.id)?.wind[23] !== undefined);
    const pr = stations.find((s) => { const v = st.get(s.id); return v && v.precip[22] !== undefined && v.precip[23] !== undefined; });
    if (!w || !pr) continue;
    const tp = stations.find((s) => st.get(s.id)?.temp[23] !== undefined);
    const P = st.get(pr.id).precip;
    years.push({ year: y, wind: st.get(w.id).wind[23], precip: Math.round((P[22] + P[23]) * 10) / 10, temp: tp ? st.get(tp.id).temp[23] : null, stations: [w.id, pr.id] });
  }
  return years;
}

const out = { generated: now.toISOString(), sample: false, from: FROM, to: TO, windLimit: WIND_LIMIT, precipLimit: PRECIP_LIMIT, places: {} };

for (const p of places) {
  const key = slug(p.name);
  process.stdout.write(`${p.name} … `);
  const stations = await nearbyStations(p);
  if (!stations.length) { console.log('ingen stasjon innen 35 km'); continue; }
  const years = await newYearsNights(stations);
  const used = new Set(years.flatMap((y) => y.stations));
  out.places[key] = {
    stations: stations.filter((s) => used.has(s.id)),
    years: years.map(({ stations: _, ...rest }) => rest),
  };
  console.log(`${years.length} år`);
  await sleep(200);
}

writeJson('data/nyttar.json', out);
console.log('Lagret data/nyttar.json');
