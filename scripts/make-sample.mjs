// Lager EKSEMPELDATA slik at sidene kan bygges og vises før ekte data er hentet.
// Tallene er oppdiktet og skal aldri publiseres som ekte. Byggeskriptet merker sidene tydelig når de brukes.
import { readJson, writeJson, slug } from './lib.mjs';
import { deriveYear, DEF } from './klima-lib.mjs';

const cfg = readJson('config.json');
const places = readJson('data/places.json');
const aurora = readJson('data/aurora-places.json');

let seed = 20261205;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const now = new Date(Date.UTC(2026, 11, 5, 14, 0, 0));

const history = { generated: now.toISOString(), sample: true, minCm: cfg.whiteChristmasMinCm, from: cfg.historyFromYear, to: cfg.historyToYear, places: {} };
for (const p of places) {
  const coastal = p.lon < 7.5 || ['Stavanger', 'Sandnes', 'Haugesund', 'Kristiansand', 'Arendal', 'Larvik', 'Bodø', 'Ålesund', 'Kristiansund'].includes(p.name);
  const mountain = ['Geilo', 'Hemsedal', 'Røros', 'Oppdal', 'Trysil', 'Rjukan', 'Lillehammer', 'Karasjok'].includes(p.name);
  const base = clamp(0.3 + (p.lat - 58) * 0.06 - (coastal ? 0.25 : 0) + (mountain ? 0.35 : 0) + (rnd() - 0.5) * 0.1, 0.08, 0.98);
  const years = [];
  for (let y = cfg.historyFromYear; y <= cfg.historyToYear; y++) {
    const white = rnd() < base;
    years.push({ year: y, cm: white ? Math.round(2 + rnd() * (mountain ? 80 : 45)) : 0 });
  }
  history.places[slug(p.name)] = { stations: [{ id: 'SN00000', name: `${p.name} (eksempelstasjon)`, masl: 0, km: 3 }], years };
}

function fakeForecast(p, steps) {
  const out = [];
  let cloud = rnd() * 100;
  for (let i = 0; i < steps; i++) {
    const hourly = i < 48;
    const t = new Date(now.getTime() + (hourly ? i : 48 + (i - 48) * 6) * 3600000);
    cloud = clamp(cloud + (rnd() - 0.5) * 35, 0, 100);
    const temp = Math.round((4 - (p.lat - 58) * 0.9 + Math.sin(i / 9) * 3 + (rnd() - 0.5) * 2) * 10) / 10;
    const precip = cloud > 75 && rnd() > 0.5 ? Math.round(rnd() * (hourly ? 1.5 : 6) * 10) / 10 : 0;
    out.push({ t: t.toISOString(), temp, cloud: Math.round(cloud), wind: Math.round(rnd() * 90) / 10, precip, hours: hourly ? 1 : 6, symbol: precip ? (temp <= 0.5 ? 'snow' : 'rain') : cloud > 60 ? 'cloudy' : 'clearsky_night' });
  }
  return out;
}

const live = { generated: now.toISOString(), sample: true, kp: [], places: {}, aurora: {} };
for (let i = 0; i < 24; i++) live.kp.push({ t: new Date(Date.UTC(2026, 11, 5, 0, 0) + i * 3 * 3600000).toISOString(), kp: Math.round((1.5 + rnd() * 3 + (i > 4 && i < 9 ? 1.2 : 0)) * 100) / 100 });
for (const p of places) {
  const snowing = p.lat > 62 || ['Geilo', 'Hemsedal', 'Trysil', 'Rjukan', 'Lillehammer', 'Hamar', 'Gjøvik', 'Elverum'].includes(p.name);
  live.places[slug(p.name)] = {
    forecast: fakeForecast(p, 82),
    snowNow: { cm: snowing ? Math.round(5 + rnd() * 50) : Math.round(rnd() * 3), time: now.toISOString(), station: 'SN00000', stationName: `${p.name} (eksempelstasjon)` },
  };
}
for (const p of aurora) live.aurora[slug(p.name)] = { forecast: fakeForecast(p, 48) };

const nyttar = { generated: now.toISOString(), sample: true, from: cfg.historyFromYear, to: cfg.historyToYear, windLimit: 8, precipLimit: 0.2, places: {} };
for (const p of places) {
  const coastal = p.lon < 7.5;
  const years = [];
  for (let y = cfg.historyFromYear; y <= cfg.historyToYear; y++) {
    if (rnd() < 0.1) continue;
    const wet = rnd() < (coastal ? 0.45 : 0.25);
    years.push({ year: y, wind: Math.round(rnd() * (coastal ? 14 : 8) * 10) / 10, precip: wet ? Math.round(rnd() * 30) / 10 + 0.2 : 0, temp: Math.round((2 - (p.lat - 58) * 1.2 + (rnd() - 0.5) * 12) * 10) / 10 });
  }
  nyttar.places[slug(p.name)] = { stations: [{ id: 'SN00000', name: `${p.name} (eksempelstasjon)`, masl: 0, km: 3 }], years };
}
writeJson('data/sample/nyttar.json', nyttar);
const skiS = { generated: now.toISOString(), sample: true, from: cfg.historyFromYear + 1, to: cfg.historyToYear + 1, weeks: 22, minCm: 20, places: {} };
for (const p of places) {
  const cold = Math.max(0, (p.lat - 58) * 6 + (p.lon > 9 && p.lon < 13 ? 10 : 0));
  const seasons = [];
  for (let y = skiS.from; y <= skiS.to; y++) {
    if (rnd() < 0.08) continue;
    const peak = cold * (0.4 + rnd() * 1.2);
    const w = Array.from({ length: 22 }, (_, k) => { const f = Math.sin(Math.PI * Math.min(1, Math.max(0, (k + 1) / 20))); const v = Math.round(peak * f + (rnd() - 0.5) * 10); return rnd() < 0.03 ? null : Math.max(0, v); });
    seasons.push({ s: y, w, vf: w[11], pa: w[17], easter: `${y}-04-0${1 + Math.floor(rnd() * 8)}` });
  }
  skiS.places[slug(p.name)] = { stations: [{ id: 'SN00000', name: `${p.name} (eksempelstasjon)`, masl: 50, km: 3 }], seasons };
}
writeJson('data/sample/ski.json', skiS);
// Nordlys per måned: andel klare kvelder. Kysten er skyete, innlandet klarere, og februar–mars klarest.
const nlm = { generated: now.toISOString(), sample: true, from: cfg.historyFromYear, to: cfg.historyToYear, clearMax: 3, hoursUtc: [20, 21, 22, 23], places: {} };
const monthClear = { 8: 0.3, 9: 0.3, 10: 0.26, 11: 0.27, 12: 0.28, 1: 0.32, 2: 0.37, 3: 0.4, 4: 0.36 };
const inland = ['Alta', 'Karasjok', 'Røros', 'Oppdal', 'Kirkenes', 'Lyngen'];
for (const p of [...aurora, ...places.filter((x) => x.lat >= 62.5 && !aurora.some((a) => a.name === x.name))]) {
  const base = (inland.includes(p.name) ? 0.12 : 0) - (p.lon < 16 ? 0.05 : 0) + (rnd() - 0.5) * 0.06;
  const months = {};
  for (const m of Object.keys(monthClear)) {
    months[m] = [];
    for (let y = nlm.from; y <= nlm.to; y++) {
      if (rnd() < 0.05) continue;
      const n = 110 + Math.floor(rnd() * 14);
      months[m].push({ y, clear: Math.round(n * clamp(monthClear[m] + base + (rnd() - 0.5) * 0.25, 0.03, 0.9)), n });
    }
  }
  nlm.places[slug(p.name)] = { stations: [{ id: 'SN00000', name: `${p.name} (eksempelstasjon)`, masl: 10, km: 4 }], months };
}
writeJson('data/sample/nordlys-mnd.json', nlm);
// Klimadata (eksempel): oppdiktede døgnverdier, regnet om med samme utregning som de ekte dataene.
const klimaS = { generated: now.toISOString(), sample: true, from: cfg.historyFromYear, to: cfg.historyToYear, def: DEF, places: {} };
for (const p of places) {
  const coastal = p.lon < 7.5 || ['Stavanger', 'Sandnes', 'Haugesund', 'Kristiansand', 'Arendal', 'Larvik', 'Bodø', 'Ålesund', 'Kristiansund', 'Tromsø'].includes(p.name);
  const mountain = ['Geilo', 'Hemsedal', 'Røros', 'Oppdal', 'Trysil', 'Rjukan', 'Lillehammer', 'Karasjok'].includes(p.name);
  const mean = 7.5 - (p.lat - 58) * 0.55 - (mountain ? 3 : 0) + (coastal ? 0.8 : 0);
  const amp = coastal ? 7 : 10.5;
  const wet = coastal ? 0.55 : 0.4;
  const years = [];
  for (let y = cfg.historyFromYear; y <= cfg.historyToYear; y++) {
    const s = { tg: [], tn: [], tx: [], rr: [], sd: [] };
    let a = 0, snow = 0;
    const shift = (rnd() - 0.5) * 3;
    for (let i = 0; i < 365; i++) {
      a = a * 0.8 + (rnd() - 0.5) * 4;
      const tg = mean + shift - amp * Math.cos((2 * Math.PI * (i - 18)) / 365) + a;
      const rr = rnd() < wet ? Math.round(rnd() * rnd() * 18 * 10) / 10 : 0;
      if (tg < 0.5) snow += rr; else snow = Math.max(0, snow - tg * 1.5);
      s.tg.push(Math.round(tg * 10) / 10);
      s.tn.push(Math.round((tg - 3 - rnd() * 3) * 10) / 10);
      s.tx.push(Math.round((tg + 3 + rnd() * 4 + (i > 120 && i < 240 ? 2 : 0)) * 10) / 10);
      s.rr.push(rr);
      s.sd.push(Math.round(snow));
    }
    years.push(deriveYear(y, s));
  }
  klimaS.places[slug(p.name)] = { stations: { tg: [{ id: 'SN00000', name: `${p.name} (eksempelstasjon)`, masl: 50, km: 3 }] }, years };
}
writeJson('data/sample/klima.json', klimaS);
writeJson('data/sample/history.json', history);
writeJson('data/sample/live.json', live);
console.log('Lagret eksempeldata i data/sample/');
