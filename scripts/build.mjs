// Bygger hele nettstedet som statiske HTML-sider i dist/.
//   node scripts/build.mjs             ekte data (data/history.json og data/live.json)
//   node scripts/build.mjs --sample    eksempeldata (data/sample/)
//   --preview                          lenker med index.html, for forhåndsvisning uten webserver
import { rmSync, mkdirSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { ROOT, readJson, exists, slug, esc, distKm, sunElevation, osloParts, fmtTime, fmtDateNo, fmtDateTimeNo, fmtDayNo, fmtDateEn, fmtHourEn } from './lib.mjs';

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

const DIST = join(ROOT, 'dist');
rmSync(DIST, { recursive: true, force: true });
const write = (path, html) => { const f = join(DIST, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); };
const sitemap = [];

// ---------- Hjelpere ----------
const now = new Date(live.generated);
const today = osloParts(now);
const xYear = today.m === 12 && today.d > 26 ? today.y + 1 : today.y;
const daysToXmas = Math.round((Date.UTC(xYear, 11, 24) - Date.UTC(today.y, today.m - 1, today.d)) / 86400000);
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

const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#2f6bff"/><path d="M11.6 12.4a4.5 4.5 0 0 1 8.9 1.1c0 3-4.4 3.3-4.4 6.4" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><circle cx="16.1" cy="24.4" r="2" fill="#fff"/></svg>`;

const verdict = (p) => (p >= 80 ? 'Svært sannsynlig' : p >= 60 ? 'Sannsynlig' : p >= 40 ? 'Omtrent som å kaste kron og mynt' : p >= 20 ? 'Lite sannsynlig' : 'Svært lite sannsynlig');
const gauge = (value, max, unit) => {
  const c = 326.7, f = Math.max(0, Math.min(1, value / max));
  return `<div class="gauge"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="g-bg"/><circle cx="60" cy="60" r="52" class="g-fg" stroke-dasharray="${(f * c).toFixed(1)} ${c}" transform="rotate(-90 60 60)"/></svg><div class="g-num">${value}<small>${unit}</small></div></div>`;
};
const shareBtn = (lang) => `<button class="share" type="button" data-share data-done="${lang === 'nb' ? 'Lenke kopiert' : 'Link copied'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${lang === 'nb' ? 'Del siden' : 'Share'}</span></button>`;

function page({ depth, path, title, desc, body, lang = 'nb', night = false, jsonld = [], nav = 'jul' }) {
  sitemap.push(path);
  const navLinks = lang === 'nb'
    ? [['jul', 'hvit-jul/', 'Hvit jul'], ['nordlys', 'nordlys/', 'Nordlys'], ['om', 'om/', 'Om tallene']]
    : [['nordlys', 'en/northern-lights/', 'Northern lights'], ['jul', 'hvit-jul/', 'Hvit jul (norsk)'], ['om', 'om/', 'Method (Norwegian)']];
  const banner = SAMPLE ? `<div class="sample">${lang === 'nb' ? 'Forhåndsvisning med eksempeldata. Tallene er ikke ekte målinger.' : 'Preview with sample data. These numbers are not real forecasts.'}</div>` : '';
  const updated = lang === 'nb' ? `Sist oppdatert ${fmtDateTimeNo(now)}` : `Updated ${fmtDateEn(now)} (Norway time)`;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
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
<link rel="icon" href="${url(depth, 'assets/favicon.svg')}" type="image/svg+xml">
<meta name="theme-color" content="${night ? '#07121c' : '#0f2a47'}">
<link rel="stylesheet" href="${url(depth, 'assets/style.css')}">
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body class="${night ? 'night' : ''}">
${banner}
<header class="top"><div class="wrap">
<a class="logo" href="${url(depth, '')}">${LOGO}${esc(cfg.siteName)}</a>
<nav class="nav">${navLinks.map(([k, p, t]) => `<a href="${url(depth, p)}"${k === nav ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
</div></header>
<main>
${body}
</main>
<footer class="foot"><div class="wrap foot-grid">
<div><a class="logo" href="${url(depth, '')}">${LOGO}${esc(cfg.siteName)}</a><p>${lang === 'nb' ? 'Svar på værspørsmål, basert på flere tiår med målinger og ferske prognoser.' : 'Answers to weather questions, based on decades of measurements and fresh forecasts.'}</p></div>
<nav class="foot-links">${navLinks.map(([, p, t]) => `<a href="${url(depth, p)}">${t}</a>`).join('')}</nav>
<div><p>${lang === 'nb' ? 'Værdata fra' : 'Weather data from'} <a href="https://www.met.no/">MET Norway</a> (CC BY 4.0)${lang === 'nb' ? ', Kp-prognose fra' : ', Kp forecast from'} <a href="https://www.swpc.noaa.gov/">NOAA SWPC</a>.</p><p>${updated}.</p><p>${esc(cfg.contactEmail)}</p></div>
</div></footer>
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
const ranked = places.filter((p) => p.st).sort((a, b) => b.st.pct - a.st.pct);
ranked.forEach((p, i) => (p.rank = i + 1));

const kind = (d) => (d.snow >= d.precip * 0.7 ? 'snø' : d.snow <= d.precip * 0.3 ? 'regn' : 'sludd og regn');

function dailyOutlook(fc) {
  const days = new Map();
  for (const f of fc) {
    const t = new Date(f.t);
    const k = osloParts(t);
    const key = `${k.y}-${k.m}-${k.d}`;
    if (!days.has(key)) days.set(key, { date: t, min: Infinity, max: -Infinity, precip: 0, snow: 0 });
    const d = days.get(key);
    d.min = Math.min(d.min, f.temp); d.max = Math.max(d.max, f.temp); d.precip += f.precip;
    if (f.temp <= 0.5) d.snow += f.precip;
  }
  return [...days.values()];
}

function xmasStatus(p) {
  const L = live.places[p.slug];
  const fc = L?.forecast || [];
  const snow = L?.snowNow;
  const eve = fc.filter((f) => { const k = osloParts(new Date(f.t)); return k.y === xYear && k.m === 12 && (k.d === 24 || (k.d === 23 && k.h >= 12)); });
  const before = fc.filter((f) => new Date(f.t) < new Date(Date.UTC(xYear, 11, 24, 6)));
  const snowNowTxt = snow ? `Nå ligger det ${snow.cm} cm snø ved målestasjonen ${esc(snow.stationName || snow.station)}, målt ${fmtDateNo(new Date(snow.time))}.` : '';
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
    return { head, level, text: `${snowNowTxt} Prognosen for julaften viser ${r0(tmin)} til ${r0(tmax)} °C. Fram til julaften er det meldt ${precip.toFixed(0)} mm nedbør, hvorav omtrent ${snowfall.toFixed(0)} mm som snø.`, days: null };
  }
  const outlook = dailyOutlook(fc).slice(0, 7);
  const etaDate = new Date(Date.UTC(xYear, 11, 15, 12));
  return {
    head: `${daysToXmas} dager til julaften`,
    level: null,
    text: `${snowNowTxt} Prognosen for selve julaften kommer rundt ${fmtDateNo(etaDate).replace(/ \d{4}$/, '')}. Fram til da gir den historiske sjansen og de neste dagenes vær den beste pekepinnen.`,
    days: outlook,
  };
}

function bars(st) {
  const scale = Math.max(30, st.max.cm);
  const all = [];
  for (let y = history.from; y <= history.to; y++) all.push(st.years.find((r) => r.year === y) || { year: y, cm: null });
  const cols = all.map((r) => {
    if (r.cm === null) return `<div class="bar na" tabindex="0" aria-label="${r.year}: ingen måling"><i></i><b>${r.year}: ingen måling</b></div>`;
    const white = r.cm >= MIN;
    const h = white ? clamp((r.cm / scale) * 100, 4, 100) : 0;
    return `<div class="bar${white ? '' : ' no'}" tabindex="0" aria-label="${r.year}: ${r.cm} cm"><i style="height:${h.toFixed(1)}%"></i><b>${r.year}: ${r.cm} cm</b></div>`;
  }).join('');
  const axis = all.map((r) => `<span>${r.year % 5 === 0 ? r.year : ''}</span>`).join('');
  return `<figure class="stake" style="margin:0" aria-label="Snødybde julaften per år">
<div class="bars">${cols}</div><div class="axis" aria-hidden="true">${axis}</div>
<figcaption class="legend"><span><i style="background:var(--snow);border-color:var(--snowEdge)"></i>Hvit jul (høyden viser snødybden)</span><span><i style="background:var(--bare)"></i>Bar bakke</span></figcaption>
</figure>`;
}

// ---------- Forside ----------
{
  const top = ranked.slice(0, 8), bottom = ranked.slice(-8).reverse();
  const rankList = (list) => `<ol class="rank">${list.map((p) => `<li><a href="${url(0, `hvit-jul/${p.slug}/`)}">${esc(p.name)}</a><span class="meter"><i style="width:${p.st.pct.toFixed(0)}%"></i></span><span class="num">${pctFmt(p.st.pct)}</span></li>`).join('')}</ol>`;
  const search = ranked.map((p) => [p.name, url(0, `hvit-jul/${p.slug}/`), Math.round(p.st.pct)]);
  const ast = auroraTonight();
  const bestAurora = ast.slice(0, 3);
  const body = `
<section class="hero"><div class="wrap">
<h1>Blir det hvit jul i ${xYear}?</h1>
<p>Historisk sjanse og fersk prognose for ${ranked.length} steder i Norge, basert på snømålinger julaften de siste ${history.to - history.from + 1} årene.</p>
<form class="search" role="search" onsubmit="event.preventDefault();var a=document.querySelector('#hits a');if(a)location.href=a.href">
<label for="q" class="small" style="position:absolute;left:-9999px">Finn sted</label>
<input id="q" type="search" placeholder="Skriv et sted, for eksempel Namsos" autocomplete="off">
</form>
<ul id="hits" class="hits" aria-live="polite"></ul>
</div>
<svg class="scene" viewBox="0 0 1200 190" preserveAspectRatio="none" aria-hidden="true">
<g fill="#ffffff" opacity=".85"><circle cx="140" cy="40" r="1.6"/><circle cx="320" cy="22" r="1.2"/><circle cx="510" cy="55" r="1.4"/><circle cx="760" cy="18" r="1.2"/><circle cx="900" cy="48" r="1.6"/><circle cx="1080" cy="30" r="1.3"/></g>
<circle cx="1010" cy="60" r="22" fill="#eef4fa" opacity=".9"/>
<path d="M0 120 Q150 70 300 110 T620 95 T900 115 T1200 90 V190 H0Z" fill="#cfdbe6"/>
<path d="M0 150 Q200 110 420 140 T820 130 T1200 140 V190 H0Z" style="fill:var(--bg)"/>
<g fill="#0f2a47"><path d="M180 150 l14 -40 l14 40z"/><path d="M200 152 l10 -28 l10 28z"/><path d="M960 140 l12 -34 l12 34z"/></g>
</svg>
</section>
<section class="band"><div class="wrap grid2">
<div class="card"><h2>Størst sjanse for hvit jul</h2>${rankList(top)}</div>
<div class="card"><h2>Minst sjanse for hvit jul</h2>${rankList(bottom)}</div>
</div>
<div class="wrap" style="margin-top:18px"><p><a class="more" href="${url(0, 'hvit-jul/')}">Se alle ${ranked.length} steder →</a></p></div>
</section>
<section class="band" style="padding-top:0"><div class="wrap"><p class="small">Bor du i nord? <a href="${url(0, 'nordlys/')}">Se om det blir nordlys i kveld</a>.</p></div></section>
<script>{const P=${JSON.stringify(search).replace(/</g, '\\u003c')};const n=s=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');const q=document.getElementById('q'),h=document.getElementById('hits');
q.addEventListener('input',()=>{const v=n(q.value.trim());h.innerHTML='';if(!v)return;const m=P.filter(p=>n(p[0]).includes(v)).slice(0,6);if(!m.length){const li=document.createElement('li');li.className='none';li.textContent='Fant ikke stedet. Prøv en større by i nærheten.';h.appendChild(li)}m.forEach(p=>{const li=document.createElement('li'),a=document.createElement('a'),s=document.createElement('span');a.href=p[1];a.textContent=p[0];s.textContent=p[2]+' %';a.appendChild(s);li.appendChild(a);h.appendChild(li)})});}</script>`;
  write('index.html', page({
    depth: 0, path: '', title: `Blir det hvit jul i ${xYear}? Se sjansen for ${ranked.length} steder i Norge`,
    desc: `Se sjansen for hvit jul i din by, basert på snømålinger julaften siden ${history.from}, og følg prognosen fram mot julaften.`, body,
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
  const statusHtml = status ? `<div class="status"><h3>${esc(status.head)}</h3><p style="margin:0">${status.text}</p>
${status.days ? `<div class="days">${status.days.map((d) => `<div class="day"><b>${fmtDayNo(d.date)}</b>${r0(d.min)} til ${r0(d.max)} °C<br>${d.precip < 0.5 ? 'Opphold' : `${d.precip.toFixed(0)} mm ${kind(d)}`}</div>`).join('')}</div>` : ''}</div>` : '';
  const faq = [
    [`Hvor stor er sjansen for hvit jul i ${p.name}?`, `Det var hvit jul i ${p.name} ${st.white} av ${st.n} julaftener med måling fra ${history.from} til ${history.to}, altså ${pct} %. De siste 10 årene var andelen ${Math.round(st.pct10)} %.`],
    [`Når kom den siste hvite julen i ${p.name}?`, st.lastWhite ? `Siste julaften med minst ${MIN} cm snø var i ${st.lastWhite.year}, med ${st.lastWhite.cm} cm.` : `Det var ingen hvit jul i perioden ${history.from}–${history.to}.`],
    [`Når kommer værprognosen for julaften?`, `MET sine prognoser går omtrent ni dager fram i tid, så prognosen for julaften dukker opp rundt 15. desember. Siden oppdateres fire ganger i døgnet.`],
    [`Hva regnes som hvit jul?`, `Her regnes det som hvit jul når det ligger minst ${MIN} cm snø på bakken ved morgenmålingen julaften, målt ved nærmeste målestasjon.`],
  ];
  const body = `<div class="wrap">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'hvit-jul/')}">Hvit jul</a> / ${esc(p.name)}</p>
<h1>Blir det hvit jul i ${esc(p.name)} i ${xYear}?</h1>
<div class="answer card">${gauge(pct, 100, '%')}<div><p class="verdict">${verdict(pct)}</p><p>Så ofte har det vært hvit jul i ${esc(p.name)}: ${st.white} av ${st.n} julaftener med måling siden ${history.from} hadde minst ${MIN} cm snø. ${esc(p.name)} ligger som nummer ${p.rank} av ${ranked.length} steder.</p>${shareBtn('nb')}</div></div>
${bars(st)}
${statusHtml}
<div class="facts">
<div class="fact"><b>${Math.round(st.pct10)} %</b><span>hvit jul de siste 10 årene, altså ${trend} enn i hele perioden</span></div>
<div class="fact"><b>${st.max.cm} cm</b><span>mest snø julaften (${st.max.year})</span></div>
<div class="fact"><b>${st.lastWhite ? st.lastWhite.year : 'Ingen'}</b><span>siste hvite jul</span></div>
<div class="fact"><b>${st.dryStreak} år</b><span>lengste periode på rad uten hvit jul${st.dryEnd ? ` (fram til ${st.dryEnd})` : ''}</span></div>
</div>
<h2>Slik regner vi</h2>
<p>Tallene bygger på snødybde målt julaften ved ${st.station ? `${esc(st.station.name)}, ${st.station.km} km unna` : 'nærmeste målestasjon'}. Mangler stasjonen et år, bruker vi neste stasjon innen 35 km. Høyde over havet betyr mye: et nabolag høyere opp kan ha snø selv om stasjonen har bar bakke. <a href="${url(2, 'om/')}">Les mer om metoden</a>.</p>
<h2>Andre steder i nærheten</h2>
<ul class="chips">${near.map(({ o, km }) => `<li><a href="${url(2, `hvit-jul/${o.slug}/`)}">${esc(o.name)} <span class="small">${Math.round(o.st.pct)} % · ${Math.round(km)} km</span></a></li>`).join('')}</ul>
<h2 style="margin-top:28px">Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
</div>`;
  write(`hvit-jul/${p.slug}/index.html`, page({
    depth: 2, path: `hvit-jul/${p.slug}/`, title: `Blir det hvit jul i ${p.name} i ${xYear}? Sjansen er ${pct} %`,
    desc: `Det var hvit jul i ${p.name} ${st.white} av ${st.n} julaftener med måling siden ${history.from}. Se snødybden julaften år for år og prognosen fram mot jul.`,
    body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }],
  }));
}

// ---------- Nordlys ----------
function kpAt(t) {
  const list = live.kp || [];
  let v = list.length ? list[list.length - 1].kp : 2;
  for (const k of list) if (new Date(k.t) <= t) v = k.kp;
  return v;
}
function hourScores(p) {
  const fc = live.aurora[p.slug]?.forecast || [];
  const need = p.lat > 75 ? 1 : Math.max(0, (70 - p.lat) / 2.5);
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
  const all = auroraTonight();
  const labelNo = (s) => (s >= 50 ? 'God sjanse' : s >= 25 ? 'Mulig' : s > 0 ? 'Liten sjanse' : 'Usannsynlig');
  const lightNo = { dark: 'Mørkt', twi: 'Skumring', day: 'Dagslys' };
  const hh = (t) => fmtTime(t);
  const body = `<section class="hero"><div class="wrap" style="padding-bottom:clamp(28px,4vw,48px)">
<h1>Blir det nordlys i kveld?</h1>
<p>Nordlysvarsel time for time for ${all.length} steder i Nord-Norge og på Svalbard. Vi kombinerer skydekke, mørke og nordlysaktivitet, og oppdaterer fire ganger i døgnet.</p>
</div></section>
<section class="band"><div class="wrap">
<h2 style="margin-top:0">Best i kveld</h2>
<div class="cards">${all.map(({ p, best }) => `<a class="place" href="${url(1, `nordlys/${p.slug}/`)}"><span class="small">${esc(p.area)}</span><br><strong style="font-size:19px">${esc(p.name)}</strong><br><b>${best.score}</b> <span class="small">/ 100 · ${labelNo(best.score)}</span><br><span class="small">${best.score > 0 ? `Best rundt kl. ${hh(best.t)}, ${best.cloud} % skydekke` : 'Skyer eller dagslys stenger utsikten'}</span></a>`).join('')}</div>
<h2>Slik regner vi ut poengsummen</h2>
<p>Hver time får en poengsum fra 0 til 100. Den blir bare høy når det er mørkt, lite skyer og nok nordlysaktivitet (Kp-indeks) for breddegraden. Skyene avgjør oftest, så en kort kjøretur innover i landet kan gi mye bedre sjanse.</p>
<p class="small">Poengsummen er en indikator, ikke en garanti. <a href="${url(1, 'en/northern-lights/')}">In English</a>.</p>
</div></section>`;
  write('nordlys/index.html', page({ depth: 1, path: 'nordlys/', nav: 'nordlys', night: true, title: `Blir det nordlys i kveld? Nordlysvarsel for Nord-Norge | ${cfg.siteName}`, desc: `Nordlysvarsel time for time for ${all.length} steder i Nord-Norge og på Svalbard, basert på skydekke, mørke og Kp-indeks.`, body }));
  for (const { p, hours, best } of all) {
    const others = all.filter((a) => a.p !== p).slice(0, 4);
    const need = p.lat > 75 ? null : Math.max(0, (70 - p.lat) / 2.5);
    const faq = [
      [`Blir det nordlys i ${p.name} i kveld?`, best.score > 0 ? `Beste poengsum i ${p.name} i kveld er ${best.score} av 100 rundt kl. ${hh(best.t)}, med ${best.cloud} % skydekke. ${labelNo(best.score)}.` : `Det ser lite lovende ut i ${p.name} i kveld på grunn av skyer eller dagslys. Sjekk stedene under.`],
      [`Når er nordlyssesongen i ${p.name}?`, p.lat > 75 ? 'På Svalbard varer sesongen fra november til februar, når mørketida gir mørke hele døgnet.' : 'Fra slutten av august til begynnelsen av april, når himmelen er mørk og klar. Midtvinters gir flest mørke timer.'],
      [`Hvilken Kp-indeks trengs i ${p.name}?`, need === null ? 'Svalbard ligger nord for det vanlige nordlysbeltet, så også lav Kp kan gi nordlys, ofte midt på dagen i mørketida.' : `På denne breddegraden holder det vanligvis med Kp ${need.toFixed(0)}–${(need + 2).toFixed(0)}. Klar himmel betyr mer enn høy Kp.`],
    ];
    const body = `<div class="wrap">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, 'nordlys/')}">Nordlys</a> / ${esc(p.name)}</p>
<h1>Blir det nordlys i ${esc(p.name)} i kveld?</h1>
<div class="answer card">${gauge(best.score, 100, '/100')}<div><p class="verdict">${labelNo(best.score)}</p><p>${best.score > 0 ? `Best sjanse rundt kl. ${hh(best.t)}, med ${best.cloud} % skydekke og Kp ${best.kp.toFixed(1).replace('.', ',')}.` : 'Skyer eller dagslys stenger utsikten de neste 18 timene.'} ${esc(p.noteNo || '')}</p>${shareBtn('nb')}</div></div>
<h2>Time for time</h2>
<ul class="hours">${hours.map((h) => `<li class="${h === best && h.score > 0 ? 'best' : ''}"><span class="num">${hh(h.t)}</span><span><span class="tag ${h.light}">${lightNo[h.light]}</span></span><span class="cl">${h.cloud} % skyer</span><span class="meter" aria-label="Poengsum ${h.score}"><i style="width:${h.score}%"></i></span><span class="num">${h.score}</span></li>`).join('')}</ul>
<p class="small" style="margin-top:10px">Norsk tid. Mørket er beregnet ut fra solens posisjon, og skydekket kommer fra MET sin prognose. <a href="${url(2, `en/northern-lights/${p.slug}/`)}">In English</a>.</p>
<h2>Bedre sjanse et annet sted i kveld?</h2>
<ul class="chips">${others.map((o) => `<li><a href="${url(2, `nordlys/${o.p.slug}/`)}">${esc(o.p.name)} <span class="small">${o.best.score}/100</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
</div>`;
    write(`nordlys/${p.slug}/index.html`, page({ depth: 2, path: `nordlys/${p.slug}/`, nav: 'nordlys', night: true, title: `Blir det nordlys i ${p.name} i kveld? Nordlysvarsel | ${cfg.siteName}`, desc: `Se om det blir nordlys i ${p.name} i kveld, time for time, ut fra skydekke, mørke og Kp-indeks.`, body, jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] }));
  }
}

// ---------- Om ----------
write('om/index.html', page({ depth: 1, path: 'om/', nav: 'om', title: `Om tallene og metoden | ${cfg.siteName}`, desc: 'Slik regner vi ut sjansen for hvit jul og nordlysvarselet, og hvor dataene kommer fra.', body: `<div class="wrap" style="padding-top:28px">
<h1>Om tallene</h1>
<p>${esc(cfg.siteName)} viser hvor ofte det har vært hvit jul i norske byer, og hvordan været ser ut fram mot julaften. Alle tall kommer fra åpne data fra Meteorologisk institutt.</p>
<h2>Hvit jul</h2>
<p>Vi regner det som hvit jul når det ligger minst ${MIN} cm snø på bakken ved morgenmålingen 24. desember. For hvert sted henter vi målingen fra nærmeste stasjon som måler snødybde. Mangler den et år, bruker vi neste stasjon innen 35 km. Sjansen er andelen av årene fra ${history.from} til ${history.to} med hvit jul.</p>
<p>En stasjon er ett punkt. Snødybden kan variere mye innen samme kommune, særlig med høyden over havet.</p>
<h2>Prognosen</h2>
<p>Prognosen kommer fra MET sitt Locationforecast-API og oppdateres fire ganger i døgnet. Den går omtrent ni dager fram i tid. Nedbør regnes som snø når temperaturen er 0,5 °C eller lavere.</p>
<h2>Nordlys</h2>
<p>Nordlysvarselet gir hver time en poengsum fra 0 til 100. Den bygger på skydekket fra MET, mørket beregnet ut fra solens posisjon, og Kp-prognosen fra NOAA Space Weather Prediction Center, vektet etter breddegrad.</p>
<h2>Kilder og lisens</h2>
<p>Værdata: <a href="https://api.met.no/">MET Norway</a> og <a href="https://frost.met.no/">Frost</a>, lisensiert under CC BY 4.0 og NLOD. Kp-indeks: <a href="https://www.swpc.noaa.gov/">NOAA SWPC</a>.</p>
<h2>Kontakt</h2>
<p>${esc(cfg.contactEmail)}</p>
</div>` }));

// ---------- 404, sitemap, robots, CSS ----------
ABS = true;
writeFileSync(join(DIST, '404.html'), page({ depth: 0, path: '404.html', title: `Fant ikke siden | ${cfg.siteName}`, desc: 'Siden finnes ikke.', body: `<div class="wrap" style="padding:48px 16px"><h1>Fant ikke siden</h1><p><a href="${url(0, '')}">Til forsiden</a></p></div>` }));
sitemap.pop();
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map((p) => `<url><loc>${esc(abs(p))}</loc><lastmod>${now.toISOString().slice(0, 10)}</lastmod></url>`).join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${abs('sitemap.xml')}\n`);
mkdirSync(join(DIST, 'assets'), { recursive: true });
for (const f of readdirSync(join(ROOT, 'assets'))) copyFileSync(join(ROOT, 'assets', f), join(DIST, 'assets', f));
console.log(`Bygget ${sitemap.length} sider i dist/${SAMPLE ? ' (EKSEMPELDATA)' : ''}`);
