// Henter skydekket om kvelden fra MET sitt Frost-API for nordlysstedene:
// skydekke (oktas) kl. 21–01 norsk tid hver dag i 30 år, fra nærmeste stasjon som måler skyer.
// Brukes til «Hvilken måned er best for nordlys?». Mørket regnes ut i build.mjs.
// Kjøres én gang, og deretter én gang i året (2. januar):
//   FROST_CLIENT_ID=din-id node scripts/fetch-nordlys-mnd.mjs [antall steder for test]
// Resultat: data/nordlys-mnd.json
import { readJson, writeJson, slug, distKm, sleep } from './lib.mjs';

const CLIENT_ID = process.env.FROST_CLIENT_ID;
if (!CLIENT_ID) {
  console.error('Mangler FROST_CLIENT_ID.');
  process.exit(1);
}
const limit = Number(process.argv[2]) || Infinity;
const AURORA_LAT = 62.5; // samme grense som i build.mjs
const aurora = readJson('data/aurora-places.json');
const places = [...aurora, ...readJson('data/places.json').filter((p) => p.lat >= AURORA_LAT && !aurora.some((a) => slug(a.name) === slug(p.name)))].slice(0, limit);
const AUTH = 'Basic ' + Buffer.from(CLIENT_ID + ':').toString('base64');
const BASE = 'https://frost.met.no';
const now = new Date();
const TO = now.getUTCFullYear() - 1; // siste hele år
const FROM = TO - 29;
const CLEAR_MAX = 3; // oktas: 0–3 av 8 = klart eller lettskyet
const MAX_KM = 60; // skyer måles på færre stasjoner enn snø, så vi leter litt lenger unna
const MONTHS = [8, 9, 10, 11, 12, 1, 2, 3, 4]; // august–april
const HOURS_UTC = [20, 21, 22, 23]; // omtrent 21–01 norsk tid (vintertid)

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

// Skystasjoner i nærheten, med tidsoppløsningen de faktisk har (fra availableTimeSeries).
// Vi bruker timesverdier der de finnes, ellers 30 eller 10 minutter. Stasjoner med bare minuttverdier hoppes over.
const RES_ORDER = ['PT1H', 'PT30M', 'PT20M', 'PT10M'];
async function cloudStations(p) {
  const q = `/sources/v0.jsonld?types=SensorSystem&elements=cloud_area_fraction&geometry=nearest(POINT(${p.lon} ${p.lat}))&nearestmaxcount=10&fields=id,name,masl,geometry`;
  const near = ((await frost(q)).data || [])
    .map((s) => ({ id: s.id, name: s.name, masl: s.masl, km: Math.round(distKm(p, { lat: s.geometry.coordinates[1], lon: s.geometry.coordinates[0] })) }))
    .filter((s) => s.km <= MAX_KM)
    .sort((a, b) => a.km - b.km);
  if (!near.length) return [];
  const ts = (await frost(`/observations/availableTimeSeries/v0.jsonld?sources=${near.map((s) => s.id).join(',')}&elements=cloud_area_fraction`)).data || [];
  const out = [];
  for (const s of near) {
    const mine = ts.filter((x) => x.sourceId.split(':')[0] === s.id);
    const res = RES_ORDER.find((r) => mine.some((x) => x.timeResolution === r));
    if (!res) continue;
    const ok = mine.filter((x) => x.timeResolution === res);
    const from = Math.min(...ok.map((x) => Number(x.validFrom.slice(0, 4))));
    const to = Math.max(...ok.map((x) => (x.validTo ? Number(x.validTo.slice(0, 4)) : TO)));
    if (to < FROM) continue;
    out.push({ ...s, res, from: Math.max(from, FROM), to: Math.min(to, TO) });
    if (out.length >= 3) break;
  }
  return out;
}

// Én stasjon og ett år per spørring. Bare hele timer kl. 20–23 UTC beholdes.
async function stationYear(s, y) {
  const q = (from, to) => frost(`/observations/v0.jsonld?sources=${s.id}&elements=cloud_area_fraction&timeresolutions=${s.res}&referencetime=${encodeURIComponent(`${from}/${to}`)}`);
  let rows = [];
  try {
    rows = (await q(`${y}-01-01T00:00:00Z`, `${y + 1}-01-01T00:00:00Z`)).data || [];
  } catch (e) {
    if (!String(e.message).includes('403')) throw e;
    for (const [a, b] of [[`${y}-01-01`, `${y}-07-01`], [`${y}-07-01`, `${y + 1}-01-01`]]) {
      try { rows.push(...((await q(`${a}T00:00:00Z`, `${b}T00:00:00Z`)).data || [])); } catch (e2) { if (!String(e2.message).includes('403')) throw e2; }
    }
  }
  const out = new Map(); // tidspunkt -> oktas
  for (const row of rows) {
    const hour = Number(row.referenceTime.slice(11, 13));
    if (!HOURS_UTC.includes(hour) || row.referenceTime.slice(14, 16) !== '00') continue;
    const o = (row.observations || []).find((x) => typeof x.value === 'number');
    if (!o || o.value < 0) continue; // negative verdier = kunne ikke observeres
    out.set(row.referenceTime.slice(0, 13), o.value);
  }
  return out;
}

const out = { generated: now.toISOString(), sample: false, from: FROM, to: TO, clearMax: CLEAR_MAX, hoursUtc: HOURS_UTC, places: {} };

for (const p of places) {
  const key = slug(p.name);
  process.stdout.write(`${p.name} … `);
  const stations = await cloudStations(p);
  if (!stations.length) { console.log(`ingen skystasjon innen ${MAX_KM} km`); continue; }
  console.log(stations.map((s) => `${s.id} ${s.km} km ${s.res} ${s.from}–${s.to}`).join(', '));
  // år-måned -> [klare, målinger]
  const ym = new Map();
  const used = new Map();
  for (let y = FROM; y <= TO; y++) {
    const per = [];
    for (const s of stations) per.push(s.from <= y && s.to >= y ? await stationYear(s, y) : new Map());
    const times = new Set(per.flatMap((m) => [...m.keys()]));
    for (const t of times) {
      const i = per.findIndex((m) => m.has(t)); // nærmeste stasjon som har målt akkurat da
      const v = per[i].get(t), k = t.slice(0, 7);
      if (!MONTHS.includes(Number(k.slice(5, 7)))) continue;
      if (!ym.has(k)) ym.set(k, [0, 0]);
      const c = ym.get(k);
      if (v <= CLEAR_MAX) c[0]++; // 9 = himmelen skjult (tåke) teller som ikke klart
      c[1]++;
      used.set(stations[i].id, (used.get(stations[i].id) || 0) + 1);
    }
    await sleep(100);
  }
  // Per måned: én rad per år med nok målinger (minst ti kvelder).
  const months = {};
  for (const m of MONTHS) {
    months[m] = [];
    for (let y = FROM; y <= TO; y++) {
      const c = ym.get(`${y}-${String(m).padStart(2, '0')}`);
      if (c && c[1] >= 40) months[m].push({ y, clear: c[0], n: c[1] });
    }
  }
  const CORE = [9, 10, 11, 12, 1, 2, 3];
  const nYears = Math.min(...CORE.map((m) => months[m].length));
  if (nYears < 10) { console.log(`  for få år med skymålinger: ${MONTHS.map((m) => `${m}:${months[m].length}`).join(' ')}`); continue; }
  for (const m of MONTHS) if (months[m].length < 10) delete months[m];
  const top = [...used.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => stations.find((s) => s.id === id)).map(({ id, name, masl, km }) => ({ id, name, masl, km }));
  out.places[key] = { stations: top, months };
  console.log(`  ${nYears}–${Math.max(...Object.values(months).map((x) => x.length))} år per måned, ${top[0].name}`);
  await sleep(200);
}

writeJson('data/nordlys-mnd.json', out);
console.log('Lagret data/nordlys-mnd.json');
