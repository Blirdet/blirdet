// Henter snødybde fra MET sitt Frost-API for skisesongen (1. desember – 30. april), 30 sesonger.
// Gir uke for uke, vinterferien (uke 8 og 9) og påskeuka for hvert sted.
//   FROST_CLIENT_ID=din-id node scripts/fetch-ski.mjs [antall steder for test]
// Resultat: data/ski.json. Kjøres én gang, og deretter hver mai når sesongen er over.
import { readJson, writeJson, slug, distKm, sleep } from './lib.mjs';

const CLIENT_ID = process.env.FROST_CLIENT_ID;
if (!CLIENT_ID) { console.error('Mangler FROST_CLIENT_ID.'); process.exit(1); }
const limit = Number(process.argv[2]) || Infinity;
const places = readJson('data/places.json').slice(0, limit);
const AUTH = 'Basic ' + Buffer.from(CLIENT_ID + ':').toString('base64');
const BASE = 'https://frost.met.no';
const now = new Date();
// Sesongen navngis etter året den slutter (2026 = desember 2025 – april 2026). Siste hele sesong:
const TO = now.getUTCMonth() >= 4 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
const FROM = TO - 29;
const WEEKS = 22; // 1. desember + 22 uker ≈ slutten av april

async function frost(path) {
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try { res = await fetch(BASE + path, { headers: { Authorization: AUTH }, signal: AbortSignal.timeout(60000) }); }
    catch (e) { await sleep(3000 * (attempt + 1)); continue; }
    if (res.status === 404 || res.status === 412) return { data: [] };
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) { await sleep(3000 * (attempt + 1)); continue; }
    throw new Error(`Frost ${res.status}: ${await res.text()}`);
  }
  throw new Error('Frost svarte ikke etter fire forsøk: ' + path);
}

async function nearbyStations(p) {
  const q = `/sources/v0.jsonld?types=SensorSystem&geometry=nearest(POINT(${p.lon} ${p.lat}))&nearestmaxcount=12&fields=id,name,masl,geometry`;
  let json;
  try { json = await frost(q + '&elements=surface_snow_thickness'); } catch { json = await frost(q); }
  if (!json.data?.length) json = await frost(q);
  return (json.data || [])
    .map((s) => ({ id: s.id, name: s.name, masl: s.masl, km: Math.round(distKm(p, { lat: s.geometry.coordinates[1], lon: s.geometry.coordinates[0] })) }))
    .filter((s) => s.km <= 35)
    .sort((a, b) => a.km - b.km)
    .slice(0, 6);
}

// Påskedag (gregoriansk), UTC-dato.
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day);
}
// Mandag i ISO-uke w.
function isoWeekMonday(y, w) { const jan4 = Date.UTC(y, 0, 4); const dow = (new Date(jan4).getUTCDay() + 6) % 7; return jan4 - dow * 86400000 + (w - 1) * 7 * 86400000; }
const DAY = 86400000;
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

async function seasonsFor(stations) {
  const ids = stations.map((s) => s.id).join(',');
  const order = new Map(stations.map((s, i) => [s.id, i]));
  // dag (ms) -> [rang, cm]: nærmeste stasjon med måling vinner
  const days = new Map();
  for (let s = FROM; s <= TO; s += 5) {
    const n = Math.min(5, TO - s + 1);
    const ref = `R${n}/${s - 1}-12-01T00:00:00Z/${s}-04-30T23:59:59Z/P1Y`;
    const json = await frost(`/observations/v0.jsonld?sources=${ids}&elements=surface_snow_thickness&referencetime=${encodeURIComponent(ref)}&timeresolutions=P1D&fields=sourceId,referenceTime,value`);
    for (const row of json.data || []) {
      const id = row.sourceId.split(':')[0];
      const v = row.observations?.[0]?.value;
      if (typeof v !== 'number') continue;
      const t = Date.UTC(+row.referenceTime.slice(0, 4), +row.referenceTime.slice(5, 7) - 1, +row.referenceTime.slice(8, 10));
      const r = order.get(id) ?? 99;
      const cur = days.get(t);
      if (!cur || r < cur[0]) days.set(t, [r, Math.max(0, Math.round(v))]);
    }
    await sleep(300);
  }
  const used = new Set();
  const span = (a, b) => { const xs = []; for (let t = a; t <= b; t += DAY) { const d = days.get(t); if (d) { xs.push(d[1]); used.add(d[0]); } } return xs; };
  const seasons = [];
  for (let s = FROM; s <= TO; s++) {
    const start = Date.UTC(s - 1, 11, 1);
    const w = [];
    let have = 0;
    for (let k = 0; k < WEEKS; k++) {
      const xs = span(start + k * 7 * DAY, start + (k * 7 + 6) * DAY);
      const v = xs.length >= 3 ? median(xs) : null;
      if (v !== null) have++;
      w.push(v);
    }
    if (have < 12) continue; // for lite data den sesongen
    const vfx = span(isoWeekMonday(s, 8), isoWeekMonday(s, 9) + 6 * DAY);
    const e = easter(s);
    const pax = span(e - 7 * DAY, e + DAY);
    seasons.push({ s, w, vf: vfx.length >= 5 ? median(vfx) : null, pa: pax.length >= 4 ? median(pax) : null, easter: new Date(e).toISOString().slice(0, 10) });
  }
  return { seasons, used: stations.filter((_, i) => used.has(i)) };
}

const out = { generated: new Date().toISOString(), sample: false, from: FROM, to: TO, weeks: WEEKS, minCm: 20, places: {} };
for (const p of places) {
  const key = slug(p.name);
  process.stdout.write(`${p.name} … `);
  const stations = await nearbyStations(p);
  if (!stations.length) { console.log('ingen stasjon'); continue; }
  const { seasons, used } = await seasonsFor(stations);
  if (seasons.length) out.places[key] = { stations: used, seasons };
  console.log(`${seasons.length} sesonger`);
  await sleep(200);
}
writeJson('data/ski.json', out);
console.log('Lagret data/ski.json');
