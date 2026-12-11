// Henter skydekket om kvelden for nordlysstedene fra Open-Meteo sitt historiske API (ERA5 fra Copernicus):
// skydekke i prosent kl. 21–00 norsk tid hver dag i 30 år, for rutenettpunktet nærmest hvert sted.
// MET har for få lange skymålinger i nord, derfor ERA5. Ingen nøkkel trengs.
// Brukes til «Hvilken måned er best for nordlys?». Mørket regnes ut i build.mjs.
// Kjøres én gang, og deretter én gang i året (2. januar):
//   node scripts/fetch-nordlys-mnd.mjs [antall steder for test]
// Resultat: data/nordlys-mnd.json
import { readJson, writeJson, slug, sleep } from './lib.mjs';

const limit = Number(process.argv[2]) || Infinity;
const AURORA_LAT = 62.5; // samme grense som i build.mjs
const aurora = readJson('data/aurora-places.json');
const places = [...aurora, ...readJson('data/places.json').filter((p) => p.lat >= AURORA_LAT && !aurora.some((a) => slug(a.name) === slug(p.name)))].slice(0, limit);
const now = new Date();
const TO = now.getUTCFullYear() - 1; // siste hele år
const FROM = TO - 29;
const CLEAR_MAX = 37.5; // prosent skydekke: høyst 3 av 8 åttendedeler = klart eller lettskyet
const MONTHS = [8, 9, 10, 11, 12, 1, 2, 3, 4]; // august–april
const HOURS = [21, 22, 23, 0]; // norsk tid

async function archive(p, from, to) {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${p.lat}&longitude=${p.lon}&start_date=${from}&end_date=${to}&hourly=cloud_cover&models=era5&timezone=Europe%2FOslo`;
  let last;
  for (let attempt = 0; attempt < 6; attempt++) {
    let res;
    try { res = await fetch(url, { signal: AbortSignal.timeout(90000) }); } catch (e) { last = e; await sleep(15000 * (attempt + 1)); continue; } // nettfeil: prøv igjen
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) { last = new Error(`Open-Meteo ${res.status}`); await sleep(15000 * (attempt + 1)); continue; }
    throw new Error(`Open-Meteo ${res.status}: ${await res.text()}`);
  }
  throw new Error(`Open-Meteo svarte ikke etter seks forsøk (${last?.cause?.code || last?.message}): ${url}`);
}

const out = { generated: now.toISOString(), sample: false, source: 'era5', from: FROM, to: TO, clearMax: CLEAR_MAX, hours: HOURS, places: {} };

for (const p of places) {
  const key = slug(p.name);
  process.stdout.write(`${p.name} … `);
  const ym = new Map(); // år-måned -> [klare, timer]
  let grid = null;
  for (let y0 = FROM; y0 <= TO; y0 += 10) {
    const json = await archive(p, `${y0}-01-01`, `${Math.min(TO, y0 + 9)}-12-31`);
    grid = grid || { lat: json.latitude, lon: json.longitude };
    const t = json.hourly?.time || [], c = json.hourly?.cloud_cover || [];
    for (let i = 0; i < t.length; i++) {
      if (typeof c[i] !== 'number' || !HOURS.includes(Number(t[i].slice(11, 13)))) continue;
      const k = t[i].slice(0, 7);
      if (!MONTHS.includes(Number(k.slice(5, 7)))) continue;
      if (!ym.has(k)) ym.set(k, [0, 0]);
      const v = ym.get(k);
      if (c[i] <= CLEAR_MAX) v[0]++;
      v[1]++;
    }
    await sleep(1500);
  }
  const months = {};
  for (const m of MONTHS) {
    months[m] = [];
    for (let y = FROM; y <= TO; y++) {
      const v = ym.get(`${y}-${String(m).padStart(2, '0')}`);
      if (v && v[1] >= 40) months[m].push({ y, clear: v[0], n: v[1] });
    }
  }
  out.places[key] = { grid, months };
  console.log(`${Math.min(...MONTHS.map((m) => months[m].length))} år, rutenettpunkt ${grid?.lat}, ${grid?.lon}`);
}

writeJson('data/nordlys-mnd.json', out);
console.log('Lagret data/nordlys-mnd.json');
