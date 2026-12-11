// Bygger hele nettstedet som statiske HTML-sider i dist/.
//   node scripts/build.mjs             ekte data (data/history.json og data/live.json)
//   node scripts/build.mjs --sample    eksempeldata (data/sample/)
//   --preview                          lenker med index.html, for forhåndsvisning uten webserver
import { rmSync, mkdirSync, writeFileSync, copyFileSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { ROOT, readJson, exists, slug, esc, distKm, sunElevation, osloParts, fmtTime, fmtDateNo, fmtDateTimeNo, fmtDayNo, fmtDateEn, fmtHourEn } from './lib.mjs';
import { setupKlima } from './klima-pages.mjs';

const args = process.argv.slice(2);
const PREVIEW = args.includes('--preview');
let SAMPLE = args.includes('--sample');
const cfg = readJson('config.json');
const places = readJson('data/places.json').map((p) => ({ ...p, slug: slug(p.name) }));
const auroraPlaces = readJson('data/aurora-places.json').map((p) => ({ ...p, slug: slug(p.name) }));

function load(name) {
  if (!SAMPLE && exists(`data/${name}.json`)) return readJson(`data/${name}.json`);
  if (!SAMPLE) console.warn(`Fant ikke data/${name}.json – bruker eksempeldata.`);
  return readJson(`data/sample/${name}.json`);
}
const history = load('history');
const live = load('live');
SAMPLE = SAMPLE || history.sample || live.sample;
// Nyttårsaften: ekte data publiseres, eksempeldata brukes bare i forhåndsvisning.
const ski = SAMPLE ? (exists('data/sample/ski.json') ? readJson('data/sample/ski.json') : null) : (exists('data/ski.json') ? readJson('data/ski.json') : null);
const nyttar = SAMPLE ? (exists('data/sample/nyttar.json') ? readJson('data/sample/nyttar.json') : null) : (exists('data/nyttar.json') ? readJson('data/nyttar.json') : null);
const klima = SAMPLE ? (exists('data/sample/klima.json') ? readJson('data/sample/klima.json') : null) : (exists('data/klima.json') ? readJson('data/klima.json') : null);
const nlMnd = SAMPLE ? (exists('data/sample/nordlys-mnd.json') ? readJson('data/sample/nordlys-mnd.json') : null) : (exists('data/nordlys-mnd.json') ? readJson('data/nordlys-mnd.json') : null);

const DIST = join(ROOT, 'dist');
rmSync(DIST, { recursive: true, force: true });
const write = (path, html) => { const f = join(DIST, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); };
const sitemap = [];

// ---------- Hjelpere ----------
const now = new Date(live.generated);
const today = osloParts(now);
const xYear = today.m === 12 && today.d > 26 ? today.y + 1 : today.y;
const daysToXmas = Math.round((Date.UTC(xYear, 11, 24) - Date.UTC(today.y, today.m - 1, today.d)) / 86400000);
const daysToNye = Math.round((Date.UTC(today.y, 11, 31) - Date.UTC(today.y, today.m - 1, today.d)) / 86400000);
const nyeSeason = daysToNye >= 0 && daysToNye <= 31;
const fmt1 = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
const MIN = history.minCm ?? cfg.whiteChristmasMinCm;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pctFmt = (x) => `${Math.round(x)} %`;
const r0 = (x) => String(Math.round(x) || 0);
let ABS = false;
const url = (depth, path) => {
  if (ABS) return cfg.domain.replace(/\/$/, '') + '/' + path;
  const rel = '../'.repeat(depth);
  if (path === '') return rel + (PREVIEW ? 'index.html' : '') || './';
  return rel + path + (path.endsWith('/') && PREVIEW ? 'index.html' : '');
};
const abs = (path) => cfg.domain.replace(/\/$/, '') + '/' + path;
// Versjonsnummer på filene, så nettleseren henter ny stil og logo når de endres.
const ver = (f) => createHash('sha1').update(readFileSync(join(ROOT, 'assets', f))).digest('hex').slice(0, 8);
const V = { css: ver('style.css'), icon: ver('favicon.svg') };

const LOGO = `<svg aria-hidden="true" viewBox="0 0 100 100"><rect width="100" height="100" rx="26" fill="#0E1F3D"/><g transform="translate(50 50) scale(1.15) translate(-50 -50)"><g fill="#fff"><circle cx="32" cy="59" r="12"/><circle cx="51" cy="48" r="19"/><circle cx="68" cy="57" r="14"/><rect x="32" y="53" width="36" height="18"/></g><path d="M43.8 45.6a6.6 6.6 0 1 1 9.6 5.9c-2.2 1.1-3.4 2.4-3.4 4.8" fill="none" stroke="#3A7BFF" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="63" r="3" fill="#3A7BFF"/></g></svg>`;
const ICONS = {
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  flake: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
  bare: '<path d="M4 15c3-2 5-2 8 0s5 2 8 0"/>',
  rain: '<path d="M7 15h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 15z"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/>',
  snowfall: '<path d="M7 15h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 15z"/><path d="M9 18.5v.1M13 20.5v.1M17 18.5v.1M11 22v.1M15 22v.1"/>',
  sleet: '<path d="M7 15h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 15z"/><path d="M9 18l-1 3M15 18.5v.1M13 21.5v.1"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 18z"/>',
  partly: '<circle cx="9" cy="9" r="3.5"/><path d="M9 2.5v1.5M2.5 9H4M4.4 4.4l1 1M13.6 4.4l-1 1"/><path d="M9 20h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.4 1.6A2.8 2.8 0 0 0 9 20z"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  aurora: '<path d="M3 15c3-6 6-9 9-9s6 3 9 9M5 19c2.5-4 4.5-6 7-6s4.5 2 7 6"/><path d="M18 3.5v.1M6 4.5v.1"/>',
  party: '<circle cx="9" cy="9" r="4"/><path d="M9 1.5v2M2 9h2M3.9 3.9l1.4 1.4M14.1 3.9l-1.4 1.4"/><path d="M8 20h10a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.5 1.5A2.8 2.8 0 0 0 8 20z"/>',
  wedding: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M12 18s-3-1.8-3-3.6a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8C15 16.2 12 18 12 18z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  fresh: '<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 18z"/><path d="M12 6V2M19 4l-1.5 1.5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
  ruler: '<path d="M12 3v14M8 7h4M8 11h4M8 15h4"/><path d="M3 20c3-2 6-2 9 0s6 2 9 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  firework: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8"/>',
  mountain: '<path d="M2.5 19.5h19L14 7l-3.6 6.2L8 10z"/><path d="M12.3 9.9 14 7l1.9 3.2"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  moonc: '<path d="M15.5 3a5 5 0 0 0 5.5 6 5 5 0 0 1-5.5-6z"/><path d="M7 20h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.4 1.6A2.8 2.8 0 0 0 7 20z"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
};
// MET-symbolkode til ikon, fargeklasse og tekst.
const SYM = (code = '') => {
  const night = /_(night|polartwilight)$/.test(code);
  const k = code.replace(/_(day|night|polartwilight)$/, '');
  const lvl = (w) => (/^light/.test(k) ? `Lett ${w}` : /^heavy/.test(k) ? `Kraftig ${w}` : w[0].toUpperCase() + w.slice(1));
  if (/sleet/.test(k)) return ['sleet', 'w-sleet', lvl('sludd')];
  if (/snow/.test(k)) return ['snowfall', 'w-snow', lvl('snø')];
  if (/rain/.test(k)) return ['rain', 'w-rain', lvl('regn')];
  if (k === 'fog') return ['cloud', 'w-cloud', 'Tåke'];
  if (k === 'partlycloudy') return night ? ['moonc', 'w-moon', 'Delvis skyet'] : ['partly', 'w-sun', 'Delvis skyet'];
  if (k === 'fair') return night ? ['moonc', 'w-moon', 'Lettskyet'] : ['partly', 'w-sun', 'Lettskyet'];
  if (k === 'clearsky') return night ? ['moon', 'w-moon', 'Klarvær'] : ['sun', 'w-sun', 'Klarvær'];
  return ['cloud', 'w-cloud', 'Skyet'];
};
const ico = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const ring = (pct, size = 120) => { const c = 301.6; return `<svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="48" fill="none" stroke="var(--line)" stroke-width="16"/><circle cx="60" cy="60" r="48" fill="none" stroke="var(--brand)" stroke-width="16" stroke-dasharray="${(clamp(pct, 0, 100) / 100 * c).toFixed(1)} ${c}" transform="rotate(-90 60 60)"/></svg>`; };

const AURORA_LAT = 62.5;
const labelNo = (s) => (s >= 50 ? 'God sjanse' : s >= 25 ? 'Mulig' : s > 0 ? 'Liten sjanse' : 'Usannsynlig');
const verdict = (p) => (p >= 80 ? 'Svært sannsynlig' : p >= 60 ? 'Sannsynlig' : p >= 40 ? 'Usikkert' : p >= 20 ? 'Lite sannsynlig' : 'Svært lite sannsynlig');
const gauge = (value, max, unit) => {
  const c = 326.7, f = Math.max(0, Math.min(1, value / max));
  return `<div class="gauge"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="g-bg"/><circle cx="60" cy="60" r="52" class="g-fg" stroke-dasharray="${(f * c).toFixed(1)} ${c}" transform="rotate(-90 60 60)"/></svg><div class="g-num${String(value).length > 2 ? ' g3' : ''}"><span>${value}<small class="${unit === '%' ? 'pc' : 'u2'}">${unit}</small></span></div></div>`;
};
const shareBtn = (lang) => `<button class="share" type="button" data-share data-done="${lang === 'nb' ? 'Lenke kopiert' : 'Link copied'}">${ico('share')}<span>${lang === 'nb' ? 'Del siden' : 'Share'}</span></button>`;
const searchBox = (id, light = false, compact = false) => `<form class="search${light ? ' light' : ''}${compact ? ' compact' : ''}" role="search" data-search>
<label for="${id}" class="sr">Finn sted</label>
<div class="search-row"><span class="ico">${ico('search')}</span><input id="${id}" type="search" placeholder="${compact ? 'Søk etter sted' : 'Skriv et sted'}" autocomplete="off" enterkeyhint="search">${compact ? `<button type="button" class="loc-btn" data-locate aria-label="Bruk min posisjon">${ico('locate')}</button>` : '<button type="submit">Sjekk</button>'}</div>
<ul class="hits" aria-live="polite"></ul>
</form>`;
// Søket: først våre steder, deretter Kartverkets stedsnavn for å finne nærmeste sted vi har.
const searchScript = (depth, mode = 'jul') => {
  const data = KL.search[mode] ? KL.search[mode](depth)
    : mode === 'nordlys'
    ? aurAll.map((a) => [a.p.name, url(depth, `nordlys/${a.p.slug}/`), a.best.score, +a.p.lat.toFixed(3), +a.p.lon.toFixed(3), a.p.slug])
    : mode === 'ski'
    ? skiRanked.map((p) => [p.name, url(depth, `skifore/${p.slug}/`), Math.round(p.ski.vf.pct), +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug])
    : mode === 'nl-mnd'
    ? nlPlaces.map((p) => { const o = nlNearest(p); return o && [p.name, url(depth, `nordlys-maned/${o.slug}/`), o === p ? cap(MONTH_NAMES[p.nlm.best.m - 1]) : `${cap(MONTH_NAMES[o.nlm.best.m - 1])} i ${o.name}`, +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug]; }).filter(Boolean)
    : mode === 'sola'
    ? solAll.map((p) => [p.name, url(depth, `sola/${p.slug}/`), solVal(p), +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug])
    : mode === 'nyttar'
    ? nyRanked.map((p) => [p.name, url(depth, `nyttarsaften/${p.slug}/`), Math.round(p.ny.pct), +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug])
    : ranked.map((p) => [p.name, url(depth, `hvit-jul/${p.slug}/`), Math.round(p.st.pct), +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug]);
  return `<script>{const P=${JSON.stringify(data).replace(/</g, '\\u003c')},U='${KL.unit[mode] !== undefined ? KL.unit[mode] : mode === 'nordlys' ? '/100' : mode === 'sola' || mode === 'nl-mnd' ? '' : ' %'}';
const n=s=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
const km=(a,b,c,d)=>{const r=Math.PI/180,x=(d-b)*r*Math.cos((a+c)/2*r),y=(c-a)*r;return 6371*Math.hypot(x,y)};
const PREF=['By','Tettsted','Tettbebyggelse','Bydel','Kommune','Bygdelag (bygd)','Grend','Boligfelt','Gard'];
for(const f of document.querySelectorAll('[data-search]')){const q=f.querySelector('input'),h=f.querySelector('.hits');let tok=0;
const row=(p,extra)=>{const li=document.createElement('li'),a=document.createElement('a'),s=document.createElement('span');a.href=p[1];a.textContent=p[0];s.textContent=(extra?extra+' · ':'')+p[2]+U;a.appendChild(s);li.appendChild(a);h.appendChild(li)};
const msg=t=>{const li=document.createElement('li');li.className='none';li.textContent=t;h.appendChild(li)};
q.addEventListener('input',()=>{const raw=q.value.trim(),v=n(raw),my=++tok;h.innerHTML='';if(!v)return;
const m=P.filter(p=>n(p[0]).includes(v)).sort((a,b)=>n(b[0]).startsWith(v)-n(a[0]).startsWith(v)).slice(0,6);m.forEach(p=>row(p));
if(m.length||v.length<3)return;msg('Leter …');
setTimeout(async()=>{if(my!==tok)return;try{const r=await fetch('https://ws.geonorge.no/stedsnavn/v1/navn?sok='+encodeURIComponent(raw)+'&fuzzy=true&utkoordsys=4258&treffPerSide=15&side=1');const j=await r.json();if(my!==tok)return;h.innerHTML='';
const list=(j.navn||[]).filter(x=>x.representasjonspunkt);if(!list.length){msg('Fant ikke stedet. Sjekk stavemåten.');return}
const best=list.find(x=>n(x.skrivemåte)===v&&PREF.includes(x.navneobjekttype))||list.find(x=>PREF.includes(x.navneobjekttype))||list[0];
const la=best.representasjonspunkt.nord,lo=best.representasjonspunkt.øst,k=(best.kommuner||[])[0];
const near=P.map(p=>[p,km(la,lo,p[3],p[4])]).sort((a,b)=>a[1]-b[1]).slice(0,3);
msg('Vi har ikke '+best.skrivemåte+(k&&k.kommunenavn!==best.skrivemåte?' ('+k.kommunenavn+')':'')+' ennå. Nærmeste steder:');near.forEach(([p,d])=>row(p,Math.round(d)+' km unna'))}catch(e){if(my===tok){h.innerHTML='';msg('Fant ikke stedet. Prøv en større by i nærheten.')}}},350)});
f.addEventListener('submit',e=>{e.preventDefault();const a=h.querySelector('a');if(a)location.href=a.href})}
for(const b of document.querySelectorAll('[data-locate]'))b.addEventListener('click',()=>{const t=b.querySelector('span');const say=x=>{if(t)t.textContent=x};if(!navigator.geolocation){say('Posisjon er ikke tilgjengelig');return}say('Finner deg …');
navigator.geolocation.getCurrentPosition(pos=>{const c=pos.coords,best=P.map(p=>[p,km(c.latitude,c.longitude,p[3],p[4])]).sort((a,b)=>a[1]-b[1])[0];if(best)location.href=best[0][1]},()=>say('Fikk ikke tilgang til posisjonen'),{timeout:10000,maximumAge:600000})});
let mine=[];try{mine=JSON.parse(localStorage.getItem('bd-steder')||'[]')}catch(e){}
const v=document.querySelector('[data-visit]');if(v){try{const s=v.dataset.visit;mine=[s,...mine.filter(x=>x!==s)].slice(0,6);localStorage.setItem('bd-steder',JSON.stringify(mine))}catch(e){}}
const box=document.querySelector('[data-mine]');if(box){const list=mine.map(s=>P.find(p=>p[5]===s)).filter(Boolean).slice(0,4);if(list.length){const w=document.createElement('div');w.className='mine';const l=document.createElement('span');l.textContent='Dine steder';w.appendChild(l);for(const p of list){const a=document.createElement('a'),s=document.createElement('span');a.href=p[1];a.textContent=p[0];s.textContent=p[2]+U;a.appendChild(s);w.appendChild(a)}box.prepend(w)}}}</script>`;
};

function page({ depth, path, title, desc, body, lang = 'nb', night = false, jsonld = [], nav = 'jul' }) {
  sitemap.push(path);
  // Spørsmålene er menyen: samme liste i toppen og nederst, med tidshorisont.
  // Menyen viser spørsmålene som er aktuelle nå, fra QUESTIONS (årshjulet).
  const qs = lang === 'nb'
    ? activeQs().map((q) => [q.key, q.path, q.short, q.when(), q.icon, `c-${q.color}`])
    : [['nordlys', 'en/northern-lights/', 'Northern lights tonight', 'Tonight', 'aurora', 'c-nl'], ['jul', 'hvit-jul/', 'White Christmas (Norwegian)', 'December', 'snow', 'c-jul']];
  const qItem = ([k, p, t, when, icon, cls]) => `<a href="${url(depth, p)}"${k === nav ? ' aria-current="page"' : ''}>${ico(icon, cls)}<span><strong>${t}</strong><small>${when}</small></span></a>`;
  const menu = `<details class="menu"><summary><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>${lang === 'nb' ? 'Meny' : 'Menu'}</summary><div class="menu-panel"><p class="menu-h">${lang === 'nb' ? 'Aktuelt nå' : 'Right now'}</p>${qs.map(qItem).join('')}${lang === 'nb' ? `<a class="menu-om" href="${url(depth, 'sporsmal/')}"${nav === 'sporsmal' ? ' aria-current="page"' : ''}>Alle spørsmål gjennom året</a>` : ''}<a class="menu-om" href="${url(depth, 'om/')}">${lang === 'nb' ? 'Om tallene' : 'About the data (Norwegian)'}</a></div></details>`;
  const banner = SAMPLE ? `<div class="sample">${lang === 'nb' ? 'Forhåndsvisning med eksempeldata. Tallene er ikke ekte målinger.' : 'Preview with sample data. These numbers are not real forecasts.'}</div>` : '';
  const updated = lang === 'nb' ? `Sist oppdatert ${fmtDateTimeNo(now)}` : `Updated ${fmtDateEn(now)} (Norway time)`;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src https://ws.geonorge.no; object-src 'none'; base-uri 'self'; form-action 'self'">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(abs(path))}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(abs(path))}">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(abs('assets/og.jpg'))}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${url(depth, 'assets/favicon.svg')}?v=${V.icon}" type="image/svg+xml">
<meta name="theme-color" content="${night ? '#07141f' : '#0E1F3D'}">
<link rel="stylesheet" href="${url(depth, 'assets/style.css')}?v=${V.css}">
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body class="${night ? 'night' : ''}${nav === 'nyttar' ? ' q-ny' : nav === 'ski' ? ' q-ski' : nav === 'sola' ? ' q-sol' : KL.q[nav] ? ` q-k q-${QUESTIONS.find((q) => q.key === nav)?.color}` : ''}">
${banner}
<header class="top"><div class="wrap">
<a class="logo" href="${url(depth, '')}">${LOGO}${esc(cfg.siteName)}?</a>
${path !== '' && path !== '404.html' && lang === 'nb' ? searchBox('hq', true, true) : '<span></span>'}
${menu}
</div></header>
<main>
${body}
</main>
<footer class="foot"><div class="wrap foot-grid">
<div><a class="logo" href="${url(depth, '')}">${LOGO}${esc(cfg.siteName)}?</a><p>${lang === 'nb' ? 'Svar på værspørsmål, fra 30 år med målinger og ferske prognoser.' : 'Answers to weather questions, based on decades of measurements and fresh forecasts.'}</p></div>
<nav class="foot-links"><b>${lang === 'nb' ? 'Aktuelt nå' : 'Right now'}</b>${qs.map(([, p, t]) => `<a href="${url(depth, p)}">${t}</a>`).join('')}${lang === 'nb' ? `<a href="${url(depth, 'sporsmal/')}">Alle spørsmål</a>` : `<a href="${url(depth, 'om/')}">About the data</a>`}</nav>
<div><p>${lang === 'nb' ? 'Værdata fra' : 'Weather data from'} <a href="https://www.met.no/">MET Norway</a> (CC BY 4.0)${lang === 'nb' ? ', Kp-prognose fra' : ', Kp forecast from'} <a href="https://www.swpc.noaa.gov/">NOAA SWPC</a>${lang === 'nb' ? ', stedsnavn fra' : ', place names from'} <a href="https://www.kartverket.no/">Kartverket</a> (CC BY 4.0).</p><p>${updated}.</p><p>${esc(cfg.contactEmail)}</p></div>
</div>
${lang === 'nb' ? `<div class="wrap foot-legal"><span>© ${now.getFullYear()} ${esc(cfg.siteName)}</span><a href="${url(depth, 'om/')}">Om tallene</a><a href="${url(depth, 'personvern/')}">Personvern</a><a href="${url(depth, 'ansvar/')}">Ansvar</a><a href="${url(depth, 'kontakt/')}">Kontakt</a></div>` : ''}</footer>
${(body.includes('data-search') || (path !== '' && path !== '404.html' && lang === 'nb')) ? searchScript(depth, lang !== 'nb' ? 'jul' : ['nordlys', 'nyttar', 'ski', 'sola', 'nl-mnd'].includes(nav) || KL.search[nav] ? nav : 'jul') : ''}
<script>{const m=document.querySelector('.menu');if(m)document.addEventListener('click',e=>{if(m.open&&!m.contains(e.target))m.open=false})}</script>
<script>{for(const b of document.querySelectorAll('[data-share]'))b.addEventListener('click',async()=>{const d={title:document.title,url:location.href};try{if(navigator.share){await navigator.share(d);return}await navigator.clipboard.writeText(d.url);b.querySelector('span').textContent=b.dataset.done}catch(e){}})}</script>
</body>
</html>`;
}

// ---------- Hvit jul: statistikk ----------
function stats(p) {
  const h = history.places[p.slug];
  if (!h || h.years.length < 10) return null;
  const years = h.years;
  const white = years.filter((y) => y.cm >= MIN);
  const last10 = years.slice(-10);
  let streak = 0, best = 0, bestEnd = null;
  for (const y of years) { if (y.cm < MIN) { streak++; if (streak > best) { best = streak; bestEnd = y.year; } } else streak = 0; }
  const max = years.reduce((a, b) => (b.cm > a.cm ? b : a), years[0]);
  const lastWhite = [...white].pop();
  return {
    years, n: years.length, white: white.length, pct: (white.length / years.length) * 100,
    pct10: (last10.filter((y) => y.cm >= MIN).length / last10.length) * 100,
    max, lastWhite, dryStreak: best, dryEnd: bestEnd, station: h.stations?.[0],
  };
}
for (const p of places) p.st = stats(p);
// Fylker med minst to steder får egen side.
const regions = [...new Set(places.filter((p) => p.st).map((p) => p.region))].map((name) => ({ name, slug: slug(name), list: places.filter((p) => p.st && p.region === name).sort((a, b) => b.st.pct - a.st.pct) })).filter((r) => r.list.length >= 2).sort((a, b) => a.name.localeCompare(b.name, 'nb'));
const regionOf = (p) => regions.find((r) => r.name === p.region);
// Nordlyssteder: de faste stedene i nord, pluss alle hvit jul-steder fra Trøndelag og nordover.
const aurAll = [
  ...auroraPlaces.map((p) => ({ p, hours: hourScores(p) })),
  ...places.filter((p) => !auroraPlaces.some((a) => a.slug === p.slug)).map((p) => ({ p: { ...p, area: p.region }, hours: hourScores(p, live.places[p.slug]?.forecast || []) })),
].map((a) => ({ ...a, best: a.hours.reduce((x, y) => (y.score > x.score ? y : x), a.hours[0] || { score: 0, t: now, cloud: 100, kp: 0 }) })).sort((a, b) => b.best.score - a.best.score);
const crumbsLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(path) })) });
const ranked = places.filter((p) => p.st).sort((a, b) => b.st.pct - a.st.pct);
ranked.forEach((p, i) => (p.rank = i + 1));
function nyStats(p) {
  const h = nyttar?.places?.[p.slug];
  if (!h || h.years.length < 10) return null;
  const WL = nyttar.windLimit, PL = nyttar.precipLimit;
  const years = h.years.map((y) => ({ ...y, wet: y.precip >= PL, windy: y.wind >= WL, snow: y.precip >= PL && y.temp !== null && y.temp <= 0.5 }));
  const fine = years.filter((y) => !y.wet && !y.windy);
  const temps = years.filter((y) => y.temp !== null);
  return { years, n: years.length, fine: fine.length, pct: (fine.length / years.length) * 100, wet: years.filter((y) => y.wet).length, windy: years.filter((y) => y.windy).length, snow: years.filter((y) => y.snow).length, lastFine: [...fine].pop(), avgTemp: temps.length ? temps.reduce((a, y) => a + y.temp, 0) / temps.length : null, station: h.stations?.[0] };
}
for (const p of places) p.ny = nyStats(p);
const nyRanked = places.filter((p) => p.ny).sort((a, b) => b.ny.pct - a.ny.pct);

// ---------- Skiføre: statistikk ----------
const easterUTC = (y) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return Date.UTC(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
};
const isoMonday = (y, w) => { const j4 = Date.UTC(y, 0, 4); return j4 - ((new Date(j4).getUTCDay() + 6) % 7) * 864e5 + (w - 1) * 7 * 864e5; };
const MONTHS_SHORT = ['jan.', 'feb.', 'mars', 'april', 'mai', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
const dayMonth = (t) => { const d = new Date(t); return `${d.getUTCDate()}. ${MONTHS_SHORT[d.getUTCMonth()]}`; };
const todayUTC = Date.UTC(today.y, today.m - 1, today.d);
// Sesongen som gjelder nå (2027 = desember 2026 – april 2027), og datoene for vinterferie og påske.
const skiSeason = today.m >= 5 ? today.y + 1 : today.y + (today.m === 12 ? 1 : 0);
const vfStart = isoMonday(skiSeason, 8), vfEnd = isoMonday(skiSeason, 9) + 6 * 864e5;
const paskeDag = easterUTC(skiSeason), paStart = paskeDag - 7 * 864e5, paEnd = paskeDag + 864e5;
const skiFocus = todayUTC <= vfEnd || todayUTC > paEnd ? 'vf' : 'pa';
const weekLabel = (k) => dayMonth(Date.UTC(2025, 11, 1) + k * 7 * 864e5);
function skiStats(p) {
  const h = ski?.places?.[p.slug];
  if (!h || h.seasons.length < 10) return null;
  const M = ski.minCm, S = h.seasons;
  const share = (vals) => { const v = vals.filter((x) => x !== null && x !== undefined); return v.length >= 5 ? { ok: v.filter((x) => x >= M).length, n: v.length, pct: (v.filter((x) => x >= M).length / v.length) * 100 } : null; };
  const weeks = Array.from({ length: ski.weeks }, (_, k) => share(S.map((x) => x.w[k])));
  const lens = S.map((x) => x.w.filter((v) => v !== null && v >= M).length).sort((a, b) => a - b);
  const vf = share(S.map((x) => x.vf)), pa = share(S.map((x) => x.pa));
  if (!vf || !pa) return null;
  let bestK = 0; weeks.forEach((w, k) => { if (w && (!weeks[bestK] || w.pct > weeks[bestK].pct)) bestK = k; });
  const lastVf = [...S].reverse().find((x) => x.vf !== null && x.vf >= M);
  return { seasons: S, n: S.length, weeks, vf, pa, len: lens[Math.floor(lens.length / 2)], bestK, lastVf, station: h.stations?.[0] };
}
for (const p of places) p.ski = skiStats(p);
const skiRanked = places.filter((p) => p.ski).sort((a, b) => b.ski[skiFocus].pct - a.ski[skiFocus].pct || b.ski.len - a.ski.len);

// ---------- Sola tilbake: regnes ut fra solhøyden ----------
// Sola regnes som oppe når øvre kant er over flat horisont (sentrum over -0,833° med lysbrytning).
// Fjell kan skjule sola i dager eller uker etter datoen. Det står på sidene.
const SUN_UP = -0.833;
const DAY = 864e5;
const MONTHS_LONG = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const dmLong = (t) => { const d = new Date(t); return `${d.getUTCDate()}. ${MONTHS_LONG[d.getUTCMonth()]}`; };
const osloOffset = (t) => { const k = osloParts(new Date(t)); return Date.UTC(k.y, k.m - 1, k.d, k.h, k.min) - t; };
const hm = (mins) => (mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} t${mins % 60 ? ` ${mins % 60} min` : ''}`);
const sunCache = new Map();
// Én kalenderdag (dayT = UTC-midnatt for datoen) i norsk tid: minutter med sol, første og siste minutt, høyeste solhøyde.
function sunDay(p, dayT) {
  const key = `${p.lat},${p.lon},${dayT}`;
  if (sunCache.has(key)) return sunCache.get(key);
  const start = dayT - osloOffset(dayT + DAY / 2);
  let mins = 0, rise = null, set = null, max = -90, maxT = start;
  for (let i = 0; i < 1440; i++) {
    const t = start + i * 60000, e = sunElevation(new Date(t), p.lat, p.lon);
    if (e > max) { max = e; maxT = t; }
    if (e > SUN_UP) { mins++; if (rise === null) rise = t; set = t; }
  }
  const r = { dayT, mins, rise, set, max, maxT };
  sunCache.set(key, r);
  return r;
}
// Vinteren som gjelder nå: fra juli viser vi den kommende vinteren.
const solYear = today.m >= 7 ? today.y : today.y - 1;
const solstice = Date.UTC(solYear, 11, 21);
const solCandidates = [];
for (const p of [...places, ...auroraPlaces.map((a) => ({ ...a, region: a.area, extra: true }))]) {
  if ((p.extra && p.lat < 65.5) || solCandidates.some((o) => o.slug === p.slug || (Math.abs(o.lat - p.lat) < 0.01 && Math.abs(o.lon - p.lon) < 0.01))) continue;
  solCandidates.push(p);
}
for (const p of solCandidates) {
  const mid = sunDay(p, solstice);
  if (mid.mins > 0) {
    // Uten mørketid: korteste dag og hvor fort dagen blir lengre utover vinteren.
    const y1 = solYear + 1;
    p.sol = { dark: false, shortest: mid, feb1: sunDay(p, Date.UTC(y1, 1, 1)), mar1: sunDay(p, Date.UTC(y1, 2, 1)), janWeek: sunDay(p, Date.UTC(y1, 0, 22)).mins - sunDay(p, Date.UTC(y1, 0, 15)).mins };
    continue;
  }
  let last = solstice, back = solstice;
  while (sunDay(p, last).mins === 0) last -= DAY;
  while (sunDay(p, back).mins === 0) back += DAY;
  const at = (k) => sunDay(p, back + k * DAY);
  p.sol = { dark: true, last: sunDay(p, last), back: at(0), darkDays: Math.round((back - last) / DAY) - 1, week: at(7), month: at(30), noon: mid };
}
const solPlaces = solCandidates.filter((p) => p.sol.dark).sort((a, b) => a.sol.back.dayT - b.sol.back.dayT || a.name.localeCompare(b.name, 'nb'));
const solLight = solCandidates.filter((p) => !p.sol.dark).sort((a, b) => a.sol.shortest.mins - b.sol.shortest.mins || a.name.localeCompare(b.name, 'nb'));
const solAll = [...solPlaces, ...solLight];
const solVal = (p) => (p.sol.dark ? dayMonth(p.sol.back.dayT) : hm(p.sol.shortest.mins));
const solToShortest = Math.round((solstice - todayUTC) / DAY);
const solMain = solPlaces.filter((p) => p.lat < 75);
// Aktuelt fra to uker før mørketida starter på fastlandet til en uke etter at sola er tilbake overalt.
const solFrom = solMain.length ? Math.min(...solMain.map((p) => p.sol.last.dayT)) - 14 * DAY : 0;
const solTo = solPlaces.length ? Math.max(...solPlaces.map((p) => p.sol.back.dayT)) + 7 * DAY : 0;
const solAnchor = solPlaces.find((p) => p.name === 'Tromsø') || solMain[0];
const solDays = (p) => Math.round((p.sol.back.dayT - todayUTC) / DAY);

// ---------- Nordlys måned for måned: statistikk ----------
// Klare, mørke timer per natt = mørke timer (sola mer enn 12° under horisonten, kl. 18–06) × andelen klare kvelder.
// Mørket regnes ut fra solhøyden for sesongen 2025/26. Skydekket kommer fra data/nordlys-mnd.json.
const NL_MONTHS = [8, 9, 10, 11, 12, 1, 2, 3, 4];
const MONTH_NAMES = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
function darkHours(p, m) {
  const y = m >= 8 ? 2025 : 2026, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let sum = 0;
  for (let d = 1; d <= days; d++) {
    // Fra kl. 18 norsk tid (17 UTC) og tolv timer framover, i steg på ti minutter.
    for (let k = 0; k < 72; k++) if (sunElevation(new Date(Date.UTC(y, m - 1, d, 17) + k * 600000), p.lat, p.lon) < -12) sum += 1 / 6;
  }
  return sum / days;
}
function nlStats(p) {
  const h = nlMnd?.places?.[p.slug];
  if (!h) return null;
  const months = NL_MONTHS.filter((m) => (h.months[m] || []).length >= 10).map((m) => {
    const rows = h.months[m];
    const clear = rows.reduce((a, r) => a + r.clear, 0), n = rows.reduce((a, r) => a + r.n, 0);
    const pct = n ? (clear / n) * 100 : null, dark = darkHours(p, m);
    return { m, rows, pct, dark, score: pct === null ? null : (dark * pct) / 100 };
  });
  if (months.length < 7) return null;
  const by = (k) => months.reduce((a, b) => (b[k] > a[k] ? b : a));
  return { months, best: by('score'), clearest: by('pct'), darkest: by('dark'), nYears: Math.min(...months.map((x) => x.rows.length)), station: h.stations?.[0] };
}
const nlPlaces = [...auroraPlaces, ...places.filter((p) => p.lat >= AURORA_LAT && !auroraPlaces.some((a) => a.slug === p.slug))];
for (const p of nlPlaces) p.nlm = nlStats(p);
const nlmRanked = nlPlaces.filter((p) => p.nlm).sort((a, b) => b.nlm.best.score - a.nlm.best.score);
// Steder uten lange skymålinger viser til nærmeste sted som har månedstall.
const nlNearest = (p) => nlmRanked.find((x) => x.slug === p.slug) || nlmRanked.map((o) => ({ o, km: distKm(p, o) })).sort((a, b) => a.km - b.km)[0]?.o;

// ---------- Spørsmålene (årshjulet) ----------
// Én liste styrer forsiden, menyen og kalenderen. Rekkefølgen er prioritet når flere er aktuelle samtidig.
// months = månedene det er aktuelt (første tall = når det starter). active() overstyrer months der datoen betyr mer.
// Uten path vises spørsmålet som «Kommer», men bare når cfg.showPlanned er true eller i forhåndsvisning.
// safety: true = folk kan ta avgjørelser som gjelder sikkerhet (dekk, frost, fjell).
//   Sidene for disse MÅ vise SAFETY_NOTE rett under svaret.
const SAFETY_NOTE = 'Tallene viser historikk og prognose, ikke en garanti. Følg alltid reglene fra Statens vegvesen og farevarsler på Varsom.';
const QUESTIONS = [
  { key: 'jul', title: 'Blir det hvit jul?', short: 'Blir det hvit jul?', months: [11, 12], color: 'jul', icon: 'snow', path: 'hvit-jul/',
    active: () => daysToXmas >= 0 && daysToXmas <= 45, when: () => (daysToXmas > 0 ? `${daysToXmas} dager` : 'I dag'), sub: () => `Sjansen i ${ranked.length} byer, og prognosen fram mot julaften` },
  { key: 'nyttar', title: 'Blir det fint vær på nyttårsaften?', short: 'Blir det fint på nyttårsaften?', months: [12], color: 'ny', icon: 'firework', path: nyttar && nyRanked.length ? 'nyttarsaften/' : null,
    active: () => nyeSeason, when: () => (daysToNye > 0 ? `${daysToNye} dager` : 'I kveld'), sub: () => 'Tørt og lite vind ved midnatt' },
  { key: 'ski', title: 'Blir det skiføre?', short: 'Blir det skiføre?', months: [12, 1, 2, 3, 4], color: 'ski', icon: 'mountain', path: ski && skiRanked.length ? 'skifore/' : null,
    active: () => [12, 1, 2, 3].includes(today.m) || (today.m === 4 && todayUTC <= paEnd),
    when: () => { const d = Math.round(((skiFocus === 'vf' ? vfStart : paStart) - todayUTC) / 864e5); return d > 0 ? `${skiFocus === 'vf' ? 'Vinterferie' : 'Påske'} om ${d > 13 ? `${Math.round(d / 7)} uker` : `${d} dager`}` : skiFocus === 'vf' ? 'Vinterferie nå' : 'Påske nå'; },
    whenShort: () => 'I sesong', sub: () => 'Uke for uke, i vinterferien og i påsken' },
  { key: 'nordlys', title: 'Blir det nordlys i kveld?', short: 'Blir det nordlys?', months: [9, 10, 11, 12, 1, 2, 3], color: 'nl', icon: 'aurora', path: 'nordlys/',
    when: () => 'I kveld', sub: () => { const b = auroraTonight()[0]; return b && b.best.score > 0 ? `Best i kveld: ${b.p.name}, ${b.best.score} av 100` : 'Skyer eller lys stenger utsikten i kveld'; } },
  { key: 'nl-mnd', title: 'Hvilken måned er best for nordlys?', short: 'Best måned for nordlys?', months: [1], color: 'nl', icon: 'aurora', path: nlMnd && nlmRanked.length ? 'nordlys-maned/' : null,
    when: () => 'Sesongen', sub: 'Skydekke og mørke måned for måned' },
  { key: 'sola', title: 'Når blir det lysere?', short: 'Når blir det lysere?', months: [12, 1], color: 'sol', icon: 'sun', path: solAll.length ? 'sola/' : null,
    active: () => todayUTC >= solFrom && todayUTC <= solTo,
    when: () => (solToShortest > 1 ? `Mørkest om ${solToShortest} dager` : solToShortest === 1 ? 'Mørkest i morgen' : solToShortest === 0 ? 'Mørkest i dag' : 'Lysere hver dag'),
    whenShort: () => (solToShortest > 0 ? 'Mørkest 21. des.' : solToShortest === 0 ? 'Mørkest i dag' : 'Lysere nå'),
    sub: () => `Korteste dag der du bor, og når sola kommer tilbake i nord` },
  { key: 'var', title: 'Når kommer våren?', short: 'Når kommer våren?', months: [3], color: 'var', icon: 'sun', sub: 'Når døgntemperaturen holder seg over null' },
  { key: 'sommerdekk', title: 'Når kan jeg bytte til sommerdekk?', short: 'Sommerdekk', months: [4], color: 'gray', icon: 'calendar', safety: true, sub: 'Siste snø og frost etter dato' },
  { key: 'sommer', title: 'Når kommer sommeren?', short: 'Når kommer sommeren?', months: [5], color: 'sun', icon: 'sun', sub: 'Når døgntemperaturen holder seg over ti grader' },
  { key: '17mai', title: 'Blir det fint vær 17. mai?', short: 'Fint vær 17. mai?', months: [5], color: 'sun', icon: 'sun', sub: 'Oppholdsvær og over 12 grader, år for år' },
  { key: 'plante', title: 'Når kan jeg plante ute?', short: 'Plante ute', months: [5], color: 'var', icon: 'calendar', safety: true, sub: 'Siste frostnatt om våren' },
  { key: 'midnattssol', title: 'Når er det midnattssol?', short: 'Midnattssol', months: [6], color: 'sun', icon: 'sun', sub: 'Når sola ikke går ned i nord' },
  { key: 'sankthans', title: 'Blir det fint vær på sankthans?', short: 'Fint på sankthans?', months: [6], color: 'sun', icon: 'sun', sub: 'Tørt og lunt kvelden 23. juni' },
  { key: 'bad', title: 'Blir det badevær?', short: 'Blir det badevær?', months: [6, 7], color: 'sun', icon: 'sun', sub: 'Dager over 25 grader, og når de kommer' },
  { key: 'ferie', title: 'Hvor blir det best vær i fellesferien?', short: 'Fellesferien', months: [7], color: 'sun', icon: 'sun', sub: 'Oppholdsvær og over 20 grader i uke 28–30' },
  { key: 'frost', title: 'Blir det nattefrost?', short: 'Nattefrost', months: [8], color: 'jul', icon: 'calendar', safety: true, sub: 'Første frostnatt om høsten' },
  { key: 'snoen', title: 'Når kommer snøen?', short: 'Når kommer snøen?', months: [10], color: 'jul', icon: 'snow', sub: 'Første snødag om høsten' },
  { key: 'vinterdekk', title: 'Når bør jeg bytte til vinterdekk?', short: 'Vinterdekk', months: [10], color: 'gray', icon: 'calendar', safety: true, sub: 'Første snø og frost etter dato' },
  { key: 'hostferie', title: 'Blir det fint i høstferien?', short: 'Høstferien', months: [10], color: 'sun', icon: 'sun', sub: 'Tørre dager i uke 40 og 41' },
];
// Klimaspørsmålene (klima-pages.mjs) fyller inn sti, tekst og når de er aktuelle.
const KL = setupKlima({ SAMPLE, klima, places, today, todayUTC, live, esc, url, ico, gauge, ring, shareBtn, searchBox, verdict, pctFmt, fmt1, r0, distKm, crumbsLd, page, write, cfg, SAFETY_NOTE, MONTHS_LONG, MONTHS_SHORT, osloParts, sunDay, sunElevation, solCandidates, DAY, hm, fmtTime, easterUTC });
for (const q of QUESTIONS) if (KL.q[q.key]) Object.assign(q, KL.q[q.key]);
const activeQs = () => QUESTIONS.filter((q) => q.path && (q.active ? q.active() : q.months.includes(today.m)));

const kind = (d) => (d.snow >= d.precip * 0.7 ? 'snø' : d.snow <= d.precip * 0.3 ? 'regn' : 'sludd og regn');

function dailyOutlook(fc) {
  const days = new Map();
  for (const f of fc) {
    const t = new Date(f.t);
    const k = osloParts(t);
    const key = `${k.y}-${k.m}-${k.d}`;
    if (!days.has(key)) days.set(key, { date: t, min: Infinity, max: -Infinity, precip: 0, snow: 0, cloud: 0, n: 0 });
    const d = days.get(key);
    d.min = Math.min(d.min, f.temp); d.max = Math.max(d.max, f.temp); d.precip += f.precip;
    if (f.temp <= 0.5) d.snow += f.precip;
    if (typeof f.cloud === 'number') { d.cloud += f.cloud; d.n++; }
  }
  return [...days.values()].map((d) => {
    const c = d.n ? d.cloud / d.n : 60;
    d.icon = d.precip >= 1 ? (d.snow >= d.precip * 0.7 ? 'snowfall' : d.snow <= d.precip * 0.3 ? 'rain' : 'sleet') : c > 70 ? 'cloud' : c > 30 ? 'partly' : 'sun';
    d.wcls = d.icon === 'snowfall' ? 'w-snow' : `w-${d.icon}`;
    return d;
  });
}
const dayCards = (days) => `<div class="days">${days.map((d) => `<div class="day"><b>${fmtDayNo(d.date).replace(/\.(?= )/, '').split(' ').slice(0, 2).join(' ')}</b>${ico(d.icon, d.wcls)}<span class="t">${r0(d.max)}° <small>${r0(d.min)}°</small></span><span class="mm">${d.precip >= 0.5 ? `${d.precip.toFixed(0)} mm` : ''}</span></div>`).join('')}</div>`;

function xmasStatus(p) {
  const L = live.places[p.slug];
  const fc = L?.forecast || [];
  const snow = L?.snowNow;
  const eve = fc.filter((f) => { const k = osloParts(new Date(f.t)); return k.y === xYear && k.m === 12 && (k.d === 24 || (k.d === 23 && k.h >= 12)); });
  const before = fc.filter((f) => new Date(f.t) < new Date(Date.UTC(xYear, 11, 24, 6)));
  if (daysToXmas < 0 || daysToXmas > 40) return null;
  if (eve.length) {
    const tmax = Math.max(...eve.map((f) => f.temp));
    const tmin = Math.min(...eve.map((f) => f.temp));
    const precip = before.reduce((a, f) => a + f.precip, 0);
    const snowfall = before.filter((f) => f.temp <= 0.5).reduce((a, f) => a + f.precip, 0);
    const rain = before.filter((f) => f.temp > 1.5).reduce((a, f) => a + f.precip, 0);
    const has = snow && snow.cm >= MIN;
    let head, level;
    if (has && tmax <= 1 && rain < 5) { head = 'Gode odds for hvit jul'; level = 'høy'; }
    else if (has) { head = 'Usikkert: mildvær kan ta snøen'; level = 'middels'; }
    else if (snowfall >= 3 && tmax <= 0.5) { head = 'Mulig: det er meldt snø før julaften'; level = 'middels'; }
    else { head = 'Lite sannsynlig med hvit jul i år'; level = 'lav'; }
    return { head, level, text: `Prognosen for julaften viser ${r0(tmin)} til ${r0(tmax)} °C. Fram til julaften er det meldt ${precip.toFixed(0)} mm nedbør, hvorav omtrent ${snowfall.toFixed(0)} mm som snø.`, days: null };
  }
  const outlook = dailyOutlook(fc).slice(0, 7);
  const etaDate = new Date(Date.UTC(xYear, 11, 15, 12));
  return {
    head: `${daysToXmas} dager til julaften`,
    level: null,
    text: `Prognosen for julaften kommer rundt ${fmtDateNo(etaDate).replace(/ \d{4}$/, '')}. Til da er historikken og været de neste dagene det beste du har.`,
    days: outlook,
  };
}

const allYears = (st) => { const all = []; for (let y = history.from; y <= history.to; y++) all.push(st.years.find((r) => r.year === y) || { year: y, cm: null }); return all; };
function tiles(p, st) {
  const cells = allYears(st).map((r) => {
    if (r.cm === null) return `<li class="tile na" title="${r.year}: ingen måling"><b>${r.year}</b>–</li>`;
    const white = r.cm >= MIN;
    return `<li class="tile${white ? ' w' : ''}" title="${r.year}: ${r.cm} cm">${ico(white ? 'flake' : 'bare')}<b>${r.year}</b>${r.cm} cm</li>`;
  }).join('');
  return `<section class="years" aria-label="Snødybde julaften per år">
<h2>${allYears(st).length} juler i ${esc(p.name)}</h2>
<ul class="tiles" style="list-style:none;margin:0;padding:0">${cells}</ul>
<div class="legend"><span><i class="w"></i>Hvit jul</span><span><i></i>Bar bakke</span><span><i class="na"></i>Ingen måling</span><span>Tallet er snødybden julaften.</span></div>
</section>`;
}
const miniGrid = (st) => `<div class="mini" aria-hidden="true">${allYears(st).map((r) => r.cm === null ? '<i class="na"></i>' : r.cm >= MIN ? `<i class="w">${ico('flake')}</i>` : '<i></i>').join('')}</div>`;

// ---------- Forside ----------
// Forsiden fremhever spørsmålet som er mest aktuelt nå (første aktive i QUESTIONS som har en forsideversjon).
{
  const yearsCells = (from, to, find, ok) => { const out = []; for (let y = from; y <= to; y++) { const r = find(y); out.push(r === undefined || r === null ? 'x' : ok(r) ? 'w' : 'o'); } return out.join(''); };
  const fLabel = skiFocus === 'vf' ? 'vinterferien' : 'påsken';
  const HERO = {
    jul: () => ({ list: ranked, pct: (p) => p.st.pct, path: (p) => `hvit-jul/${p.slug}/`, count: (p) => [p.st.white, p.st.n],
      cells: (p) => allYears(p.st).map((r) => (r.cm === null ? 'x' : r.cm >= MIN ? 'w' : 'o')).join(''),
      kicker: daysToXmas > 0 ? `${daysToXmas} dager til julaften` : 'Julaften i dag', h1: `Blir det hvit jul i ${xYear}?`, lead: 'Se hvor ofte det har vært snø på julaften der du bor.',
      phrase: 'julaftener hadde snø.', yes: 'Snø', no: 'Ikke snø', icon: 'flake', from: history.from, to: history.to,
      top: 'Størst sjanse for hvit jul', bottom: 'Minst sjanse for hvit jul', all: 'hvit-jul/',
      method: `Tallene kommer fra Meteorologisk institutt: snømålinger fra hver julaften siden ${history.from}, og prognosen fire ganger i døgnet.`,
      title: `Blir det hvit jul i ${xYear}? Se sjansen der du bor`, desc: `Se sjansen for hvit jul i din by, basert på snømålinger julaften siden ${history.from}, og følg prognosen fram mot julaften.` }),
    nyttar: () => ({ list: nyRanked, pct: (p) => p.ny.pct, path: (p) => `nyttarsaften/${p.slug}/`, count: (p) => [p.ny.fine, p.ny.n],
      cells: (p) => yearsCells(nyttar.from, nyttar.to, (y) => p.ny.years.find((r) => r.year === y), (r) => !r.wet && !r.windy),
      kicker: daysToNye > 0 ? `${daysToNye} dager til nyttårsaften` : 'Nyttårsaften i kveld', h1: 'Blir det fint vær på nyttårsaften?', lead: 'Se hvor ofte det har vært tørt og lite vind ved midnatt der du bor.',
      phrase: 'nyttårsnetter var tørre og med lite vind.', yes: 'Fint', no: 'Nedbør eller vind', icon: 'firework', from: nyttar?.from, to: nyttar?.to,
      top: 'Oftest fint fyrverkerivær', bottom: 'Sjeldnest fint fyrverkerivær', all: 'nyttarsaften/',
      method: `Tallene kommer fra Meteorologisk institutt: vind og nedbør ved midnatt hver nyttårsaften siden ${nyttar?.from}.`,
      title: `Blir det fint vær på nyttårsaften ${today.y}? Se sjansen der du bor`, desc: 'Se hvor ofte det har vært tørt og lite vind ved midnatt nyttårsaften der du bor, og følg prognosen.' }),
    ski: () => ({ list: skiRanked, pct: (p) => p.ski[skiFocus].pct, path: (p) => `skifore/${p.slug}/`, count: (p) => [p.ski[skiFocus].ok, p.ski[skiFocus].n],
      cells: (p) => yearsCells(ski.from, ski.to, (y) => p.ski.seasons.find((x) => x.s === y)?.[skiFocus], (v) => v >= ski.minCm),
      kicker: QUESTIONS.find((q) => q.key === 'ski').when(), h1: `Blir det skiføre i ${fLabel}?`, lead: `Se hvor ofte det har vært nok snø til ski i ${fLabel} der du bor.`,
      phrase: `${skiFocus === 'vf' ? 'vinterferier' : 'påsker'} hadde skiføre.`, yes: 'Skiføre', no: 'For lite snø', icon: 'flake', from: ski?.from, to: ski?.to,
      top: `Best sjanse for skiføre i ${fLabel}`, bottom: `Minst sjanse for skiføre i ${fLabel}`, all: 'skifore/',
      method: `Tallene kommer fra Meteorologisk institutt: snødybden ved nærmeste målestasjon hver dag fra desember til april siden ${ski?.from}. Skiføre betyr minst ${ski?.minCm} cm snø.`,
      title: `Blir det skiføre i ${fLabel} ${skiSeason}? Se sjansen der du bor`, desc: `Se hvor ofte det har vært skiføre i ${fLabel} der du bor, uke for uke gjennom vinteren.` }),
    ...KL.hero,
  };
  const heroQ = activeQs().find((q) => HERO[q.key] && (q.key !== 'ski' || skiRanked.length) && (q.key !== 'nyttar' || nyRanked.length)) || QUESTIONS[0];
  const H = HERO[heroQ.key]();
  const byName = (n) => H.list.find((p) => p.name === n);
  const feat = byName('Oslo') || H.list[0];
  const popular = ['Oslo', 'Bergen', 'Trondheim', 'Tromsø', 'Stavanger'].map(byName).filter(Boolean);
  const fp = Math.round(H.pct(feat));
  const [fOk, fN] = H.count(feat);
  const cellsHtml = (str) => `<div class="mini big" aria-hidden="true">${[...str].map((k) => (k === 'x' ? '<i class="na"></i>' : k === 'w' ? `<i class="w">${ico(H.icon)}</i>` : '<i></i>')).join('')}</div>`;
  const top = H.list.slice(0, 5), bottom = H.list.slice(-5).reverse();
  // De andre aktuelle spørsmålene, som en kort linje under søket.
  const LBL = { jul: 'Hvit jul', nyttar: 'Nyttårsaften', ski: 'Skiføre', nordlys: 'Nordlys i kveld', sola: 'Lysere' };
  const lbl = (q) => LBL[q.key] || cap(q.short.replace(/^(Blir det|Når kommer|Når blir det)\s*/i, '').replace(/\?$/, ''));
  const also = activeQs().filter((q) => q.key !== heroQ.key && q.path);
  const rankList = (list, low) => `<ol class="rank${low ? ' low' : ''}">${list.map((p) => `<li><a href="${url(0, H.path(p))}">${esc(p.name)}</a><span class="meter"><i style="width:${H.pct(p).toFixed(0)}%"></i></span><span class="num">${pctFmt(H.pct(p))}</span></li>`).join('')}</ol>`;
  const D = Object.fromEntries(H.list.map((p) => { const [ok, n] = H.count(p); return [p.slug, [p.name, ok, n, Math.round(H.pct(p)), verdict(Math.round(H.pct(p))), H.cells(p)]]; }));
  const body = `
<section class="hero hero-${heroQ.color}"><div class="wrap hero-grid">
<div>
<p class="kicker" style="color:var(--nightSoft)">${esc(H.kicker)}</p>
<h1>${esc(H.h1)}</h1>
<p class="lead">${esc(H.lead)}</p>
${searchBox('q')}
<p class="quick" data-mine><button type="button" class="loc2" data-locate>${ico('locate')}<span>Bruk min posisjon</span></button><span class="ql">${popular.map((p) => `<a href="${url(0, H.path(p))}">${esc(p.name)} <b>${Math.round(H.pct(p))} %</b></a>`).join('')}</span></p>
${also.length ? `<p class="also"><span>Også nå:</span> ${also.map((q) => `<a href="${url(0, q.path)}">${esc(lbl(q))}</a>`).join('<span aria-hidden="true"> · </span>')}</p>` : ''}
</div>
<a class="feat2" href="${url(0, H.path(feat))}">
<div class="f-head"><span class="f-ex">Eksempel</span><strong>${esc(feat.name)}</strong><span class="f-verdict">${verdict(fp)}</span></div>
<div class="f-mid">${gauge(fp, 100, '%').replace('class="gauge"', 'class="gauge sm"')}<p><b>${fOk} av ${fN}</b> ${H.phrase}</p></div>
${cellsHtml(H.cells(feat))}
<p class="f-cap"><span class="key"><i class="w">${ico(H.icon)}</i>${H.yes}</span><span class="key"><i></i>${H.no}</span><span class="yrs">${H.from}–${H.to}</span></p>
<span class="f-go">Se ${esc(feat.name)} →</span>
</a>
<script>{const D=${JSON.stringify(D).replace(/</g, '\\u003c')},F='${feat.slug}',PH=${JSON.stringify(' ' + H.phrase)};let m=[];try{m=JSON.parse(localStorage.getItem('bd-steder')||'[]')}catch(e){}
const s=m.find(x=>D[x]),b=document.querySelector('.feat2');if(s&&s!==F&&b){const d=D[s],c=326.7,q=x=>b.querySelector(x);
b.setAttribute('href',b.getAttribute('href').replace('/'+F+'/','/'+s+'/'));q('.f-ex').textContent='Ditt sted';q('.f-head strong').textContent=d[0];q('.f-verdict').textContent=d[4];
q('.g-fg').setAttribute('stroke-dasharray',(d[3]/100*c).toFixed(1)+' '+c);const gn=q('.g-num');gn.classList.toggle('g3',String(d[3]).length>2);gn.querySelector('span').firstChild.textContent=d[3];
const pp=q('.f-mid p'),bb=document.createElement('b');bb.textContent=d[1]+' av '+d[2];pp.textContent='';pp.append(bb,PH);
const fl=q('.mini i.w')||q('.f-cap i.w'),svg=fl?fl.innerHTML:'';q('.mini').innerHTML=[...d[5]].map(k=>k==='x'?'<i class="na"></i>':k==='w'?'<i class="w">'+svg+'</i>':'<i></i>').join('');q('.f-go').textContent='Se '+d[0]+' →'}}</script>
</div></section>
<section class="band"><div class="wrap grid2">
<div class="flat"><h2>${esc(H.top)}</h2>${rankList(top)}</div>
<div class="flat"><h2>${esc(H.bottom)}</h2>${rankList(bottom, true)}</div>
</div>
<div class="wrap" style="margin-top:18px"><p><a class="more" href="${url(0, H.all)}">Se alle ${H.list.length} steder →</a></p></div>
</section>
${heroQ.key === 'jul' ? `<section class="band" style="padding-top:0"><div class="wrap">
<h2 style="margin-top:0">Hvit jul i ditt fylke</h2>
<ul class="chips">${regions.map((r) => `<li><a href="${url(0, `hvit-jul/fylke/${r.slug}/`)}">${esc(r.name)} <span class="small">${Math.round(r.list.reduce((a, p) => a + p.st.pct, 0) / r.list.length)} %</span></a></li>`).join('')}</ul>
</div></section>` : ''}
<section class="band" style="padding-top:0"><div class="wrap">
<p class="method">${H.method} <a href="${url(0, 'om/')}">Les mer om tallene</a></p>
<p class="small">Mangler stedet ditt? Søk likevel, så viser vi nærmeste sted vi har.</p>
</div></section>
<section class="band"><div class="wrap">
<h2 style="margin-top:0">Aktuelt nå</h2>
<ul class="qlist">${activeQs().map((q) => `<li class="t-${q.color}"><a href="${url(0, q.path)}">${ico(q.icon)}<span class="qm"><strong>${esc(q.title)}</strong><span>${esc(q.sub())}</span></span><span class="qw">${esc((q.whenShort || q.when)())}</span><span class="arr">›</span></a></li>`).join('')}</ul>
<p style="margin:14px 0 0"><a class="more" href="${url(0, 'sporsmal/')}">Alle spørsmål gjennom året →</a></p>
</div></section>`;
  write('index.html', page({
    depth: 0, path: '', nav: heroQ.key, title: H.title, desc: H.desc, body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: cfg.siteName, url: abs('') }],
  }));
}

// ---------- Hvit jul: oversikt ----------
{
  const rows = [...places].filter((p) => p.st).sort((a, b) => a.name.localeCompare(b.name, 'nb')).map((p) => {
    const s = live.places[p.slug]?.snowNow;
    return `<tr><td><a href="${url(1, `hvit-jul/${p.slug}/`)}">${esc(p.name)}</a></td><td>${esc(p.region)}</td><td class="num">${pctFmt(p.st.pct)}</td><td class="num">${pctFmt(p.st.pct10)}</td><td class="num">${s ? s.cm + ' cm' : ''}</td></tr>`;
  }).join('');
  const body = `<div class="wrap">
<p class="crumbs"><a href="${url(1, '')}">Forside</a> / Hvit jul</p>
<h1>Sjansen for hvit jul i ${ranked.length} norske byer og steder</h1>
<p>Andelen av julaftenene fra ${history.from} til ${history.to} med minst ${MIN} cm snø på bakken. Kolonnen for de siste 10 årene viser om snøjulene har blitt sjeldnere.</p>
<ul class="chips" style="margin:6px 0 4px">${regions.map((r) => `<li><a href="${url(1, `hvit-jul/fylke/${r.slug}/`)}">${esc(r.name)}</a></li>`).join('')}</ul>
<label class="filter"><span>Finn sted</span><input id="f" type="search" placeholder="Skriv et sted" autocomplete="off"></label>
<div class="scroll card" style="padding:6px 14px"><table id="t">
<thead><tr><th>Sted</th><th>Fylke</th><th class="num">Sjanse, ${history.to - history.from + 1} år</th><th class="num">Siste 10 år</th><th class="num">Snø nå</th></tr></thead>
<tbody>${rows}</tbody></table></div>
</div>
<script>{const f=document.getElementById('f'),n=s=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');f.addEventListener('input',()=>{const v=n(f.value);for(const r of document.querySelectorAll('#t tbody tr'))r.hidden=!n(r.textContent).includes(v)})}</script>`;
  write('hvit-jul/index.html', page({ depth: 1, path: 'hvit-jul/', title: `Hvit jul ${xYear}: sjansen i ${ranked.length} norske byer | ${cfg.siteName}`, desc: `Tabell over historisk sjanse for hvit jul i ${ranked.length} norske byer, med snødybde nå.`, body }));
}

// ---------- Hvit jul: stedssider ----------
for (const p of places) {
  const st = p.st;
  if (!st) continue;
  const near = places.filter((o) => o !== p && o.st).map((o) => ({ o, km: distKm(p, o) })).sort((a, b) => a.km - b.km).slice(0, 6);
  const status = xmasStatus(p);
  const pct = Math.round(st.pct);
  const trend = st.pct10 > st.pct + 8 ? 'oftere' : st.pct10 < st.pct - 8 ? 'sjeldnere' : 'omtrent like ofte';
  const snow = live.places[p.slug]?.snowNow;
  const f0 = (live.places[p.slug]?.forecast || [])[0];
  const sy = f0 ? SYM(f0.symbol) : null;
  const noteHtml = f0 || snow ? `<div class="now">${f0 ? `<div class="now-i">${ico(sy[0], sy[1])}<b>${r0(f0.temp)}°</b><span>${sy[2]}<small>Været nå</small></span></div>` : ''}${snow ? `<div class="now-i">${ico('ruler', 'w-snowd')}<b>${snow.cm}<em>cm</em></b><span>snø på bakken<small>${esc(snow.stationName || snow.station)}, ${fmtDateNo(new Date(snow.time)).replace(/ \d{4}$/, '')}</small></span></div>` : ''}</div>` : '';
  const reg = regionOf(p);
  const statusHtml = status ? `<section class="status card lvl-${status.level || 'na'}"><div class="status-head">${ico(status.level ? 'snowfall' : 'calendar')}<h2>${esc(status.head)}</h2></div><p>${status.text}</p>${status.days ? dayCards(status.days) : ''}</section>` : '';
  const faq = [
    [`Hvor stor er sjansen for hvit jul i ${p.name}?`, `Det var hvit jul i ${p.name} ${st.white} av ${st.n} julaftener med måling fra ${history.from} til ${history.to}, altså ${pct} %. De siste 10 årene var andelen ${Math.round(st.pct10)} %.`],
    [`Når kom den siste hvite julen i ${p.name}?`, st.lastWhite ? `Siste julaften med minst ${MIN} cm snø var i ${st.lastWhite.year}, med ${st.lastWhite.cm} cm.` : `Det var ingen hvit jul i perioden ${history.from}–${history.to}.`],
    [`Når kommer værprognosen for julaften?`, `MET sine prognoser går omtrent ni dager fram i tid, så prognosen for julaften dukker opp rundt 15. desember. Siden oppdateres fire ganger i døgnet.`],
    [`Hva regnes som hvit jul?`, `Her regnes det som hvit jul når det ligger minst ${MIN} cm snø på bakken ved morgenmålingen julaften, målt ved nærmeste målestasjon.`],
  ];
  faq.push([`Hvorfor brukes målestasjonen ${st.station ? st.station.name : 'i nærheten'}?`, `Tallene bygger på snødybde målt julaften ved ${st.station ? `${st.station.name}, ${st.station.km} km unna` : 'nærmeste målestasjon'}. Mangler stasjonen et år, bruker vi neste stasjon innen 35 km. Høyde over havet betyr mye: et nabolag høyere opp kan ha snø selv om stasjonen har bar bakke.`]);
  const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs" data-visit="${p.slug}"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'hvit-jul/')}">Hvit jul</a> / ${reg ? `<a href="${url(2, `hvit-jul/fylke/${reg.slug}/`)}">${esc(reg.name)}</a> / ` : ''}${esc(p.name)}</p>
<h1>Blir det hvit jul i ${esc(p.name)} i ${xYear}?</h1>
<div class="answer card">${gauge(pct, 100, '%')}<div><p class="verdict">${verdict(pct)}</p><p><b>${st.white} av ${st.n} julaftener</b> med måling siden ${history.from} hadde minst ${MIN} cm snø i ${esc(p.name)}. ${esc(p.name)} er nummer ${p.rank} av ${ranked.length} steder.</p><div class="actions">${shareBtn('nb')}</div></div></div>
${noteHtml}
${statusHtml}
${tiles(p, st)}
<div class="facts">
<div class="fact"><b>${Math.round(st.pct10)} %</b><span>siste 10 år, ${trend === 'omtrent like ofte' ? 'omtrent som før' : trend + ' enn før'}</span></div>
<div class="fact"><b>${st.max.cm} cm</b><span>mest snø julaften (${st.max.year})</span></div>
<div class="fact"><b>${st.lastWhite ? st.lastWhite.year : 'Ingen'}</b><span>siste hvite jul</span></div>
<div class="fact"><b>${st.dryStreak} år</b><span>lengste periode uten${st.dryEnd ? ` (til ${st.dryEnd})` : ''}</span></div>
</div>
${(() => {
    const ap = aurAll.find((x) => x.p.slug === p.slug);
    if (!ap || (p.lat < AURORA_LAT && ap.best.score < 25)) return '';
    const a = ap.best;
    return `<h2>Mer for ${esc(p.name)}</h2>
<a class="more-q" href="${url(2, `nordlys/${ap.p.slug}/`)}"><span class="when night">I kveld</span>${ico('aurora', 'c-green')}<span class="mq-t"><strong>Blir det nordlys?</strong><span>${a.score > 0 ? `${labelNo(a.score)}: best rundt kl. ${fmtTime(a.t)}, med ${a.cloud} % skydekke.` : 'Skyer eller lys stenger utsikten i kveld.'}</span></span><span class="mq-n">${a.score}<small>/100</small></span></a>`;
  })()}
${(() => {
    if (!p.ny || !nyeSeason) return '';
    const ap = aurAll.find((x) => x.p.slug === p.slug);
    const shown = ap && !(p.lat < AURORA_LAT && ap.best.score < 25);
    return `${shown ? '' : `<h2>Mer for ${esc(p.name)}</h2>`}<a class="more-q" style="margin-top:10px" href="${url(2, `nyttarsaften/${p.slug}/`)}"><span class="when">${daysToNye} dager til nyttår</span>${ico('firework', 'c-sun')}<span class="mq-t"><strong>Blir det fint på nyttårsaften?</strong><span>${p.ny.fine} av ${p.ny.n} nyttårsnetter var tørre og med lite vind.</span></span><span class="mq-n">${Math.round(p.ny.pct)}<small>%</small></span></a>`;
  })()}
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `hvit-jul/${o.slug}/`)}">${ring(o.st.pct)}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${Math.round(o.st.pct)} %</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
<p class="small" style="margin-top:14px"><a href="${url(2, 'om/')}">Les mer om metoden</a></p>
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
  write(`hvit-jul/${p.slug}/index.html`, page({
    depth: 2, path: `hvit-jul/${p.slug}/`, title: `Blir det hvit jul i ${p.name} i ${xYear}? Sjansen er ${pct} %`,
    desc: `Det var hvit jul i ${p.name} ${st.white} av ${st.n} julaftener med måling siden ${history.from}. Se snødybden julaften år for år og prognosen fram mot jul.`,
    body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }, crumbsLd([['Forside', ''], ['Hvit jul', 'hvit-jul/'], ...(reg ? [[reg.name, `hvit-jul/fylke/${reg.slug}/`]] : []), [p.name, `hvit-jul/${p.slug}/`]])],
  }));
}

// ---------- Hvit jul: fylkessider ----------
for (const r of regions) {
  const avg = Math.round(r.list.reduce((a, p) => a + p.st.pct, 0) / r.list.length);
  const top = r.list[0], low = r.list[r.list.length - 1];
  const others = regions.filter((o) => o !== r);
  const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(3, '')}">Forside</a> / <a href="${url(3, 'hvit-jul/')}">Hvit jul</a> / ${esc(r.name)}</p>
<h1>Blir det hvit jul i ${esc(r.name)} i ${xYear}?</h1>
<div class="answer card">${gauge(avg, 100, '%')}<div><p class="verdict">${verdict(avg)}</p><p>Stedene i ${esc(r.name)} har i snitt hatt <b>hvit jul ${avg} % av julaftenene</b> siden ${history.from}. Størst sjanse har ${esc(top.name)} (${Math.round(top.st.pct)} %), minst har ${esc(low.name)} (${Math.round(low.st.pct)} %).</p><div class="actions">${shareBtn('nb')}</div></div></div>
<div class="card" style="padding:22px 24px 12px"><h2 style="margin:0 0 6px;font-size:22px">Alle steder i ${esc(r.name)}</h2>
<ol class="rank">${r.list.map((p) => { const s = live.places[p.slug]?.snowNow; return `<li><a href="${url(3, `hvit-jul/${p.slug}/`)}">${esc(p.name)}</a><span class="meter"><i style="width:${p.st.pct.toFixed(0)}%"></i></span><span class="num">${pctFmt(p.st.pct)}</span></li>`; }).join('')}</ol></div>
<h2>Andre fylker</h2>
<ul class="chips">${others.map((o) => `<li><a href="${url(3, `hvit-jul/fylke/${o.slug}/`)}">${esc(o.name)}</a></li>`).join('')}</ul>
</div>`;
  write(`hvit-jul/fylke/${r.slug}/index.html`, page({
    depth: 3, path: `hvit-jul/fylke/${r.slug}/`, title: `Hvit jul i ${r.name} ${xYear}: sjansen i ${r.list.length} byer og steder | ${cfg.siteName}`,
    desc: `Se sjansen for hvit jul i ${r.name}. Størst sjanse har ${top.name} med ${Math.round(top.st.pct)} %, basert på snømålinger julaften siden ${history.from}.`,
    body, jsonld: [crumbsLd([['Forside', ''], ['Hvit jul', 'hvit-jul/'], [r.name, `hvit-jul/fylke/${r.slug}/`]])],
  }));
}

// ---------- Nyttårsaften ----------
function nyeStatus(p) {
  const WL = nyttar.windLimit, PL = nyttar.precipLimit;
  const target = Date.UTC(today.y, 11, 31, 23);
  const fc = live.places[p.slug]?.forecast || [];
  let f = null, best = 3 * 3600000 + 1;
  for (const x of fc) { const d = Math.abs(new Date(x.t).getTime() - target); if (d < best) { best = d; f = x; } }
  if (f && daysToNye >= 0) {
    const precip = f.hours > 1 ? f.precip / f.hours * 2 : f.precip * 2;
    const wet = precip >= PL, windy = typeof f.wind === 'number' && f.wind >= WL;
    const head = !wet && !windy ? 'Ser bra ut for fyrverkeri' : windy ? 'Meldt mye vind ved midnatt' : 'Meldt nedbør ved midnatt';
    const windTxt = typeof f.wind === 'number' ? `${fmt1(f.wind)} m/s vind og ` : '';
    return { head, icon: !wet && !windy ? 'firework' : windy ? 'wind' : f.temp <= 0.5 ? 'snowfall' : 'rain', level: !wet && !windy ? 'høy' : 'lav', text: `Prognosen for midnatt: ${r0(f.temp)} °C, ${windTxt}${wet ? 'nedbør' : 'oppholdsvær'}. Den kan endre seg, og siden oppdateres fire ganger i døgnet.` };
  }
  if (!nyeSeason) return null;
  return { head: `${daysToNye} dager til nyttårsaften`, icon: 'calendar', level: null, text: 'Prognosen for midnatt kommer rundt 22. desember. Til da er historikken det beste du har.' };
}
const nyAll = (st) => { const all = []; for (let y = nyttar.from; y <= nyttar.to; y++) all.push(st.years.find((r) => r.year === y) || { year: y, na: true }); return all; };
function nyTiles(p, st) {
  const WL = nyttar.windLimit;
  const cells = nyAll(st).map((r) => {
    if (r.na) return `<li class="tile na" title="${r.year}: ingen måling"><b>${r.year}</b>–</li>`;
    const fine = !r.wet && !r.windy;
    const icon = fine ? 'firework' : r.windy && !r.wet ? 'wind' : r.snow ? 'snowfall' : 'rain';
    const txt = r.wet && !r.windy ? `${fmt1(r.precip)} mm` : `${fmt1(r.wind)} m/s`;
    return `<li class="tile${fine ? ' w' : ''}" title="${r.year}: ${fmt1(r.wind)} m/s, ${fmt1(r.precip)} mm${r.temp !== null ? `, ${r0(r.temp)} °C` : ''}">${ico(icon)}<b>${r.year}</b>${txt}</li>`;
  }).join('');
  return `<section class="years" aria-label="Været ved midnatt nyttårsaften per år">
<h2>${nyAll(st).length} nyttårsnetter i ${esc(p.name)}</h2>
<ul class="tiles" style="list-style:none;margin:0;padding:0">${cells}</ul>
<div class="legend"><span><i class="w"></i>Fint fyrverkerivær</span><span><i></i>Nedbør eller mye vind</span><span><i class="na"></i>Ingen måling</span><span>Tallet er vinden ved midnatt, eller nedbøren hvis det regnet eller snødde.</span></div>
</section>`;
}
if (nyttar && nyRanked.length) {
  const WL = nyttar.windLimit;
  const top = nyRanked.slice(0, 8), bottom = nyRanked.slice(-8).reverse();
  const list = (xs, low) => `<ol class="rank${low ? ' low' : ''}">${xs.map((p) => `<li><a href="${url(1, `nyttarsaften/${p.slug}/`)}">${esc(p.name)}</a><span class="meter"><i style="width:${p.ny.pct.toFixed(0)}%"></i></span><span class="num">${pctFmt(p.ny.pct)}</span></li>`).join('')}</ol>`;
  const body = `<section class="hero"><div class="wrap" style="padding-bottom:clamp(32px,5vw,56px)">
<p class="kicker" style="color:var(--nightSoft)">${nyeSeason ? `${daysToNye} dager til nyttårsaften` : 'Nyttårsaften'}</p>
<h1>Blir det fint vær på nyttårsaften?</h1>
<p class="lead">Se hvor ofte det har vært tørt og lite vind ved midnatt der du bor.</p>
</div></section>
<section class="band"><div class="wrap grid2">
<div class="card"><h2>Oftest fint fyrverkerivær</h2>${list(top)}</div>
<div class="card"><h2>Sjeldnest fint fyrverkerivær</h2>${list(bottom, true)}</div>
</div>
<div class="wrap"><h2>Alle steder</h2>
<ul class="chips">${[...nyRanked].sort((a, b) => a.name.localeCompare(b.name, 'nb')).map((p) => `<li><a href="${url(1, `nyttarsaften/${p.slug}/`)}">${esc(p.name)} <span class="small">${Math.round(p.ny.pct)} %</span></a></li>`).join('')}</ul>
<p class="method" style="margin-top:28px">Fint fyrverkerivær betyr oppholdsvær fra kl. 23 til 01 og under ${WL} m/s vind ved midnatt, målt ved nærmeste målestasjon hver nyttårsaften siden ${nyttar.from}. <a href="${url(1, 'om/')}">Les mer om tallene</a></p>
</div></section>`;
  write('nyttarsaften/index.html', page({ depth: 1, path: 'nyttarsaften/', nav: 'nyttar', title: `Blir det fint vær på nyttårsaften ${today.y}? Se sjansen der du bor | ${cfg.siteName}`, desc: `Se hvor ofte det har vært tørt og lite vind ved midnatt nyttårsaften i ${nyRanked.length} norske byer, og følg prognosen fram mot nyttår.`, body }));

  for (const p of nyRanked) {
    const st = p.ny, pct = Math.round(st.pct);
    const ns = nyeStatus(p);
    const near = nyRanked.filter((o) => o !== p).map((o) => ({ o, km: distKm(p, o) })).sort((a, b) => a.km - b.km).slice(0, 6);
    const faq = [
      [`Hvor ofte er det fint fyrverkerivær i ${p.name} nyttårsaften?`, `Det var tørt og under ${WL} m/s vind ved midnatt ${st.fine} av ${st.n} nyttårsnetter med måling fra ${nyttar.from} til ${nyttar.to}, altså ${pct} %.`],
      ['Hva regnes som fint fyrverkerivær?', `Oppholdsvær fra kl. 23 til 01, altså under ${String(nyttar.precipLimit).replace('.', ',')} mm nedbør, og under ${WL} m/s vind ved midnatt. Med mer vind enn dette blåser raketter og røyk lett av gårde.`],
      [`Hvor ofte snør det nyttårsaften i ${p.name}?`, `Det snødde ved midnatt ${st.snow} av ${st.n} nyttårsnetter med måling. Regn eller sludd kom ${st.wet - st.snow} ganger.`],
      ['Når kommer prognosen for nyttårsaften?', 'MET sine prognoser går omtrent ni dager fram i tid, så prognosen for midnatt kommer rundt 22. desember. Siden oppdateres fire ganger i døgnet.'],
      ['Hvilken målestasjon brukes?', `Vind og nedbør kommer fra nærmeste målestasjon innen 35 km som har målt det aktuelle året${st.station ? `, oftest ${st.station.name} (${st.station.km} km unna)` : ''}.`],
    ];
    const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'nyttarsaften/')}">Nyttårsaften</a> / ${esc(p.name)}</p>
<h1>Blir det fint vær på nyttårsaften i ${esc(p.name)}?</h1>
<div class="answer card">${gauge(pct, 100, '%')}<div><p class="verdict">${verdict(pct)}</p><p><b>${st.fine} av ${st.n} nyttårsnetter</b> siden ${nyttar.from} var det tørt og under ${WL} m/s vind ved midnatt i ${esc(p.name)}.</p><div class="actions">${shareBtn('nb')}</div></div></div>
${ns ? `<section class="status card lvl-${ns.level || 'na'}"><div class="status-head">${ico(ns.icon)}<h2>${esc(ns.head)}</h2></div><p>${ns.text}</p></section>` : ''}
${nyTiles(p, st)}
<div class="facts">
<div class="fact"><b>${Math.round(((st.n - st.wet) / st.n) * 100)} %</b><span>tørt ved midnatt</span></div>
<div class="fact"><b>${Math.round(((st.n - st.windy) / st.n) * 100)} %</b><span>under ${WL} m/s vind</span></div>
<div class="fact"><b>${st.avgTemp !== null ? r0(st.avgTemp) + '°' : '–'}</b><span>snittemperatur ved midnatt</span></div>
<div class="fact"><b>${st.lastFine ? st.lastFine.year : 'Ingen'}</b><span>sist det var fint fyrverkerivær</span></div>
</div>
${p.st && daysToXmas >= 0 && daysToXmas <= 40 ? `<h2>Mer for ${esc(p.name)}</h2>
<a class="more-q" href="${url(2, `hvit-jul/${p.slug}/`)}"><span class="when">${daysToXmas} dager til jul</span>${ico('snow', 'c-blue')}<span class="mq-t"><strong>Blir det hvit jul?</strong><span>${p.st.white} av ${p.st.n} julaftener med måling hadde snø.</span></span><span class="mq-n">${Math.round(p.st.pct)}<small>%</small></span></a>` : ''}
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `nyttarsaften/${o.slug}/`)}">${ring(o.ny.pct)}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${Math.round(o.ny.pct)} %</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
    write(`nyttarsaften/${p.slug}/index.html`, page({
      depth: 2, path: `nyttarsaften/${p.slug}/`, nav: 'nyttar', title: `Blir det fint vær på nyttårsaften i ${p.name}? Sjansen er ${pct} %`,
      desc: `Det var tørt og lite vind ved midnatt i ${p.name} ${st.fine} av ${st.n} nyttårsnetter siden ${nyttar.from}. Se været år for år og prognosen for midnatt.`,
      body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }, crumbsLd([['Forside', ''], ['Nyttårsaften', 'nyttarsaften/'], [p.name, `nyttarsaften/${p.slug}/`]])],
    }));
  }
}

// ---------- Skiføre ----------
if (ski && skiRanked.length) {
  const M = ski.minCm;
  const vfTxt = `${dayMonth(vfStart)}–${dayMonth(vfEnd)}`, paTxt = `${dayMonth(paStart)}–${dayMonth(paEnd)}`;
  const fWord = skiFocus === 'vf' ? 'vinterferien' : 'påsken';
  const seasonLbl = (y) => `${String(y - 1).slice(2)}/${String(y).slice(2)}`;
  const monthCols = (() => { const out = []; let last = -1; for (let k = 0; k < ski.weeks; k++) { const m = new Date(Date.UTC(2025, 11, 1) + k * 7 * 864e5).getUTCMonth(); out.push(m !== last ? MONTHS_SHORT[m].replace('.', '') : ''); last = m; } return out; })();
  const weekBars = (st) => `<div class="sk-bars" role="img" aria-label="Sjansen for skiføre uke for uke fra desember til april">${st.weeks.map((w, k) => `<span title="Uka fra ${weekLabel(k)}: ${w ? Math.round(w.pct) + ' %' : 'for få målinger'}"><i style="height:${w ? Math.max(2, Math.round(w.pct)) : 0}%"></i></span>`).join('')}</div>
<div class="sk-axis">${monthCols.map((m) => `<span>${m}</span>`).join('')}</div>`;
  const grid = (st) => `<div class="sk-grid" role="img" aria-label="Snødybde uke for uke for hver sesong">${[...st.seasons].reverse().map((x) => `<div class="sk-row"><b>${seasonLbl(x.s)}</b>${x.w.map((v, k) => `<i class="${v === null ? 'na' : v >= M ? 'w' : v > 0 ? 'p' : ''}" title="${seasonLbl(x.s)}, uka fra ${weekLabel(k)}: ${v === null ? 'ingen måling' : v + ' cm'}"></i>`).join('')}</div>`).join('')}</div>
<div class="sk-axis sk-axis2"><span></span>${monthCols.map((m) => `<span>${m}</span>`).join('')}</div>`;
  const list = (xs, key, low) => `<ol class="rank${low ? ' low' : ''}">${xs.map((p) => `<li><a href="${url(1, `skifore/${p.slug}/`)}">${esc(p.name)}</a><span class="meter"><i style="width:${p.ski[key].pct.toFixed(0)}%"></i></span><span class="num">${pctFmt(p.ski[key].pct)}</span></li>`).join('')}</ol>`;
  const byVf = [...skiRanked].sort((a, b) => b.ski.vf.pct - a.ski.vf.pct), byPa = [...skiRanked].sort((a, b) => b.ski.pa.pct - a.ski.pa.pct);
  const idx = `<section class="hero hero-ski"><div class="wrap" style="padding-bottom:clamp(32px,5vw,56px)">
<p class="kicker" style="color:var(--nightSoft)">${esc(QUESTIONS.find((q) => q.key === 'ski').when())}</p>
<h1>Blir det skiføre?</h1>
<p class="lead">Se hvor ofte det har vært nok snø til ski der du bor, uke for uke fra desember til april, og i vinterferien og påsken.</p>
${searchBox('q')}
</div></section>
<section class="band"><div class="wrap grid2">
<div class="flat"><h2>Best i vinterferien</h2><p class="small">Uke 8 og 9, ${vfTxt} ${skiSeason}</p>${list(byVf.slice(0, 8), 'vf')}</div>
<div class="flat"><h2>Best i påsken</h2><p class="small">${paTxt} ${skiSeason}</p>${list(byPa.slice(0, 8), 'pa')}</div>
</div>
<div class="wrap"><h2>Alle steder</h2>
<ul class="chips">${[...skiRanked].sort((a, b) => a.name.localeCompare(b.name, 'nb')).map((p) => `<li><a href="${url(1, `skifore/${p.slug}/`)}">${esc(p.name)} <span class="small">${Math.round(p.ski[skiFocus].pct)} %</span></a></li>`).join('')}</ul>
<p class="small" style="margin-top:10px">Prosenten gjelder ${fWord}.</p>
<p class="method" style="margin-top:28px">Skiføre betyr minst ${M} cm snø ved nærmeste målestasjon, målt hver dag fra desember til april siden ${ski.from}. Stasjonene står som regel i byen. I marka og på fjellet er det ofte mer snø. <a href="${url(1, 'om/')}">Les mer om tallene</a></p>
</div></section>`;
  write('skifore/index.html', page({ depth: 1, path: 'skifore/', nav: 'ski', title: `Blir det skiføre i vinterferien og påsken ${skiSeason}? | ${cfg.siteName}`, desc: `Se hvor ofte det har vært skiføre i ${skiRanked.length} norske byer, uke for uke gjennom vinteren, i vinterferien og i påsken.`, body: idx }));

  for (const p of skiRanked) {
    const st = p.ski, F = st[skiFocus], pct = Math.round(F.pct);
    const snow = live.places[p.slug]?.snowNow;
    const fc = (live.places[p.slug]?.forecast || []).filter((x) => { const t = new Date(x.t).getTime(); return t > now.getTime() && t <= now.getTime() + 7 * 864e5; });
    const snowMm = Math.round(fc.filter((x) => x.temp <= 0.5).reduce((a, x) => a + (x.precip || 0), 0));
    const inSeason = QUESTIONS.find((q) => q.key === 'ski').active();
    const near = skiRanked.filter((o) => o !== p).map((o) => ({ o, km: distKm(p, o) })).sort((a, b) => a.km - b.km).slice(0, 6);
    const best = st.weeks[st.bestK];
    const faq = [
      [`Hvor ofte er det skiføre i ${p.name} i ${fWord}?`, `Det lå minst ${M} cm snø ved målestasjonen i ${fWord} ${F.ok} av ${F.n} sesonger fra ${ski.from} til ${ski.to}, altså ${pct} %.`],
      ['Hva regnes som skiføre?', `Minst ${M} cm snø på bakken ved målestasjonen. Det holder til langrenn i lysløype og på jorder. I marka og på fjellet er det ofte mer snø enn ved stasjonen.`],
      [`Når er vinterferien og påsken ${skiSeason}?`, `Vinterferien er uke 8 eller 9, ${vfTxt}, avhengig av kommune. Påsken er ${paTxt}, med påskedag ${dayMonth(paskeDag)}.`],
      [`Når er snøen best i ${p.name}?`, best ? `Uka fra ${weekLabel(st.bestK)} har oftest skiføre, ${Math.round(best.pct)} % av sesongene. En vanlig sesong har ${st.len} uker med skiføre.` : 'Det finnes for få målinger til å si det.'],
      ['Hvilken målestasjon brukes?', `Snødybden kommer fra nærmeste stasjon innen 35 km som har målt den dagen${st.station ? `, oftest ${st.station.name} (${st.station.km} km unna, ${st.station.masl} moh.)` : ''}.`],
    ];
    const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'skifore/')}">Skiføre</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>Blir det skiføre i ${esc(p.name)}?</h1>
<div class="answer card">${gauge(pct, 100, '%')}<div><p class="verdict">${verdict(pct)}</p><p><b>${F.ok} av ${F.n} ${skiFocus === 'vf' ? 'vinterferier' : 'påsker'}</b> siden ${ski.from} lå det minst ${M} cm snø ved målestasjonen i ${esc(p.name)}.</p><div class="actions">${shareBtn('nb')}</div></div></div>
${inSeason && (snow || fc.length) ? `<section class="status card"><div class="status-head">${ico('snow')}<h2>${snow ? `${snow.cm} cm snø nå` : 'Snø nå'}</h2></div><p>${snow ? `Målt ved ${esc(p.st?.station?.name || 'nærmeste stasjon')} ${fmtDateTimeNo(new Date(snow.time))}. ${snow.cm >= M ? 'Det er nok til skiføre.' : `Det trengs minst ${M} cm for skiføre.`} ` : ''}${fc.length ? (snowMm > 0 ? `Prognosen viser rundt ${snowMm} mm nedbør som snø de neste sju dagene.` : 'Prognosen viser ingen snø av betydning de neste sju dagene.') : ''}</p></section>` : ''}
<div class="facts">
<div class="fact"><b>${Math.round(st.vf.pct)} %</b><span>skiføre i vinterferien</span></div>
<div class="fact"><b>${Math.round(st.pa.pct)} %</b><span>skiføre i påsken</span></div>
<div class="fact"><b>${st.len} uker</b><span>skiføre i en vanlig vinter</span></div>
<div class="fact"><b>${best ? weekLabel(st.bestK) : '–'}</b><span>uka med oftest skiføre</span></div>
</div>
<section><h2>Sjansen uke for uke</h2>${weekBars(st)}</section>
<section><h2>${st.n} vintrer i ${esc(p.name)}</h2>${grid(st)}
<div class="legend"><span><i class="sk-w"></i>Minst ${M} cm</span><span><i class="sk-p"></i>Litt snø</span><span><i></i>Bart</span><span><i class="na"></i>Ingen måling</span></div>
<p class="small" style="margin-top:10px">Hver rad er én vinter, hver rute én uke fra 1. desember. Stasjonen står ${st.station ? `${st.station.masl} moh` : 'som regel i byen'}. I marka og på fjellet er det ofte mer snø.</p></section>
${p.st ? `<h2>Mer for ${esc(p.name)}</h2>
<a class="more-q" href="${url(2, `hvit-jul/${p.slug}/`)}">${ico('snow', 'c-jul')}<span class="mq-t"><strong>Blir det hvit jul?</strong><span>${p.st.white} av ${p.st.n} julaftener med måling hadde snø.</span></span><span class="mq-n">${Math.round(p.st.pct)}<small>%</small></span></a>` : ''}
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `skifore/${o.slug}/`)}">${ring(o.ski[skiFocus].pct)}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${Math.round(o.ski[skiFocus].pct)} %</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
    write(`skifore/${p.slug}/index.html`, page({
      depth: 2, path: `skifore/${p.slug}/`, nav: 'ski', title: `Blir det skiføre i ${p.name} i ${fWord}? Sjansen er ${pct} %`,
      desc: `Det har vært skiføre i ${p.name} i ${fWord} ${F.ok} av ${F.n} vintrer. Se snøen uke for uke fra desember til april.`,
      body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }, crumbsLd([['Forside', ''], ['Skiføre', 'skifore/'], [p.name, `skifore/${p.slug}/`]])],
    }));
  }
}

// ---------- Nordlys ----------
function kpAt(t) {
  const list = live.kp || [];
  let v = list.length ? list[list.length - 1].kp : 2;
  for (const k of list) if (new Date(k.t) <= t) v = k.kp;
  return v;
}
function hourScores(p, fc = live.aurora[p.slug]?.forecast || []) {
  const need = p.lat > 75 ? 1 : Math.max(0, (70 - p.lat) / 2.5) + (p.lat < AURORA_LAT ? 1 : 0);
  return fc.filter((f) => new Date(f.t) >= new Date(now.getTime() - 1800000)).slice(0, 18).map((f) => {
    const t = new Date(f.t);
    const elev = sunElevation(t, p.lat, p.lon);
    const darkF = elev < -12 ? 1 : elev < -6 ? 0.6 : elev < -4 ? 0.25 : 0;
    const kp = kpAt(t);
    const kpF = clamp(0.3 + (kp - need) * 0.22, 0, 1);
    const score = Math.round(100 * darkF * (1 - f.cloud / 100) * kpF);
    return { t, elev, light: elev < -12 ? 'dark' : elev < -4 ? 'twi' : 'day', cloud: Math.round(f.cloud), kp, score };
  });
}
function auroraTonight() {
  return auroraPlaces.map((p) => {
    const hours = hourScores(p);
    const best = hours.reduce((a, b) => (b.score > a.score ? b : a), hours[0] || { score: 0, t: now, cloud: 100 });
    return { p, hours, best };
  }).sort((a, b) => b.best.score - a.best.score);
}
// Nordlys i kveld for et hvit jul-sted (bare der nordlys er aktuelt: Trøndelag og nordover).
function auroraAt(p) {
  if (p.lat < AURORA_LAT) return null;
  const hours = hourScores(p, live.places[p.slug]?.forecast || []);
  if (!hours.length) return null;
  return hours.reduce((a, b) => (b.score > a.score ? b : a), hours[0]);
}
const label = (s) => (s >= 50 ? 'Good chance' : s >= 25 ? 'Possible' : s > 0 ? 'Low chance' : 'Unlikely');
const lightTxt = { dark: 'Dark', twi: 'Twilight', day: 'Daylight' };

{
  const all = auroraTonight();
  const kpRows = (live.kp || []).filter((k) => new Date(k.t) >= new Date(now.getTime() - 3 * 3600000)).slice(0, 16);
  const kpChart = kpRows.length ? `<div class="kp" aria-label="Kp forecast">${kpRows.map((k) => `<i class="${k.kp >= 5 ? 'hi' : ''}" style="height:${clamp((k.kp / 9) * 100, 4, 100).toFixed(0)}%" title="${fmtDateEn(new Date(k.t))}: Kp ${k.kp}"></i>`).join('')}</div>
<div class="axis" aria-hidden="true">${kpRows.map((k) => `<span>${fmtHourEn(new Date(k.t)).slice(0, 2)}</span>`).join('')}</div>
<p class="small">Next ${kpRows.length * 3} hours in 3-hour steps, from ${fmtDateEn(new Date(kpRows[0].t))}. Hours shown in Norway time. Highest: Kp ${Math.max(...kpRows.map((k) => k.kp)).toFixed(1)}. Purple bars mark storm level (Kp 5+).</p>` : '';
  const body = `<section class="hero"><div class="wrap" style="padding-bottom:clamp(28px,4vw,48px)">
<h1>Northern lights forecast for Norway tonight</h1>
<p>An hour-by-hour score for ${all.length} aurora spots, combining cloud cover, darkness and geomagnetic activity. Updated four times a day.</p>
</div></section>
<section class="band"><div class="wrap">
<h2>Best places tonight</h2>
<div class="cards">${all.map(({ p, best }) => `<a class="place" href="${url(2, `en/northern-lights/${p.slug}/`)}"><span class="small">${esc(p.area)}</span><br><strong style="font-size:19px">${esc(p.name)}</strong><br><b>${best.score}</b> <span class="small">/ 100 · ${label(best.score)}</span><br><span class="small">${best.score > 0 ? `Best around ${fmtHourEn(best.t)}, ${best.cloud}% cloud` : 'Clouds or daylight block the view'}</span></a>`).join('')}</div>
<h2 style="margin-top:36px">Aurora activity (Kp index)</h2>
${kpChart}
<h2 style="margin-top:28px">How the score works</h2>
<p>Each hour gets a score from 0 to 100. It is high only when three things line up: the sky is dark, there are few clouds, and the Kp index is strong enough for that latitude. Clouds are usually the deciding factor in Northern Norway, so a 40-minute drive inland can turn a 10 into a 60.</p>
<p class="small">The score is an indicator, not a guarantee. Aurora can appear at low Kp and stay away at high Kp.</p>
</div></section>`;
  write('en/northern-lights/index.html', page({ depth: 2, path: 'en/northern-lights/', lang: 'en', night: true, nav: 'nordlys', title: `Northern lights forecast Norway tonight: Tromsø, Lofoten, Alta | ${cfg.siteName}`, desc: `Hour-by-hour aurora score for ${all.length} places in Northern Norway, combining clouds, darkness and the Kp index.`, body }));

  for (const { p, hours, best } of all) {
    const others = all.filter((a) => a.p !== p).slice(0, 4);
    const faq = [
      [`Can I see the northern lights in ${p.name} tonight?`, best.score > 0 ? `Tonight's best score in ${p.name} is ${best.score} out of 100 around ${fmtHourEn(best.t)} (Norway time), with ${best.cloud}% cloud cover. ${label(best.score)}.` : `Tonight looks unlikely in ${p.name} because of cloud cover or daylight. Check the other places below.`],
      [`When is aurora season in ${p.name}?`, p.lat > 75 ? `On Svalbard the aurora season runs from November to February, when the polar night means darkness around the clock.` : `From late August to early April, whenever the sky is dark and clear. Mid-winter gives the longest dark hours.`],
      [`What Kp index do I need in ${p.name}?`, p.lat > 75 ? `Svalbard lies north of the main auroral oval, so even low Kp values can give aurora, often in the middle of the day during polar night.` : `At this latitude a Kp of about ${Math.max(0, (70 - p.lat) / 2.5).toFixed(0)}–${Math.max(1, (70 - p.lat) / 2.5 + 2).toFixed(0)} is usually enough. Clear skies matter more than a high Kp.`],
    ];
    const body = `<div class="wrap">
<p class="crumbs"><a href="${url(3, 'en/northern-lights/')}">Northern lights</a> / ${esc(p.name)}</p>
<h1>Northern lights in ${esc(p.name)} tonight</h1>
<div class="answer card">${gauge(best.score, 100, '/100')}<div><p class="verdict">${label(best.score)}</p><p> ${best.score > 0 ? `Best chance around ${fmtHourEn(best.t)} (Norway time), with ${best.cloud}% cloud cover and Kp ${best.kp.toFixed(1)}.` : 'Clouds or daylight block the view in the next 18 hours.'} ${esc(p.note)}</p>${shareBtn('en')}</div></div>
<h2>Hour by hour</h2>
<ul class="hours">${hours.map((h) => `<li class="${h === best && h.score > 0 ? 'best' : ''}"><span class="num">${fmtHourEn(h.t)}</span><span><span class="tag ${h.light}">${lightTxt[h.light]}</span></span><span class="cl">${h.cloud}% cloud</span><span class="meter" aria-label="Score ${h.score}"><i style="width:${h.score}%"></i></span><span class="num">${h.score}</span></li>`).join('')}</ul>
<p class="small" style="margin-top:10px">Times in Norway time. Darkness is calculated from the sun's position. Cloud cover from MET Norway's forecast for ${p.lat.toFixed(2)}°N, ${p.lon.toFixed(2)}°E.</p>
<h2 style="margin-top:28px">Better odds elsewhere tonight?</h2>
<ul class="chips">${others.map((o) => `<li><a href="${url(3, `en/northern-lights/${o.p.slug}/`)}">${esc(o.p.name)} <span class="small">${o.best.score}/100</span></a></li>`).join('')}</ul>
<h2 style="margin-top:28px">Questions</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
</div>`;
    write(`en/northern-lights/${p.slug}/index.html`, page({ depth: 3, path: `en/northern-lights/${p.slug}/`, lang: 'en', night: true, nav: 'nordlys', title: `Northern lights ${p.name} tonight: aurora forecast | ${cfg.siteName}`, desc: `Will you see the northern lights in ${p.name} tonight? Hourly aurora score from cloud cover, darkness and the Kp index.`, body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] }));
  }
}

// ---------- Nordlys (norsk) ----------
{
  const all = aurAll;
  const north = all.filter((a) => a.p.lat >= AURORA_LAT), south = all.filter((a) => a.p.lat < AURORA_LAT);
  const lightNo = { dark: 'Mørkt', twi: 'Skumring', day: 'Dagslys' };
  const hh = (t) => fmtTime(t);
  const body = `<section class="hero"><div class="wrap" style="padding-bottom:clamp(28px,4vw,48px)">
<h1>Blir det nordlys i kveld?</h1>
<p>Sjansen for nordlys time for time på ${all.length} steder, ut fra skyer, mørke og nordlysaktivitet. Best fra Trøndelag og nordover.</p>
</div></section>
<section class="band"><div class="wrap">
<h2 style="margin-top:0">Best i kveld</h2>
<div class="cards">${north.map(({ p, best }) => `<a class="place" href="${url(1, `nordlys/${p.slug}/`)}"><span class="small">${esc(p.area)}</span><br><strong style="font-size:19px">${esc(p.name)}</strong><br><b>${best.score}</b> <span class="small">/ 100 · ${labelNo(best.score)}</span><br><span class="small">${best.score > 0 ? `Best rundt kl. ${hh(best.t)}, ${best.cloud} % skydekke` : 'Skyer eller dagslys stenger utsikten'}</span></a>`).join('')}</div>
<h2>Resten av landet</h2>
<p>Her trengs en kraftig nordlysstorm, rundt Kp 5–6, og klar himmel mot nord. Når det skjer, stiger tallene under.</p>
<ul class="chips">${south.map((a) => `<li><a href="${url(1, `nordlys/${a.p.slug}/`)}">${esc(a.p.name)} <span class="small">${a.best.score}/100</span></a></li>`).join('')}</ul>
<h2>Slik regner vi ut poengsummen</h2>
<p>Hver time får en poengsum fra 0 til 100. Den blir bare høy når det er mørkt, lite skyer og nok nordlysaktivitet (Kp-indeks) for breddegraden. Skyene avgjør oftest, så en kort kjøretur innover i landet kan gi mye bedre sjanse.</p>
<p class="small">Poengsummen er en indikator, ikke en garanti. <a href="${url(1, 'en/northern-lights/')}">In English</a>.</p>
</div></section>`;
  write('nordlys/index.html', page({ depth: 1, path: 'nordlys/', nav: 'nordlys', night: true, title: `Blir det nordlys i kveld? Nordlysvarsel for hele Norge | ${cfg.siteName}`, desc: `Nordlysvarsel time for time for ${all.length} steder i hele Norge, basert på skydekke, mørke og Kp-indeks.`, body }));
  for (const { p, hours, best } of all) {
    const others = all.filter((a) => a.p !== p).slice(0, 4);
    const need = p.lat > 75 ? null : Math.max(0, (70 - p.lat) / 2.5) + (p.lat < AURORA_LAT ? 1 : 0);
    const faq = [
      [`Blir det nordlys i ${p.name} i kveld?`, best.score > 0 ? `Beste poengsum i ${p.name} i kveld er ${best.score} av 100 rundt kl. ${hh(best.t)}, med ${best.cloud} % skydekke. ${labelNo(best.score)}.` : `Det ser lite lovende ut i ${p.name} i kveld på grunn av skyer eller dagslys. Sjekk stedene under.`],
      [`Når er nordlyssesongen i ${p.name}?`, p.lat > 75 ? 'På Svalbard varer sesongen fra november til februar, når mørketida gir mørke hele døgnet.' : 'Fra slutten av august til begynnelsen av april, når himmelen er mørk og klar. Midtvinters gir flest mørke timer.'],
      [`Hvilken Kp-indeks trengs i ${p.name}?`, need === null ? 'Svalbard ligger nord for det vanlige nordlysbeltet, så også lav Kp kan gi nordlys, ofte midt på dagen i mørketida.' : `På denne breddegraden holder det vanligvis med Kp ${need.toFixed(0)}–${(need + 2).toFixed(0)}. Klar himmel betyr mer enn høy Kp.`],
    ];
    const body = `<div class="wrap">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'nordlys/')}">Nordlys</a> / ${esc(p.name)}</p>
<h1>Blir det nordlys i ${esc(p.name)} i kveld?</h1>
<div class="answer card">${gauge(best.score, 100, '/100')}<div><p class="verdict">${labelNo(best.score)}</p><p>${best.score > 0 ? `Best sjanse rundt kl. ${hh(best.t)}, med ${best.cloud} % skydekke og Kp ${best.kp.toFixed(1).replace('.', ',')}.` : 'Skyer eller dagslys stenger utsikten de neste 18 timene.'} ${esc(p.noteNo || '')}${p.lat < AURORA_LAT ? ` I ${esc(p.name)} er nordlys sjeldent: det krever en kraftig nordlysstorm, rundt Kp ${need.toFixed(0)} eller mer, og klar himmel mot nord.` : ''}</p>${shareBtn('nb')}</div></div>
<h2>Time for time</h2>
<ul class="hours">${hours.map((h) => `<li class="${h === best && h.score > 0 ? 'best' : ''}"><span class="num">${hh(h.t)}</span><span><span class="tag ${h.light}">${lightNo[h.light]}</span></span><span class="cl">${h.cloud} % skyer</span><span class="meter" aria-label="Poengsum ${h.score}"><i style="width:${h.score}%"></i></span><span class="num">${h.score}</span></li>`).join('')}</ul>
<p class="small" style="margin-top:10px">Norsk tid. Mørket er beregnet ut fra solens posisjon, og skydekket kommer fra MET sin prognose.${auroraPlaces.some((x) => x.slug === p.slug) ? ` <a href="${url(2, `en/northern-lights/${p.slug}/`)}">In English</a>.` : ''}</p>
${(() => {
      const xp = places.find((x) => x.slug === p.slug && x.st);
      if (!xp || daysToXmas < 0 || daysToXmas > 40) return '';
      return `<h2>Mer for ${esc(p.name)}</h2>
<a class="more-q" href="${url(2, `hvit-jul/${xp.slug}/`)}"><span class="when">${daysToXmas} dager til jul</span>${ico('snow', 'c-blue')}<span class="mq-t"><strong>Blir det hvit jul?</strong><span>${xp.st.white} av ${xp.st.n} julaftener med måling hadde snø.</span></span><span class="mq-n">${Math.round(xp.st.pct)}<small>%</small></span></a>`;
    })()}
${(() => { const m = nlmRanked.length && nlNearest(p); if (!m) return ''; return m.slug === p.slug ? `<p><a href="${url(2, `nordlys-maned/${p.slug}/`)}">Hvilken måned er best for nordlys i ${esc(p.name)}?</a> Svaret er ${MONTH_NAMES[m.nlm.best.m - 1]}.</p>` : `<p><a href="${url(2, `nordlys-maned/${m.slug}/`)}">Hvilken måned er best for nordlys?</a> Vi har ikke lange skymålinger for ${esc(p.name)}, men i ${esc(m.name)} (${Math.round(distKm(p, m))} km unna) er ${MONTH_NAMES[m.nlm.best.m - 1]} best.</p>`; })()}
<h2>Bedre sjanse et annet sted i kveld?</h2>
<ul class="chips">${others.map((o) => `<li><a href="${url(2, `nordlys/${o.p.slug}/`)}">${esc(o.p.name)} <span class="small">${o.best.score}/100</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
</div>`;
    write(`nordlys/${p.slug}/index.html`, page({ depth: 2, path: `nordlys/${p.slug}/`, nav: 'nordlys', night: true, title: `Blir det nordlys i ${p.name} i kveld? Nordlysvarsel | ${cfg.siteName}`, desc: `Se om det blir nordlys i ${p.name} i kveld, time for time, ut fra skydekke, mørke og Kp-indeks.`, body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] }));
  }
}

// ---------- Når blir det lysere? (sola tilbake i nord, korteste dag ellers) ----------
if (solAll.length) {
  const clock = (t) => fmtTime(new Date(t)).replace(':', '.');
  const yr = (t) => new Date(t).getUTCFullYear();
  const deg = (x) => `${fmt1(Math.abs(x))} grader`;
  const lightTxt = (p) => {
    const e = p.sol.noon.max;
    return e > -6 ? `Nei. Midt på dagen er sola bare ${deg(e)} under horisonten, så det er lyst nok til å se uten lykt en stund rundt kl. 12, ofte med blått lys og rosa himmel mot sør.`
      : e > -12 ? `Nesten. Midt på dagen er sola ${deg(e)} under horisonten. Det blir et blått skumringslys, men ikke lyst nok til å lese ute.`
      : `Ja, nesten. Midt på dagen er sola ${deg(e)} under horisonten, så det er mørkt store deler av døgnet.`;
  };
  const status = (p) => {
    const S = p.sol, d = solDays(p);
    if (todayUTC <= S.last.dayT) { const n = Math.round((S.last.dayT - todayUTC) / DAY); return { head: n ? `Mørketida starter om ${n + 1} dager` : 'Siste dag med sol i dag', text: `Siste dag med sol over horisonten er ${dmLong(S.last.dayT)}, med ${hm(S.last.mins)} sol. Deretter er sola borte i ${S.darkDays} dager.` }; }
    if (d > 0) return { head: `Sola kommer tilbake om ${d} ${d === 1 ? 'dag' : 'dager'}`, text: `Det er mørketid i ${esc(p.name)}. Sola var sist over horisonten ${dmLong(S.last.dayT)}, og kommer tilbake ${dmLong(S.back.dayT)}.` };
    if (d === 0) return { head: 'Sola er tilbake i dag', text: `Sola er over horisonten fra kl. ${clock(S.back.rise)} til ${clock(S.back.set)}.` };
    const t = sunDay(p, todayUTC), y = sunDay(p, todayUTC - DAY);
    return { head: `Sola er tilbake: ${hm(t.mins)} sol i dag`, text: `Sola kom tilbake ${dmLong(S.back.dayT)}. I dag er den over horisonten fra kl. ${clock(t.rise)} til ${clock(t.set)}${t.mins > y.mins ? `, ${t.mins - y.mins} minutter lenger enn i går` : ''}.` };
  };
  // Skydekket midt på dagen den dagen sola kommer, når prognosen rekker så langt.
  const cloudOnReturn = (p) => {
    if (solDays(p) < 0) return '';
    const fc = live.places[p.slug]?.forecast || live.aurora?.[p.slug]?.forecast || [];
    let f = null, best = 2 * 3600000;
    for (const x of fc) { const dt = Math.abs(new Date(x.t).getTime() - p.sol.back.maxT); if (dt <= best && typeof x.cloud === 'number') { best = dt; f = x; } }
    if (!f) return '';
    const c = Math.round(f.cloud);
    return ` Prognosen for ${dmLong(p.sol.back.dayT)} midt på dagen: ${c} % skydekke. ${c <= 30 ? 'Det ser bra ut.' : c <= 70 ? 'Det kan bli glimt av sola.' : 'Det ser skyet ut, så sola kan bli vanskelig å se.'}`;
  };
  // Kalenderen: én rute per dag, fra uka før mørketida til fire uker etter at sola er tilbake.
  const cal = (p) => {
    const S = p.sol;
    let from = S.last.dayT - 6 * DAY; from -= ((new Date(from).getUTCDay() + 6) % 7) * DAY;
    let to = S.back.dayT + 27 * DAY; to += (6 - ((new Date(to).getUTCDay() + 6) % 7)) * DAY;
    const cells = [];
    for (let t = from; t <= to; t += DAY) {
      const s = sunDay(p, t), dd = new Date(t).getUTCDate();
      const first = dd === 1 || t === from ? ` <em>${MONTHS_SHORT[new Date(t).getUTCMonth()]}</em>` : '';
      const cls = [s.mins ? 'up' : 'dk', t === S.back.dayT ? 'ret' : '', t === todayUTC ? 'now' : ''].filter(Boolean).join(' ');
      const lvl = s.mins ? Math.min(4, 1 + Math.floor(s.mins / 120)) : 0;
      cells.push(`<li class="${cls}${lvl ? ` l${lvl}` : ''}" title="${dmLong(t)}: ${s.mins ? `${hm(s.mins)} sol` : 'ingen sol'}"${t === todayUTC ? ' aria-current="date"' : ''}><b>${dd}${first}</b>${s.mins ? `<span>${s.mins < 60 ? `${s.mins}m` : `${Math.floor(s.mins / 60)}t`}</span>` : ''}</li>`);
    }
    return `<section class="years" aria-label="Sol dag for dag">
<h2>Dag for dag i ${esc(p.name)}</h2>
<div class="sol-wd" aria-hidden="true"><span>man</span><span>tir</span><span>ons</span><span>tor</span><span>fre</span><span>lør</span><span>søn</span></div>
<ul class="sol-cal">${cells.join('')}</ul>
<div class="legend"><span><i class="sol-dk"></i>Ingen sol</span><span><i class="sol-up"></i>Sol over horisonten</span><span><i class="sol-ret"></i>Sola tilbake</span><span>Tallet under datoen er tiden med sol (m = minutter, t = timer).</span></div>
</section>`;
  };
  const tableRows = solPlaces.map((p) => `<tr><td><a href="${url(1, `sola/${p.slug}/`)}">${esc(p.name)}</a></td><td>${esc(p.region)}</td><td class="num">${dayMonth(p.sol.last.dayT)}</td><td class="num"><b>${dayMonth(p.sol.back.dayT)}</b></td><td class="num">${p.sol.darkDays}</td></tr>`).join('');
  const listTxt = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} og ${xs[xs.length - 1]}` : xs[0] || '');
  const backYear = yr(solAnchor.sol.back.dayT);
  const idx = `<section class="hero hero-sol"><div class="wrap" style="padding-bottom:clamp(32px,5vw,56px)">
<p class="kicker" style="color:var(--nightSoft)">${esc(QUESTIONS.find((q) => q.key === 'sola').when())}</p>
<h1>Når blir det lysere?</h1>
<p class="lead">Se hvor kort den korteste dagen er der du bor, hvor fort dagene blir lengre, og når sola kommer tilbake etter mørketida i nord.</p>
${searchBox('q')}
</div></section>
<section class="band"><div class="wrap">
<h2 style="margin-top:0">Mørketida ${solYear}–${String(solYear + 1).slice(2)}</h2>
<p>Nord for polarsirkelen er sola under horisonten hele døgnet i noen uker. Det er mørketid.</p>
<div class="scroll card" style="padding:6px 14px"><table>
<thead><tr><th>Sted</th><th>Fylke</th><th class="num">Siste sol</th><th class="num">Sola tilbake</th><th class="num">Dager uten sol</th></tr></thead>
<tbody>${tableRows}</tbody></table></div>
${solLight.length ? `<h2>Korteste dag ${solYear}</h2>
<p>Lenger sør er sola over horisonten litt hver dag, også 21. desember. Det er ikke mørketid, men midtvinters er det mørkt det meste av døgnet.</p>
<div class="scroll card" style="padding:6px 14px"><table>
<thead><tr><th>Sted</th><th>Fylke</th><th class="num">Korteste dag</th><th class="num">1. februar</th><th class="num">Lengre per uke i januar</th></tr></thead>
<tbody>${solLight.map((p) => `<tr><td><a href="${url(1, `sola/${p.slug}/`)}">${esc(p.name)}</a></td><td>${esc(p.region)}</td><td class="num"><b>${hm(p.sol.shortest.mins)}</b></td><td class="num">${hm(p.sol.feb1.mins)}</td><td class="num">${p.sol.janWeek} min</td></tr>`).join('')}</tbody></table></div>` : ''}
<p class="method" style="margin-top:28px">Datoene er regnet ut fra solas posisjon for hvert sted, for flat horisont som ved havet. Fjell kan skjule sola i dager eller uker etter datoen, så soldagen der du bor kan komme senere. <a href="${url(1, 'om/')}">Les mer om tallene</a></p>
</div></section>`;
  write('sola/index.html', page({ depth: 1, path: 'sola/', nav: 'sola', title: `Når blir det lysere? Korteste dag og mørketid ${solYear}–${String(solYear + 1).slice(2)} | ${cfg.siteName}`, desc: `Se den korteste dagen og når det blir lysere i ${solAll.length} norske byer, og når sola kommer tilbake i ${listTxt(solPlaces.slice(0, 3).map((p) => p.name))} og resten av nord.`, body: idx }));

  for (const p of solPlaces) {
    const S = p.sol, d = solDays(p), st = status(p);
    const passed = clamp((todayUTC - S.last.dayT) / ((S.back.dayT - S.last.dayT) || 1), 0, 1);
    const dayNum = new Date(S.back.dayT).getUTCDate();
    const near = solAll.filter((o) => o !== p).map((o) => ({ o, km: distKm(p, o) })).sort((a, b) => a.km - b.km).slice(0, 6);
    const backTxt = `${dmLong(S.back.dayT)} ${yr(S.back.dayT)}`;
    const faq = [
      [`Når kommer sola tilbake i ${p.name}?`, `Sola er over horisonten igjen ${backTxt}, etter ${S.darkDays} dager med mørketid. Den første dagen er den oppe i ${hm(S.back.mins)}, fra kl. ${clock(S.back.rise)} til ${clock(S.back.set)}.`],
      [`Når begynner mørketida i ${p.name}?`, `Siste dag med sol er ${dmLong(S.last.dayT)} ${yr(S.last.dayT)}. Fra dagen etter til ${dmLong(S.back.dayT - DAY)} er sola under horisonten hele døgnet.`],
      ['Hvorfor ser jeg ikke sola på datoen?', 'Datoen gjelder flat horisont, som ved havet. Fjell mot sør kan skjule sola i dager eller uker etter. Mange steder feirer soldagen den dagen sola blir synlig over fjellene, og den kommer derfor ofte senere enn datoen her.'],
      [`Hvor raskt blir dagene lengre i ${p.name}?`, `En uke etter at sola er tilbake, er den oppe i ${hm(S.week.mins)}. En måned etter er den oppe i ${hm(S.month.mins)}.`],
      [`Er det mørkt hele døgnet i mørketida i ${p.name}?`, lightTxt(p)],
    ];
    const ap = aurAll.find((x) => x.p.slug === p.slug);
    const nlLink = ap ? `<a class="more-q" href="${url(2, `nordlys/${ap.p.slug}/`)}"><span class="when night">I kveld</span>${ico('aurora', 'c-green')}<span class="mq-t"><strong>Blir det nordlys?</strong><span>${ap.best.score > 0 ? `${labelNo(ap.best.score)}: best rundt kl. ${fmtTime(ap.best.t)}, med ${ap.best.cloud} % skydekke.` : 'Skyer eller lys stenger utsikten i kveld.'}</span></span><span class="mq-n">${ap.best.score}<small>/100</small></span></a>` : '';
    const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'sola/')}">Lysere</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>Når blir det lysere i ${esc(p.name)}?</h1>
<div class="answer card">${gauge(dayNum, passed > 0 ? dayNum / passed : 1e9, MONTHS_SHORT[new Date(S.back.dayT).getUTCMonth()])}<div><p class="verdict">${d > 1 ? `Sola tilbake om ${d} dager` : d === 1 ? 'Sola tilbake i morgen' : d === 0 ? 'Sola tilbake i dag' : 'Sola er tilbake'}</p><p><b>${backTxt}</b> er sola over horisonten igjen i ${esc(p.name)}, etter ${S.darkDays} dager med mørketid. Den første dagen er den oppe i ${hm(S.back.mins)}.</p><div class="actions">${shareBtn('nb')}</div></div></div>
<section class="status card"><div class="status-head">${ico(d > 0 ? 'moon' : 'sun')}<h2>${esc(st.head)}</h2></div><p>${st.text}${cloudOnReturn(p)}</p></section>
<div class="facts">
<div class="fact"><b>${S.darkDays} dager</b><span>uten sol over horisonten</span></div>
<div class="fact"><b>${dayMonth(S.last.dayT)}</b><span>siste dag med sol</span></div>
<div class="fact"><b>${hm(S.week.mins)}</b><span>sol en uke etter</span></div>
<div class="fact"><b>${hm(S.month.mins)}</b><span>sol en måned etter</span></div>
</div>
${cal(p)}
${nlLink ? `<h2>Mer for ${esc(p.name)}</h2>${nlLink}` : ''}
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `sola/${o.slug}/`)}">${ico('sun', 'c-sol')}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${solVal(o)}</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
<p class="small" style="margin-top:14px"><a href="${url(2, 'om/')}">Les mer om metoden</a></p>
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
    write(`sola/${p.slug}/index.html`, page({
      depth: 2, path: `sola/${p.slug}/`, nav: 'sola', title: `Når blir det lysere i ${p.name}? Sola tilbake ${dmLong(S.back.dayT)} ${yr(S.back.dayT)}`,
      desc: `Sola kommer tilbake i ${p.name} ${backTxt}, etter ${S.darkDays} dager med mørketid. Se dag for dag hvor lenge sola er oppe.`,
      body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }, crumbsLd([['Forside', ''], ['Lysere', 'sola/'], [p.name, `sola/${p.slug}/`]])],
    }));
  }
  // Steder uten mørketid: korteste dag og hvor fort det blir lysere.
  const calLight = (p) => {
    let from = Date.UTC(solYear, 10, 30); from -= ((new Date(from).getUTCDay() + 6) % 7) * DAY;
    let to = Date.UTC(solYear + 1, 1, 28); to += (6 - ((new Date(to).getUTCDay() + 6) % 7)) * DAY;
    const cells = [];
    for (let t = from; t <= to; t += DAY) {
      const s = sunDay(p, t), dd = new Date(t).getUTCDate();
      const first = dd === 1 || t === from ? ` <em>${MONTHS_SHORT[new Date(t).getUTCMonth()]}</em>` : '';
      const cls = ['up', t === solstice ? 'ret' : '', t === todayUTC ? 'now' : ''].filter(Boolean).join(' ');
      const lvl = Math.min(4, 1 + Math.floor(s.mins / 120));
      cells.push(`<li class="${cls} l${lvl}" title="${dmLong(t)}: ${hm(s.mins)} sol"${t === todayUTC ? ' aria-current="date"' : ''}><b>${dd}${first}</b><span>${Math.floor(s.mins / 60)}t</span></li>`);
    }
    return `<section class="years" aria-label="Sol dag for dag">
<h2>Dag for dag i ${esc(p.name)}</h2>
<div class="sol-wd" aria-hidden="true"><span>man</span><span>tir</span><span>ons</span><span>tor</span><span>fre</span><span>lør</span><span>søn</span></div>
<ul class="sol-cal">${cells.join('')}</ul>
<div class="legend"><span><i class="sol-up"></i>Sol over horisonten</span><span><i class="sol-ret"></i>Korteste dag</span><span>Tallet under datoen er hele timer med sol. Jo mørkere rute, jo lenger dag.</span></div>
</section>`;
  };
  for (const p of solLight) {
    const S = p.sol, sh = S.shortest, t = sunDay(p, todayUTC), y = sunDay(p, todayUTC - DAY);
    const near = solAll.filter((o) => o !== p).map((o) => ({ o, km: distKm(p, o) })).sort((a, b) => a.km - b.km).slice(0, 6);
    const n = solToShortest;
    const verdictTxt = n > 1 ? `Mørkest om ${n} dager` : n === 1 ? 'Mørkest i morgen' : n === 0 ? 'Mørkest i dag' : 'Lysere hver dag';
    const diff = t.mins - y.mins;
    const st = n >= 0
      ? { head: `I dag: ${hm(t.mins)} sol`, text: `Sola er over horisonten fra kl. ${clock(t.rise)} til ${clock(t.set)}.${n > 0 ? ` Dagen blir ${hm(t.mins - sh.mins)} kortere før den snur 21. desember.` : ' Fra i morgen blir dagen lengre igjen.'}` }
      : { head: `I dag: ${hm(t.mins)} sol`, text: `Sola er over horisonten fra kl. ${clock(t.rise)} til ${clock(t.set)}${diff > 0 ? `, ${diff} ${diff === 1 ? 'minutt' : 'minutter'} lenger enn i går` : ''}. Det er ${hm(t.mins - sh.mins)} mer sol enn på den korteste dagen.` };
    const polar = p.lat >= 65.5;
    const faq = [
      [`Når er den korteste dagen i ${p.name}?`, `21. desember. Da er sola over horisonten i ${hm(sh.mins)} i ${p.name}, fra kl. ${clock(sh.rise)} til ${clock(sh.set)}.`],
      [`Er det mørketid i ${p.name}?`, `Nei, ikke slik meteorologene bruker ordet. Mørketid betyr at sola er under horisonten hele døgnet, og det skjer bare nord for polarsirkelen. I ${p.name} er sola oppe litt hver dag, men midt i desember er det mørkt${polar ? ' nesten hele døgnet' : ' det meste av døgnet'}.`],
      [`Hvor fort blir dagene lengre i ${p.name}?`, `Rett etter 21. desember går det sakte. I januar blir dagen omtrent ${S.janWeek} minutter lengre hver uke. 1. februar er sola oppe i ${hm(S.feb1.mins)}, og 1. mars i ${hm(S.mar1.mins)}.`],
      ['Hvorfor ser jeg ikke sola selv om den er oppe?', 'Tidene gjelder flat horisont, som ved havet. Fjell og åser mot sør kan skjule sola når den står lavt midtvinters, og skyer gjør dagen mørkere enn tallene tilsier.'],
    ];
    const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'sola/')}">Lysere</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>Når blir det lysere i ${esc(p.name)}?</h1>
<div class="answer card">${gauge(Math.round(t.mins / 60), 24, 't')}<div><p class="verdict">${esc(verdictTxt)}</p><p>Den korteste dagen er <b>21. desember</b>, med ${hm(sh.mins)} sol i ${esc(p.name)}. Etter det blir dagen lengre: <b>${hm(S.feb1.mins)}</b> 1. februar og ${hm(S.mar1.mins)} 1. mars.</p><div class="actions">${shareBtn('nb')}</div></div></div>
<section class="status card"><div class="status-head">${ico('sun')}<h2>${esc(st.head)}</h2></div><p>${st.text}${p.slug === 'rjukan' ? ' I Rjukan skjuler fjellene sola fra oktober til mars, så nede i byen ser du den ikke selv om den er over horisonten. Det er derfor det står solspeil over byen.' : ''}</p></section>
<div class="facts">
<div class="fact"><b>${hm(sh.mins)}</b><span>sol på den korteste dagen</span></div>
<div class="fact"><b>${S.janWeek} min</b><span>lengre dag per uke i januar</span></div>
<div class="fact"><b>${hm(S.feb1.mins)}</b><span>sol 1. februar</span></div>
<div class="fact"><b>${hm(S.mar1.mins)}</b><span>sol 1. mars</span></div>
</div>
${calLight(p)}
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `sola/${o.slug}/`)}">${ico('sun', 'c-sol')}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${solVal(o)}</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
<p class="small" style="margin-top:14px"><a href="${url(2, 'om/')}">Les mer om metoden</a></p>
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
    write(`sola/${p.slug}/index.html`, page({
      depth: 2, path: `sola/${p.slug}/`, nav: 'sola', title: `Når blir det lysere i ${p.name}? Korteste dag ${hm(sh.mins)}`,
      desc: `Den korteste dagen i ${p.name} har ${hm(sh.mins)} sol. Se dag for dag hvor fort det blir lysere fram mot februar og mars.`,
      body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }, crumbsLd([['Forside', ''], ['Lysere', 'sola/'], [p.name, `sola/${p.slug}/`]])],
    }));
  }
}

// ---------- Nordlys måned for måned ----------
if (nlMnd && nlmRanked.length) {
  const mName = (m) => MONTH_NAMES[m - 1];
  const t1 = (x) => fmt1(x).replace(/^(\d+)$/, '$1,0');
  const CM = nlMnd.clearMax;
  const ERA = nlMnd.source === 'era5';
  const clearTxt = ERA ? `høyst ${String(CM).replace('.', ',')} % skydekke (3 av 8 åttendedeler)` : `høyst ${CM} av 8 åttendedeler skydekke`;
  // Snitt for alle stedene i nord, måned for måned.
  const avg = NL_MONTHS.filter((m) => nlmRanked.every((p) => p.nlm.months.some((x) => x.m === m))).map((m) => { const xs = nlmRanked.map((p) => p.nlm.months.find((x) => x.m === m)); return { m, score: xs.reduce((a, x) => a + x.score, 0) / xs.length, pct: xs.reduce((a, x) => a + x.pct, 0) / xs.length, dark: xs.reduce((a, x) => a + x.dark, 0) / xs.length }; });
  const avgBest = avg.reduce((a, b) => (b.score > a.score ? b : a));
  const maxScore = Math.max(...nlmRanked.flatMap((p) => p.nlm.months.map((x) => x.score)));
  const monthBars = (rows, best) => `<ol class="rank nl-months">${rows.map((x) => `<li${x.m === best.m ? ' class="best"' : ''}><span>${cap(mName(x.m))}</span><span class="meter" aria-hidden="true"><i style="width:${Math.round((x.score / maxScore) * 100)}%"></i></span><span class="num">${t1(x.score)} t</span></li>`).join('')}</ol>`;
  const monthTable = (st) => `<table class="nl-table"><thead><tr><th scope="col">Måned</th><th scope="col">Mørke timer</th><th scope="col">Klare kvelder</th><th scope="col">Klar og mørk</th></tr></thead><tbody>${st.months.map((x) => `<tr${x.m === st.best.m ? ' class="best"' : ''}><th scope="row">${cap(mName(x.m))}</th><td>${t1(x.dark)} t</td><td>${Math.round(x.pct)} %</td><td><b>${t1(x.score)} t</b></td></tr>`).join('')}</tbody></table>`;
  const method = `Mørke timer er timene mellom kl. 18 og 06 der sola står mer enn 12° under horisonten, regnet ut for hvert sted. Klare kvelder er andelen timer kl. 21–01 med ${clearTxt}, ${ERA ? 'fra værdataene ERA5 (Copernicus, hentet via Open-Meteo), som dekker hele landet i et rutenett på rundt 30 km' : 'ved nærmeste målestasjon som måler skyer'}, ${nlMnd.from}–${nlMnd.to}. Klar og mørk er de to ganget sammen: hvor mange timer i snitt per natt himmelen er både mørk og klar. Nordlysaktiviteten er ikke med, fordi den varierer lite fra måned til måned.`;

  const idx = `<section class="hero"><div class="wrap" style="padding-bottom:clamp(28px,4vw,48px)">
<p class="kicker" style="color:var(--nightSoft)">Nordlyssesongen, august til april</p>
<h1>Hvilken måned er best for nordlys?</h1>
<p class="lead">Du trenger mørk og klar himmel. Se hvilken måned som oftest gir begge deler der du vil se nordlyset.</p>
${searchBox('q')}
</div></section>
<section class="band"><div class="wrap grid2">
<div class="flat"><h2>Snittet for stedene med målinger</h2><p class="small">Timer med klar og mørk himmel per natt, snitt for ${nlmRanked.length} steder</p>${monthBars(avg, avgBest)}</div>
<div class="flat"><h2>Best måned per sted</h2><ol class="rank">${nlmRanked.map((p) => `<li><a href="${url(1, `nordlys-maned/${p.slug}/`)}">${esc(p.name)}</a><span class="small">${cap(mName(p.nlm.best.m))}</span><span class="num">${t1(p.nlm.best.score)} t</span></li>`).join('')}</ol></div>
</div>
<div class="wrap">
<p>Månedstall finnes bare for steder der MET har målt skydekket om kvelden i mange år, og det er det få steder i nord som har. Mønsteret er likevel likt i hele Nord-Norge: mørkt nok fra september til mars, flest timer med mørke midtvinters og litt klarere vær utover mot våren. Bor du et annet sted, gir nærmeste sted med tall et godt bilde. Søker du på et sted uten tall, kommer du dit.</p>
<p>${cap(mName(avgBest.m))} kommer best ut i snitt, med ${t1(avgBest.score)} timer klar og mørk himmel per natt. Midtvinters er det mørkest, men også mest skyer. Utover vinteren blir det klarere, og i mars og september begynner lyse kvelder å spise av mørket.</p>
<p class="method" style="margin-top:28px">${method} <a href="${url(1, 'nordlys/')}">Se om det blir nordlys i kveld</a> · <a href="${url(1, 'om/')}">Om tallene</a></p>
</div></section>`;
  write('nordlys-maned/index.html', page({ depth: 1, path: 'nordlys-maned/', nav: 'nl-mnd', night: true, title: `Hvilken måned er best for nordlys? Måned for måned i ${nlmRanked.length} steder | ${cfg.siteName}`, desc: `Se hvilken måned som har flest timer med mørk og klar himmel i ${nlmRanked.slice(0, -1).map((p) => p.name).join(', ')} og ${nlmRanked[nlmRanked.length - 1].name}, fra 30 år med skymålinger.`, body: idx }));

  for (const p of nlmRanked) {
    const st = p.nlm, B = st.best;
    const near = nlmRanked.filter((o) => o !== p).map((o) => ({ o, km: distKm(p, o) })).sort((a, b) => a.km - b.km).slice(0, 6);
    const bm = B.rows; // år for år i beste måned
    const typical = bm.reduce((a, r) => a + r.clear / r.n, 0) / bm.length;
    const yearTiles = `<section class="years" aria-label="Klare kvelder i ${mName(B.m)} år for år">
<h2>${cap(mName(B.m))} år for år</h2>
<ul class="tiles" style="list-style:none;margin:0;padding:0">${(() => { const out = []; const y0 = bm.length ? Math.min(...bm.map((x) => x.y)) : nlMnd.from; for (let y = y0; y <= nlMnd.to; y++) { const r = bm.find((x) => x.y === y); out.push(r ? `<li class="tile${r.clear / r.n >= typical ? ' w' : ''}" title="${mName(B.m)} ${y}: klart ${Math.round((r.clear / r.n) * 100)} % av kveldstimene">${ico(r.clear / r.n >= typical ? 'moon' : 'cloud')}<b>${y}</b>${Math.round((r.clear / r.n) * 100)} %</li>` : `<li class="tile na" title="${y}: for få målinger"><b>${y}</b>–</li>`); } return out.join(''); })()}</ul>
<div class="legend"><span><i class="w"></i>Klarere enn vanlig</span><span><i></i>Skyere enn vanlig</span><span><i class="na"></i>For få målinger</span><span>Tallet er andelen klare kveldstimer.</span></div>
</section>`;
    const faq = [
      [`Hvilken måned er best for nordlys i ${p.name}?`, `${cap(mName(B.m))}. Da er det i snitt ${t1(B.score)} timer per natt med både mørk og klar himmel: ${t1(B.dark)} mørke timer mellom kl. 18 og 06, og klart ${Math.round(B.pct)} % av kveldene.`],
      [`Når er det mest klarvær i ${p.name}?`, `${cap(mName(st.clearest.m))} har oftest klar himmel om kvelden, ${Math.round(st.clearest.pct)} % av ${ERA ? 'timene' : 'målingene'} kl. 21–01 fra ${nlMnd.from} til ${nlMnd.to}.`],
      [`Når er det mørkest i ${p.name}?`, `${cap(mName(st.darkest.m))}, med ${t1(st.darkest.dark)} mørke timer mellom kl. 18 og 06. Mørkt betyr her at sola står mer enn 12° under horisonten.`],
      ['Har nordlysaktiviteten noe å si for måneden?', 'Litt. Rundt jevndøgn i mars og september er det i snitt noe mer nordlysaktivitet, men forskjellen er liten. Om himmelen er mørk og klar betyr mye mer, så aktiviteten er ikke regnet med her.'],
      ERA ? ['Hvor kommer skydataene fra?', `Skydekket kommer fra ERA5, en rekonstruksjon av været time for time fra Copernicus, hentet via Open-Meteo. Den bygger på målinger og satellitter og dekker hele landet, men i ruter på rundt 30 km. Skyene kan være annerledes i en dal eller ute ved kysten.`]
        : ['Hvilken målestasjon brukes?', `Skydekket kommer fra nærmeste stasjon innen 60 km som måler skyer${st.station ? `, oftest ${st.station.name} (${st.station.km} km unna)` : ''}. Skyene kan være annerledes bare noen mil unna, særlig mellom kyst og innland.`],
    ];
    const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'nordlys-maned/')}">Best måned for nordlys</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>Hvilken måned er best for nordlys i ${esc(p.name)}?</h1>
<div class="answer card">${gauge(t1(B.score), 12, '')}<div><p class="verdict">${cap(mName(B.m))}</p><p>I ${mName(B.m)} er det i snitt <b>${t1(B.score)} timer klar og mørk himmel per natt</b> i ${esc(p.name)}: ${t1(B.dark)} mørke timer, og klart ${Math.round(B.pct)} % av kveldene siden ${nlMnd.from}.</p><div class="actions">${shareBtn('nb')}</div></div></div>
<section><h2>Måned for måned</h2>${monthBars(st.months, B)}
<p class="small" style="margin-top:10px">Timer per natt med både mørk og klar himmel.</p></section>
<div class="facts">
<div class="fact"><b>${cap(mName(B.m))}</b><span>best totalt</span></div>
<div class="fact"><b>${cap(mName(st.clearest.m))}</b><span>oftest klart, ${Math.round(st.clearest.pct)} %</span></div>
<div class="fact"><b>${cap(mName(st.darkest.m))}</b><span>mørkest, ${t1(st.darkest.dark)} t</span></div>
<div class="fact"><b>${st.nYears} år</b><span>med skydata</span></div>
</div>
${yearTiles}
<section><h2>Tallene</h2>${monthTable(st)}</section>
<h2>Mer for ${esc(p.name)}</h2>
<a class="more-q" href="${url(2, `nordlys/${p.slug}/`)}"><span class="when">I kveld</span>${ico('aurora', 'c-nl')}<span class="mq-t"><strong>Blir det nordlys i kveld?</strong><span>Time for time ut fra skyer, mørke og Kp-indeks.</span></span></a>
<h2>I nærheten</h2>
<ul class="chips">${near.map(({ o, km }) => `<li><a href="${url(2, `nordlys-maned/${o.slug}/`)}">${esc(o.name)} <span class="small">${cap(mName(o.nlm.best.m))} · ${Math.round(km)} km</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
<p class="method" style="margin-top:28px">${method}</p>
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
    write(`nordlys-maned/${p.slug}/index.html`, page({
      depth: 2, path: `nordlys-maned/${p.slug}/`, nav: 'nl-mnd', night: true, title: `Beste måned for nordlys i ${p.name}: ${mName(B.m)}`,
      desc: `I ${mName(B.m)} har ${p.name} i snitt ${t1(B.score)} timer mørk og klar himmel per natt. Se alle månedene fra august til april, basert på skydata siden ${nlMnd.from}.`,
      body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }, crumbsLd([['Forside', ''], ['Best måned for nordlys', 'nordlys-maned/'], [p.name, `nordlys-maned/${p.slug}/`]])],
    }));
  }
}

// ---------- Klimaspørsmålene (vår, dekk, sommer, 17. mai, plante, midnattssol, sankthans, bad, ferier, frost, snø) ----------
KL.render();

// ---------- Alle spørsmål (årshjulet) ----------
{
  const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
  const showPlanned = SAMPLE || cfg.showPlanned === true;
  const visible = QUESTIONS.filter((q) => q.path || showPlanned);
  const cur = today.m;
  const sub = (q) => (typeof q.sub === 'function' ? q.sub() : q.sub);
  const row = (q, isNow) => q.path
    ? `<li class="t-${q.color}"><a href="${url(1, q.path)}">${ico(q.icon)}<span class="qm"><strong>${esc(q.title)}</strong><span>${esc(sub(q))}</span></span>${isNow ? '<span class="qw">Nå</span>' : ''}<span class="arr">›</span></a></li>`
    : `<li class="t-${q.color} planned"><div>${ico(q.icon)}<span class="qm"><strong>${esc(q.title)}</strong><span>${esc(sub(q))}</span></span><span class="qw">Kommer</span></div></li>`;
  const nowQs = activeQs();
  let months = '';
  for (let i = 0; i < 12; i++) {
    const m = ((cur - 1 + i) % 12) + 1;
    const qs = visible.filter((q) => q.months[0] === m);
    if (!qs.length) continue;
    months += `<section class="cal-m${m === cur ? ' cur' : ''}"><h2>${MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1)}${m === cur ? ' <small>denne måneden</small>' : ''}</h2><ul class="qlist">${qs.map((q) => row(q, false)).join('')}</ul></section>`;
  }
  const body = `<div class="wrap" style="max-width:820px;padding-top:28px">
<h1>Alle spørsmål gjennom året</h1>
<p class="lead-soft">Hver årstid har sine spørsmål. Når et spørsmål blir aktuelt, kommer det på forsiden og i menyen.</p>
<h2>Aktuelt nå</h2>
<ul class="qlist">${nowQs.map((q) => row(q, true)).join('')}</ul>
<h2 style="margin-top:44px">Måned for måned</h2>
${months}
${showPlanned ? '' : '<p class="method" style="margin-top:28px">Flere spørsmål kommer gjennom året.</p>'}
</div>`;
  write('sporsmal/index.html', page({ depth: 1, path: 'sporsmal/', nav: 'sporsmal', title: `Alle spørsmål gjennom året | ${cfg.siteName}`, desc: 'Værspørsmålene som følger årstidene: hvit jul, nyttårsaften, nordlys og flere, måned for måned.', body }));
}

// ---------- Om ----------
write('om/index.html', page({ depth: 1, path: 'om/', nav: 'om', title: `Om tallene og metoden | ${cfg.siteName}`, desc: 'Slik regner vi ut tallene, og hvor dataene kommer fra.', body: `<div class="wrap" style="padding-top:28px">
<h1>Om tallene</h1>
<p>${esc(cfg.siteName)} svarer på værspørsmål som hvit jul, nordlys og fyrverkerivær, ut fra historiske målinger og prognoser. Værdataene er åpne data fra Meteorologisk institutt.</p>
<h2>Hvit jul</h2>
<p>Vi regner det som hvit jul når det ligger minst ${MIN} cm snø på bakken ved morgenmålingen 24. desember. For hvert sted henter vi målingen fra nærmeste stasjon som måler snødybde. Mangler den et år, bruker vi neste stasjon innen 35 km. Sjansen er andelen av årene fra ${history.from} til ${history.to} med hvit jul.</p>
<p>En stasjon er ett punkt. Snødybden kan variere mye innen samme kommune, særlig med høyden over havet.</p>
<h2>Prognosen</h2>
<p>Prognosen kommer fra MET sitt Locationforecast-API og oppdateres fire ganger i døgnet. Den går omtrent ni dager fram i tid. Nedbør regnes som snø når temperaturen er 0,5 °C eller lavere.</p>
${ski ? `<h2>Skiføre</h2>
<p>Vi regner det som skiføre når det ligger minst ${ski.minCm} cm snø ved nærmeste målestasjon. For hver dag fra 1. desember til 30. april henter vi snødybden fra nærmeste stasjon innen 35 km som har målt den dagen, fra vinteren ${ski.from - 1}/${String(ski.from).slice(2)} til ${ski.to - 1}/${String(ski.to).slice(2)}. En uke regnes ut fra midtverdien av dagene. Vinterferien er uke 8 og 9, og påsken er palmesøndag til 2. påskedag.</p>
` : ''}${nyttar ? `<h2>Nyttårsaften</h2>
<p>Vi regner det som fint fyrverkerivær når det er oppholdsvær fra kl. 23 til 01 (under ${String(nyttar.precipLimit).replace('.', ',')} mm nedbør) og under ${nyttar.windLimit} m/s vind ved midnatt. Målingene kommer fra nærmeste målestasjon innen 35 km som har målt vind og nedbør det året, fra ${nyttar.from} til ${nyttar.to}.</p>
` : ''}<h2>Nordlys</h2>
<p>Nordlysvarselet gir hver time en poengsum fra 0 til 100. Den bygger på skydekket fra MET, mørket beregnet ut fra solens posisjon, og Kp-prognosen fra NOAA Space Weather Prediction Center, vektet etter breddegrad.</p>
${solPlaces.length ? `<h2>Lyset og sola</h2>
<p>Mørketid betyr at sola er under horisonten hele døgnet. For steder uten mørketid viser vi hvor lenge sola er oppe på den korteste dagen, 21. desember, og utover vinteren. Alle tider er regnet ut fra solas posisjon minutt for minutt, for hvert sted. Vi regner sola som oppe når den øvre kanten er over en flat horisont, med vanlig lysbrytning i lufta. Det er det samme som soloppgang i almanakken. Fjell og åser kan skjule sola i dager eller uker etter datoen. Skydekket den dagen sola kommer, er fra MET sin prognose.</p>
` : ''}${KL.om()}
<h2>Kilder og lisens</h2>
<ul>
<li>Værdata og målinger: Meteorologisk institutt, via <a href="https://api.met.no/">api.met.no</a> og <a href="https://frost.met.no/">Frost</a>. Lisens: <a href="https://creativecommons.org/licenses/by/4.0/deed.no">CC BY 4.0</a> og <a href="https://data.norge.no/nlod/no/2.0">NLOD 2.0</a>.</li>
${nlMnd?.source === 'era5' ? `<li>Skydekke for «Best måned for nordlys»: ERA5 fra <a href="https://climate.copernicus.eu/">Copernicus Climate Change Service</a>, hentet via <a href="https://open-meteo.com/">Open-Meteo</a>. Lisens: <a href="https://creativecommons.org/licenses/by/4.0/deed.no">CC BY 4.0</a>.</li>
` : ''}<li>Kp-prognose for nordlys: <a href="https://www.swpc.noaa.gov/">NOAA Space Weather Prediction Center</a>, offentlig data fra USA.</li>
<li>Stedsnavn i søket: <a href="https://www.kartverket.no/">Kartverket</a>, sentralt stedsnavnregister. Lisens: <a href="https://creativecommons.org/licenses/by/4.0/deed.no">CC BY 4.0</a>.</li>
</ul>
<p>Vi har bearbeidet dataene, for eksempel ved å velge nærmeste stasjon og regne ut andeler. Feil i bearbeidingen er vårt ansvar.</p>
</div>` }));

// ---------- Personvern, ansvar og kontakt ----------
// Oppdater PRIVACY_UPDATED hver gang personvernteksten endres (for eksempel før statistikk eller annonser).
const PRIVACY_UPDATED = '11. desember 2026';
const legalPage = (slug, title, desc, inner) => write(`${slug}/index.html`, page({ depth: 1, path: `${slug}/`, nav: slug, title: `${title} | ${cfg.siteName}`, desc, body: `<div class="wrap legal" style="max-width:760px;padding-top:28px">
<p class="crumbs"><a href="${url(1, '')}">Forside</a> / ${esc(title)}</p>
<h1>${esc(title)}</h1>
${inner}
</div>` }));
legalPage('personvern', 'Personvern', `Hvordan ${cfg.siteName} behandler opplysninger: ingen informasjonskapsler, ingen statistikk og ingen annonser.`, `<p class="legal-date">Sist oppdatert ${PRIVACY_UPDATED}</p>
<p>${esc(cfg.siteName)} bruker ikke informasjonskapsler, statistikk eller annonser, og vi lagrer ingen opplysninger om deg.</p>
<h2>Posisjon</h2>
<p>«Bruk min posisjon» spør nettleseren om lov til å bruke posisjonen din. Den brukes bare i nettleseren til å finne nærmeste sted, og sendes ikke til oss.</p>
<h2>Dine steder</h2>
<p>Stedene du har sett på, huskes i nettleseren din, slik at du finner dem igjen og forsiden kan vise ditt sted. Opplysningen ligger bare på din enhet. Du fjerner den ved å slette nettstedsdata i nettleseren.</p>
<h2>Søk</h2>
<p>Søker du på et sted vi ikke har, sendes søkeordet til <a href="https://www.kartverket.no/">Kartverket</a> for å finne nærmeste sted vi har tall for.</p>
<h2>Drift</h2>
<p>Siden ligger på GitHub Pages. GitHub kan føre tekniske logger, for eksempel IP-adresse, av sikkerhetshensyn. Vi har ikke tilgang til disse loggene.</p>
<h2>Spørsmål</h2>
<p>Har du spørsmål om personvern, se <a href="${url(1, 'kontakt/')}">kontakt</a>.</p>`);
legalPage('ansvar', 'Ansvar', `Tallene på ${cfg.siteName} er historikk og prognoser, ikke garantier.`, `<p>Tallene på ${esc(cfg.siteName)} viser hvor ofte noe har skjedd før, og hva prognosen sier nå. De er ikke en garanti for hva som skjer.</p>
<p>Målingene kommer fra én målestasjon per sted. Været der du er, kan avvike, særlig med høyden over havet og nærheten til sjøen.</p>
<h2>Når sikkerheten står på spill</h2>
<p>Bruk ikke ${esc(cfg.siteName)} alene når avgjørelsen gjelder sikkerhet, for eksempel på fjelltur, på glatte veier eller ved dekkskift. Sjekk da <a href="https://www.yr.no/">Yr</a>, farevarsler på <a href="https://www.varsom.no/">Varsom</a> og reglene fra <a href="https://www.vegvesen.no/">Statens vegvesen</a>.</p>
<h2>Feil</h2>
<p>Vi gjør vårt beste for at tallene er riktige, men kan ikke garantere at de er uten feil. Finner du en feil, setter vi pris på at du <a href="${url(1, 'kontakt/')}">sier fra</a>.</p>
<h2>Annonser</h2>
<p>${esc(cfg.siteName)} er gratis og har ingen annonser eller betalte lenker.</p>`);
legalPage('kontakt', 'Kontakt', `Kontakt ${cfg.siteName} om feil i tallene, steder som mangler eller andre spørsmål.`, `<p>Skriv til <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>.</p>
<p>Vi blir glade for å høre om:</p>
<ul>
<li>feil i tallene eller i teksten</li>
<li>steder du savner</li>
<li>spørsmål du vil at ${esc(cfg.siteName)} skal svare på</li>
</ul>`);

// ---------- 404, sitemap, robots, CSS ----------
ABS = true;
writeFileSync(join(DIST, '404.html'), page({ depth: 0, path: '404.html', title: `Fant ikke siden | ${cfg.siteName}`, desc: 'Siden finnes ikke.', body: `<div class="wrap" style="padding:48px 16px"><h1>Fant ikke siden</h1><p><a href="${url(0, '')}">Til forsiden</a></p></div>` }));
sitemap.pop();
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map((p) => `<url><loc>${esc(abs(p))}</loc><lastmod>${now.toISOString().slice(0, 10)}</lastmod></url>`).join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${abs('sitemap.xml')}\n`);
mkdirSync(join(DIST, 'assets'), { recursive: true });
for (const f of readdirSync(join(ROOT, 'assets'))) copyFileSync(join(ROOT, 'assets', f), join(DIST, 'assets', f));
console.log(`Bygget ${sitemap.length} sider i dist/${SAMPLE ? ' (EKSEMPELDATA)' : ''}`);
