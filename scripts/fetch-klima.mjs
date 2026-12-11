// Felles henting av klimadata fra MET sitt Frost-API for alle steder, 30 hele år:
// døgnmiddel, minimums- og maksimumstemperatur, døgnnedbør og snødybde.
// Hvert element hentes fra de nærmeste stasjonene (innen 35 km) som måler det. Nærmeste stasjon med måling vinner hver dag.
// Utregningen per år står i klima-lib.mjs og brukes av alle klimaspørsmålene i build.mjs.
//   FROST_CLIENT_ID=din-id node scripts/fetch-klima.mjs [antall steder for test]
// Resultat: data/klima.json. Kjøres én gang, og deretter hver 2. januar.
import { readJson, writeJson, slug, distKm, sleep } from './lib.mjs';
import { DEF, dayIndex, deriveYear } from './klima-lib.mjs';

const CLIENT_ID = process.env.FROST_CLIENT_ID;
if (!CLIENT_ID) { console.error('Mangler FROST_CLIENT_ID.'); process.exit(1); }
const limit = Number(process.argv[2]) || Infinity;
const places = readJson('data/places.json').slice(0, limit);
const AUTH = 'Basic ' + Buffer.from(CLIENT_ID + ':').toString('base64');
const BASE = 'https://frost.met.no';
const now = new Date();
const TO = now.getUTCFullYear() - 1; // siste hele år
const FROM = TO - 29;
const MAX_KM = 35;
const CHUNK = 10; // år per spørring: 8 stasjoner × 3650 dager holder seg under grensen på 100 000 målinger

// Element i Frost, og hvilken tidsforskyvning vi foretrekker når det finnes flere (klimadøgnet).
const ELEMENTS = {
  tg: { id: 'mean(air_temperature P1D)', offsets: ['PT0H', 'PT6H'] },
  tn: { id: 'min(air_temperature P1D)', offsets: ['PT18H', 'PT6H', 'PT0H'] },
  tx: { id: 'max(air_temperature P1D)', offsets: ['PT18H', 'PT6H', 'PT0H'] },
  rr: { id: 'sum(precipitation_amount P1D)', offsets: ['PT6H', 'PT18H', 'PT0H'] },
  sd: { id: 'surface_snow_thickness', offsets: ['PT6H', 'PT0H'] },
};

async function frost(path) {
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try { res = await fetch(BASE + path, { headers: { Authorization: AUTH }, signal: AbortSignal.timeout(90000) }); }
    catch (e) { await sleep(3000 * (attempt + 1)); continue; }
    if (res.status === 404 || res.status === 412) return { data: [] };
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) { await sleep(3000 * (attempt + 1)); continue; }
    throw new Error(`Frost ${res.status}: ${(await res.text()).slice(0, 400)}`);
  }
  throw new Error('Frost svarte ikke etter fire forsøk: ' + path);
}

async function stationsFor(p, el) {
  const q = `/sources/v0.jsonld?types=SensorSystem&elements=${encodeURIComponent(el.id)}&validtime=${FROM}-01-01/${TO}-12-31&geometry=nearest(POINT(${p.lon} ${p.lat}))&nearestmaxcount=12&fields=id,name,masl,geometry`;
  let json;
  try { json = await frost(q); } catch { json = await frost(q.replace(/&validtime=[^&]+/, '')); }
  return (json.data || [])
    .filter((s) => s.geometry?.coordinates)
    .map((s) => ({ id: s.id, name: s.name, masl: s.masl, km: Math.round(distKm(p, { lat: s.geometry.coordinates[1], lon: s.geometry.coordinates[0] })) }))
    .filter((s) => s.km <= MAX_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, 8);
}

// Henter ett element for stasjonene, og gir år -> tabell med 365 verdier.
// Stasjoner som har målt minst halve perioden går foran, i rekkefølge etter avstand. Korte serier fyller bare hull.
async function series(key, stations, fyrLast = false) {
  const el = ELEMENTS[key];
  const ids = stations.map((s) => s.id).join(',');
  const per = new Map(stations.map((s) => [s.id, new Map()])); // stasjon -> 'yyyy-mm-dd' -> verdi
  for (let a = FROM; a <= TO; a += CHUNK) {
    const b = Math.min(TO, a + CHUNK - 1);
    const ref = `${a}-01-01T00:00:00Z/${b + 1}-01-01T00:00:00Z`;
    const path = `/observations/v0.jsonld?sources=${ids}&elements=${encodeURIComponent(el.id)}&referencetime=${encodeURIComponent(ref)}&timeresolutions=P1D`;
    let json;
    try { json = await frost(path); }
    catch (e) {
      // For mange målinger: del opp i år.
      if (!/403|too many|100000/i.test(e.message)) throw e;
      json = { data: [] };
      for (let y = a; y <= b; y++) json.data.push(...((await frost(path.replace(encodeURIComponent(ref), encodeURIComponent(`${y}-01-01T00:00:00Z/${y + 1}-01-01T00:00:00Z`)))).data || []));
    }
    for (const row of json.data || []) {
      const id = row.sourceId.split(':')[0];
      const obs = (row.observations || []).filter((o) => typeof o.value === 'number');
      if (!obs.length || !per.has(id)) continue;
      const o = el.offsets.map((off) => obs.find((x) => x.timeOffset === off)).find(Boolean) || obs[0];
      let v = o.value;
      if (key === 'sd' || key === 'rr') v = Math.max(0, v); // -1 betyr bar bakke eller ingen nedbør
      const d = row.referenceTime.slice(0, 10);
      if (!per.get(id).has(d)) per.get(id).set(d, v);
    }
    await sleep(250);
  }
  const span = (TO - FROM + 1) * 365;
  const long = (s) => per.get(s.id).size >= span / 2;
  const fyr = (s) => (fyrLast && /\bFYR\b/i.test(s.name || '') ? 1 : 0);
  // Fyr ute i havet er for milde om høsten og for kalde om sommeren, så for temperatur kommer de sist.
  const order = [...stations].sort((x, y) => (long(y) - long(x)) || (fyr(x) - fyr(y)) || x.km - y.km);
  const years = new Map(), used = new Set();
  for (const s of order) {
    for (const [d, v] of per.get(s.id)) {
      const y = +d.slice(0, 4), i = dayIndex(y, +d.slice(5, 7), +d.slice(8, 10));
      if (i === null || y < FROM || y > TO) continue;
      if (!years.has(y)) years.set(y, new Array(365).fill(null));
      const arr = years.get(y);
      if (arr[i] === null) { arr[i] = v; used.add(s.id); }
    }
  }
  return { years, used: order.filter((s) => used.has(s.id)).slice(0, 3) };
}

const out = { generated: now.toISOString(), sample: false, from: FROM, to: TO, def: DEF, places: {} };
for (const p of places) {
  const key = slug(p.name);
  console.log(`${p.name}`);
  const per = {}, stations = {};
  // Høyden til nærmeste nedbørstasjon brukes som stedets høyde. Temperatur fra stasjoner mer enn 250 m høyere eller lavere hopper vi over.
  const ref = (await stationsFor(p, ELEMENTS.rr)).find((s) => Number.isFinite(s.masl))?.masl;
  for (const k of Object.keys(ELEMENTS)) {
    const temp = ['tg', 'tn', 'tx'].includes(k);
    let st = await stationsFor(p, ELEMENTS[k]);
    if (temp && Number.isFinite(ref)) st = st.filter((s) => !Number.isFinite(s.masl) || Math.abs(s.masl - ref) <= 250);
    if (!st.length) { console.log(`  ${k}: ingen stasjon innen ${MAX_KM} km`); per[k] = new Map(); continue; }
    const { years, used } = await series(k, st, temp);
    per[k] = years; stations[k] = used;
    console.log(`  ${k}: ${years.size} år fra ${used.map((s) => `${s.id} (${s.km} km)`).join(', ') || '–'}`);
  }
  const empty = () => new Array(365).fill(null);
  const years = [];
  for (let y = FROM; y <= TO; y++) {
    const s = Object.fromEntries(Object.keys(ELEMENTS).map((k) => [k, per[k].get(y) || empty()]));
    const r = deriveYear(y, s);
    if (Object.keys(r).length > 1) years.push(r);
  }
  if (years.length) out.places[key] = { stations, years };
  await sleep(200);
}
writeJson('data/klima.json', out);
console.log(`Lagret data/klima.json med ${Object.keys(out.places).length} steder`);
