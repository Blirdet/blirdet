// Sidene for årshjulets klimaspørsmål: vår, sommerdekk, sommer, 17. mai, plante ute, midnattssol,
// sankthans, badevær, fellesferien, nattefrost, snøen, vinterdekk og høstferien.
// Tallene kommer fra data/klima.json (fetch-klima.mjs) med definisjonene i klima-lib.mjs.
// Midnattssol regnes ut fra solhøyden, som «Når kommer sola tilbake?».
// build.mjs kaller setupKlima() etter QUESTIONS, og render() når de andre sidene er laget.
import { DEF, doy, doyDate } from './klima-lib.mjs';

// Spørsmålene som er publisert. Et spørsmål legges til her når det er sjekket mot ekte data.
// De andre står som «Kommer» i årshjulet (bare synlig med showPlanned eller i forhåndsvisning).
const READY = new Set(['midnattssol', 'snoen', 'hostferie', 'var', 'sommerdekk', 'sommer', '17mai', 'plante', 'sankthans', 'bad', 'ferie', 'frost', 'vinterdekk']);

// Minst så mange år med målinger før et sted får egen side.
const MIN_YEARS = 12;

export function setupKlima(H) {
  const { klima, places, today, todayUTC, live, esc, url, ico, gauge, ring, shareBtn, searchBox, verdict, pctFmt, fmt1, r0, distKm, crumbsLd, page, write, cfg, SAFETY_NOTE, MONTHS_LONG, MONTHS_SHORT, osloParts, sunDay, sunElevation, solCandidates, DAY, hm, fmtTime, easterUTC } = H;
  const Q = {}, SEARCH = {}, UNIT = {}, HERO = {}, RENDER = [], OM = [];
  const todayDoy = doy(today.m, Math.min(today.d, today.m === 2 ? 28 : 31));
  const dLong = (n) => { const x = doyDate(n); return `${x.d}. ${MONTHS_LONG[x.m - 1]}`; };
  const dShort = (n) => { const x = doyDate(n); return `${x.d}. ${MONTHS_SHORT[x.m - 1]}`; };
  const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  const faqHtml = (faq) => faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
  const nearOf = (p, list) => list.filter((o) => o !== p).map((o) => ({ o, km: distKm(p, o) })).sort((a, b) => a.km - b.km).slice(0, 6);
  const byName = (a, b) => a.name.localeCompare(b.name, 'nb');
  const station = (h, k) => h.stations?.[k]?.[0];
  const stTxt = (s) => (s ? `, oftest ${s.name} (${s.km} km unna, ${s.masl} moh.)` : '');
  const safetyBox = `<p class="safety">${esc(SAFETY_NOTE)}</p>`;
  const from = klima?.from, to = klima?.to;

  // Prognosen per døgn (norsk tid): laveste og høyeste temperatur, nedbør og nedbør som snø.
  function fcDays(p) {
    const out = new Map();
    for (const x of live.places?.[p.slug]?.forecast || []) {
      const t = new Date(x.t), k = osloParts(t), key = Date.UTC(k.y, k.m - 1, k.d);
      if (key < todayUTC) continue;
      if (!out.has(key)) out.set(key, { t: key, min: Infinity, max: -Infinity, rr: 0, snow: 0, hours: 0, night: Infinity });
      const d = out.get(key);
      d.min = Math.min(d.min, x.temp); d.max = Math.max(d.max, x.temp); d.rr += x.precip || 0; d.hours += x.hours || 1;
      if (x.temp <= 0.5) d.snow += x.precip || 0;
      if (k.h <= 8) d.night = Math.min(d.night, x.temp);
    }
    return [...out.values()].filter((d) => d.hours >= 18);
  }
  const wday = (t) => new Intl.DateTimeFormat('nb-NO', { timeZone: 'UTC', weekday: 'long' }).format(new Date(t));

  // ================= «Når skjer det?» =================
  // value(år) gir dagnummer, Infinity (skjedde ikke det året, sent) eller -Infinity (skjedde ikke, tidlig).
  const pctl = (xs, q) => xs[Math.min(xs.length - 1, Math.max(0, Math.round(q * (xs.length - 1))))];
  function whenStats(p, value, headline) {
    const h = klima?.places?.[p.slug];
    if (!h) return null;
    const ys = h.years.map((r) => ({ y: r.y, v: value(r) })).filter((r) => r.v !== null && r.v !== undefined);
    if (ys.length < MIN_YEARS) return null;
    const vals = ys.map((r) => r.v).sort((a, b) => a - b);
    const fin = vals.filter(Number.isFinite);
    if (fin.length < Math.ceil(ys.length / 2)) return null;
    const st = { h, years: ys, n: ys.length, p10: pctl(vals, 0.1), p50: pctl(vals, 0.5), p90: pctl(vals, 0.9), min: fin[0], max: fin[fin.length - 1], never: vals.length - fin.length };
    st.main = st[headline];
    st.by = (d) => ys.filter((r) => r.v <= d).length;
    return Number.isFinite(st.main) ? st : null;
  }
  // Søyler: antall år per uke i vinduet.
  function weekBars(st, a, b, label) {
    const weeks = [];
    for (let s = a; s <= b; s += 7) weeks.push({ s, n: st.years.filter((r) => r.v >= s && r.v < s + 7).length });
    const max = Math.max(1, ...weeks.map((w) => w.n));
    let last = -1;
    const axis = weeks.map((w) => { const m = doyDate(w.s).m; const t = m !== last ? MONTHS_SHORT[m - 1].replace('.', '') : ''; last = m; return `<span>${t}</span>`; }).join('');
    return `<div class="kb-bars" role="img" aria-label="${esc(label)}">${weeks.map((w) => `<span title="Uka fra ${dShort(w.s)}: ${pl(w.n, 'år', 'år')}"><i style="height:${w.n ? Math.max(4, Math.round((w.n / max) * 100)) : 0}%"></i></span>`).join('')}</div>
<div class="kb-axis" style="grid-template-columns:repeat(${weeks.length},1fr)">${axis}</div>`;
  }
  function whenTiles(st, neverTxt, mark) {
    const all = [];
    for (let y = from; y <= to; y++) all.push(st.years.find((r) => r.y === y) || { y, na: true });
    return `<ul class="tiles kt" style="list-style:none;margin:0;padding:0">${all.map((r) => r.na ? `<li class="tile na" title="${r.y}: for lite data"><b>${r.y}</b>–</li>`
      : !Number.isFinite(r.v) ? `<li class="tile" title="${r.y}: ${neverTxt}"><b>${r.y}</b>${neverTxt}</li>`
      : `<li class="tile${mark(r.v) ? ' w' : ''}" title="${r.y}: ${dLong(r.v)}"><b>${r.y}</b>${dShort(r.v)}</li>`).join('')}</ul>`;
  }

  function whenQuestion(cfgQ) {
    const { key, path, crumb, value, headline, win } = cfgQ;
    if (!READY.has(key) && !H.SAMPLE) return;
    const list = places.map((p) => ({ p, st: whenStats(p, value, headline) })).filter((x) => x.st);
    for (const x of list) x.p[`k_${key}`] = x.st;
    const ranked = list.map((x) => x.p).sort((a, b) => a[`k_${key}`].main - b[`k_${key}`].main || byName(a, b));
    if (!ranked.length) return;
    const S = (p) => p[`k_${key}`];
    const F = cfgQ.fmt || dShort, FC = cfgQ.fmtCols || dShort;
    const inSeason = todayDoy >= win[0] - 21 && todayDoy <= win[1];
    const oslo = ranked.find((p) => p.name === 'Oslo') || ranked[0];
    Q[key] = {
      path,
      active: cfgQ.active || (() => cfgQ.months.includes(today.m)),
      when: () => cfgQ.whenTxt(oslo, S(oslo)),
      sub: () => cfgQ.subTxt(oslo, S(oslo)),
    };
    SEARCH[key] = (depth) => ranked.map((p) => [p.name, url(depth, `${path}${p.slug}/`), F(S(p).main), +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug]);
    UNIT[key] = '';
    // Forsiden: andelen år der det hadde skjedd innen i dag.
    HERO[key] = () => ({
      list: ranked, pct: (p) => (S(p).by(todayDoy) / S(p).n) * 100, path: (p) => `${path}${p.slug}/`, count: (p) => [S(p).by(todayDoy), S(p).n],
      cells: (p) => { let s = ''; for (let y = from; y <= to; y++) { const r = S(p).years.find((x) => x.y === y); s += !r ? 'x' : r.v <= todayDoy ? 'w' : 'o'; } return s; },
      kicker: cfgQ.heroKicker(), h1: cfgQ.h1Index, lead: cfgQ.leadIndex, phrase: cfgQ.heroPhrase(), yes: cfgQ.heroYes, no: cfgQ.heroNo, icon: cfgQ.icon, from, to,
      top: cfgQ.firstTitle, bottom: cfgQ.lastTitle, all: path, method: cfgQ.method, title: cfgQ.titleIndex, desc: cfgQ.descIndex(ranked.length),
    });
    if (cfgQ.omTitle) OM.push(`<h2>${esc(cfgQ.omTitle)}</h2>\n<p>${cfgQ.omText}</p>`);

    RENDER.push(() => {
      const first = ranked.slice(0, 8), last = ranked.slice(-8).reverse();
      const rl = (xs) => `<ol class="rank kr">${xs.map((p) => `<li><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)}</a><span class="num">${F(S(p).main)}</span></li>`).join('')}</ol>`;
      const cols = headline === 'p90' ? ['p50', 'p10'] : headline === 'p10' ? ['p50', 'p90'] : ['p10', 'p90'];
      const colName = { p10: 'Tidlig år', p50: cfgQ.colMid || 'Vanlig år', p90: 'Sent år' };
      const rows = [...ranked].map((p) => `<tr><td><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)}</a></td><td>${esc(p.region)}</td><td class="num"><b>${F(S(p).main)}</b></td>${cols.map((c) => `<td class="num">${Number.isFinite(S(p)[c]) ? FC(S(p)[c]) : c === 'p10' ? '–' : cfgQ.neverShort}</td>`).join('')}</tr>`).join('');
      const idx = `<section class="hero hero-k"><div class="wrap" style="padding-bottom:clamp(32px,5vw,56px)">
<p class="kicker" style="color:var(--nightSoft)">${esc(cfgQ.kickerIndex())}</p>
<h1>${esc(cfgQ.h1Index)}</h1>
<p class="lead">${esc(cfgQ.leadIndex)}</p>
${searchBox('q')}
</div></section>
<section class="band"><div class="wrap">
${cfgQ.safety ? safetyBox : ''}
${cfgQ.indexIntro ? cfgQ.indexIntro() : ''}
<div class="grid2">
<div class="flat"><h2>${esc(cfgQ.firstTitle)}</h2>${rl(first)}</div>
<div class="flat"><h2>${esc(cfgQ.lastTitle)}</h2>${rl(last)}</div>
</div>
<h2>Alle steder</h2>
<div class="scroll card" style="padding:6px 14px"><table>
<thead><tr><th>Sted</th><th>Fylke</th><th class="num">${esc(cfgQ.colMain)}</th>${cols.map((c) => `<th class="num">${esc(colName[c])}</th>`).join('')}</tr></thead>
<tbody>${rows}</tbody></table></div>
<p class="small" style="margin-top:10px">Tidlig og sent år: ett av ti år kom det før eller etter denne datoen.</p>
<p class="method" style="margin-top:28px">${cfgQ.method} <a href="${url(1, 'om/')}">Les mer om tallene</a></p>
</div></section>`;
      write(`${path}index.html`, page({ depth: 1, path, nav: key, title: `${cfgQ.titleIndex} | ${cfg.siteName}`, desc: cfgQ.descIndex(ranked.length), body: idx }));

      for (const p of ranked) {
        const st = S(p), md = doyDate(st.main);
        const near = nearOf(p, ranked);
        const status = cfgQ.status ? cfgQ.status(p, st) : null;
        const faq = cfgQ.faq(p, st);
        const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, path)}">${esc(crumb)}</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>${esc(cfgQ.h1Place(p))}</h1>
<div class="answer card${F(st.main) === dShort(st.main) ? '' : ' nog'}">${F(st.main) === dShort(st.main) ? gauge(md.d, new Date(Date.UTC(2025, md.m, 0)).getUTCDate(), MONTHS_SHORT[md.m - 1]) : ''}<div><p class="verdict">${esc(cfgQ.verdictTxt(st))}</p><p>${cfgQ.answer(p, st)}</p><div class="actions">${shareBtn('nb')}</div></div></div>
${cfgQ.safety ? safetyBox : ''}
${status ? `<section class="status card${status.level ? ` lvl-${status.level}` : ''}"><div class="status-head">${ico(status.icon)}<h2>${esc(status.head)}</h2></div><p>${status.text}</p></section>` : ''}
<div class="facts">${cfgQ.facts(p, st).map(([b, s]) => `<div class="fact"><b>${b}</b><span>${s}</span></div>`).join('')}</div>
<section><h2>${esc(cfgQ.barsTitle(p))}</h2>${weekBars(st, win[0], win[1], cfgQ.barsTitle(p))}<p class="small" style="margin-top:8px">Hver søyle er én uke. Høyden viser hvor mange av årene ${esc(cfgQ.barsWhat)} den uka.</p></section>
<section class="years"><h2>${st.n} år i ${esc(p.name)}</h2>${whenTiles(st, cfgQ.neverShort, (v) => v <= st.main)}
<div class="legend"><span><i class="w"></i>${esc(cfgQ.legendEarly)}</span><span><i></i>${esc(cfgQ.legendLate)}</span><span><i class="na"></i>For lite data</span></div></section>
${cfgQ.extra ? cfgQ.extra(p, st) : ''}
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `${path}${o.slug}/`)}">${ico(cfgQ.icon, `c-${cfgQ.color}`)}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${F(S(o).main)}</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faqHtml(faq)}
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
        write(`${path}${p.slug}/index.html`, page({ depth: 2, path: `${path}${p.slug}/`, nav: key, title: cfgQ.titlePlace(p, st), desc: cfgQ.descPlace(p, st), body, jsonld: [faqLd(faq), crumbsLd([['Forside', ''], [crumb, path], [p.name, `${path}${p.slug}/`]])] }));
      }
    });
  }

  // Frost og snø i prognosen, for status på frost-, snø- og dekksidene.
  function frostAhead(p) {
    const days = fcDays(p).filter((d) => Number.isFinite(d.night));
    const f = days.find((d) => d.night < 0);
    return { f, days };
  }
  function snowAhead(p) { return fcDays(p).find((d) => d.snow >= 1); }
  const frostStatus = (p, st, label) => {
    const { f, days } = frostAhead(p);
    if (!days.length) return null;
    if (f) return { head: `Prognosen viser frost natt til ${wday(f.t)}`, icon: 'snow', level: 'lav', text: `Laveste temperatur natt til ${wday(f.t)} ${dLong(doy(new Date(f.t).getUTCMonth() + 1, new Date(f.t).getUTCDate()))}: ${r0(f.night)} °C. ${label}` };
    const lo = Math.min(...days.map((d) => d.night));
    return { head: 'Ingen frost i prognosen', icon: 'sun', level: 'høy', text: `Kaldeste natt de neste ${days.length} dagene ser ut til å bli ${r0(lo)} °C. Prognosen oppdateres fire ganger i døgnet.` };
  };

  if (klima) {
    const N = from && to ? `${from} til ${to}` : '';
    // ---------- Når kommer våren? ----------
    whenQuestion({
      key: 'var', path: 'varen/', crumb: 'Våren', months: [3], icon: 'sun', color: 'var', headline: 'p50', win: [doy(2, 1), doy(5, 31)],
      value: (r) => (r.var === undefined ? null : r.var === -1 ? Infinity : r.var),
      fmt: (v) => (v <= doy(2, 7) ? 'Ingen vinter' : dShort(v)),
      neverShort: 'Ikke før juli',
      h1Index: 'Når kommer våren?', leadIndex: 'Se når døgntemperaturen pleier å holde seg over null der du bor, og hvor tidlig og sent våren har kommet.',
      kickerIndex: () => 'Våren', heroKicker: () => `${dLong(todayDoy)}`,
      heroPhrase: () => `år hadde våren kommet innen ${dLong(todayDoy)}.`, heroYes: 'Våren var kommet', heroNo: 'Ikke ennå',
      firstTitle: 'Våren kommer først', lastTitle: 'Våren kommer sist', colMain: 'Vanlig dato',
      titleIndex: `Når kommer våren? Datoen for ${places.length} steder`, descIndex: (n) => `Se når våren pleier å komme i ${n} norske byer, regnet ut fra døgntemperaturen de siste 30 årene.`,
      method: `Våren regnes fra første dag i den første perioden med døgnmiddeltemperatur over 0 °C sju dager på rad, fra 1. februar. Målingene kommer fra nærmeste målestasjon, ${N}.`,
      omTitle: 'Våren og sommeren', omText: `Vi bruker de vanlige meteorologiske definisjonene. Våren kommer den første dagen i den første perioden der døgnmiddeltemperaturen er over 0 °C sju dager på rad, regnet fra 1. februar. Sommeren kommer på samme måte når døgnmiddeltemperaturen er over 10 °C sju dager på rad, regnet fra 1. april. Vanlig dato er midtverdien (medianen) av årene ${N}. Tidlig og sent år er datoene som bare ett av ti år var tidligere eller senere.`,
      whenTxt: (p, st) => `Oslo: ${dShort(st.main)}`, subTxt: () => 'Når døgntemperaturen holder seg over null',
      h1Place: (p) => `Når kommer våren i ${p.name}?`,
      verdictTxt: (st) => (today.m >= 2 && today.m <= 6 && Number.isFinite(st.p90) && todayDoy > st.p90 ? 'Våren har kommet' : st.main <= doy(2, 7) ? 'Ofte ingen vinter' : 'Vanlig dato'),
      answer: (p, st) => st.main <= doy(2, 7) ? `I ${esc(p.name)} blir det ofte ingen ordentlig vinter. <b>${st.years.filter((r) => r.v === doy(2, 1)).length} av ${st.n} år</b> holdt døgntemperaturen seg over null en hel uke allerede fra 1. februar, og da regnes våren for å være der.${Number.isFinite(st.p90) ? ` Ett av ti år kom våren ikke før ${dLong(st.p90)}.` : ''}` : `Våren kommer vanligvis <b>${dLong(st.main)}</b> i ${esc(p.name)}. Det er da døgntemperaturen har holdt seg over null en hel uke. Ett av ti år kom den før ${dLong(st.p10)}${Number.isFinite(st.p90) ? `, og ett av ti år etter ${dLong(st.p90)}` : ''}.`,
      status: (p, st) => (todayDoy >= doy(2, 1) && todayDoy <= doy(5, 31) ? { head: `Våren hadde kommet innen i dag ${st.by(todayDoy)} av ${st.n} år`, icon: 'sun', text: `Fram til ${dLong(todayDoy)} hadde våren kommet i ${esc(p.name)} ${st.by(todayDoy)} av ${st.n} år fra ${from} til ${to}.` } : null),
      facts: (p, st) => [[(st.main <= doy(2, 7) ? 'Ingen vinter' : dShort(st.main)), st.main <= doy(2, 7) ? 'i et vanlig år' : 'vanlig dato for våren'], [dShort(st.min), `tidligst på ${st.n} år`], [Number.isFinite(st.max) ? dShort(st.max) : '–', `senest på ${st.n} år`], [`${st.years.filter((r) => r.v === doy(2, 1)).length} år`, 'med vår allerede 1. februar']],
      barsTitle: (p) => `Når våren kom i ${p.name}`, barsWhat: 'våren kom',
      legendEarly: 'Før vanlig dato', legendLate: 'Senere',
      faq: (p, st) => [
        [`Når kommer våren i ${p.name}?`, st.main <= doy(2, 7) ? `Ofte er den der allerede 1. februar, fordi det ikke blir noen ordentlig vinter. Det skjedde ${st.years.filter((r) => r.v === doy(2, 1)).length} av ${st.n} år fra ${from} til ${to}. Ett av ti år kom våren før ${dLong(st.p10)}${Number.isFinite(st.p90) ? `, og ett av ti år etter ${dLong(st.p90)}` : ''}.` : `Vanligvis ${dLong(st.main)}. Det er midtverdien for årene ${from} til ${to}. Ett av ti år kom våren før ${dLong(st.p10)}.`],
        ['Hva regnes som vår?', 'Meteorologisk vår starter den første dagen i den første perioden der døgnmiddeltemperaturen er over 0 °C sju dager på rad. Vi regner fra 1. februar.'],
        [`Hva er det tidligste våren har kommet i ${p.name}?`, `${dLong(st.min)} ${st.years.find((r) => r.v === st.min).y}. Kommer våren 1. februar, var det ofte ingen ordentlig vinter det året.`],
        [`Har våren kommet senere de siste årene?`, (() => { const a = st.years.filter((r) => r.y < from + 15 && Number.isFinite(r.v)).map((r) => r.v).sort((x, y) => x - y), b = st.years.filter((r) => r.y >= from + 15 && Number.isFinite(r.v)).map((r) => r.v).sort((x, y) => x - y); if (a.length < 5 || b.length < 5) return 'Det finnes for få målinger til å si det.'; const ma = pctl(a, 0.5), mb = pctl(b, 0.5), d = ma - mb; return Math.abs(d) < 4 ? `Omtrent som før. Vanlig dato var ${dLong(ma)} i ${from}–${from + 14} og ${dLong(mb)} i ${from + 15}–${to}.` : `Våren har kommet ${Math.abs(d)} dager ${d > 0 ? 'tidligere' : 'senere'}: vanlig dato var ${dLong(ma)} i ${from}–${from + 14} og ${dLong(mb)} i ${from + 15}–${to}.`; })()],
        ['Hvilken målestasjon brukes?', `Døgntemperaturen kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'tg'))}.`],
      ],
      titlePlace: (p, st) => `Når kommer våren i ${p.name}? Vanligvis ${dLong(st.main)}`,
      descPlace: (p, st) => `Våren kommer vanligvis ${dLong(st.main)} i ${p.name}, men har kommet alt fra ${dLong(st.min)} til ${Number.isFinite(st.max) ? dLong(st.max) : 'sommeren'}. Se år for år.`,
    });

    // ---------- Sommerdekk ----------
    const nextEaster = easterUTC(today.m >= 6 ? today.y + 1 : today.y);
    const pigEnd = nextEaster + 7 * DAY; // første søndag etter 2. påskedag
    const pigYear = new Date(pigEnd).getUTCFullYear();
    const north = (p) => ['Nordland', 'Troms', 'Finnmark'].includes(p.region);
    const junF = (v) => (v >= doy(5, 31) ? 'Juni' : dShort(v));
    const pigEndTxt = (p) => (north(p) ? '30. april' : `${new Date(pigEnd).getUTCDate()}. ${MONTHS_LONG[new Date(pigEnd).getUTCMonth()]}`);
    whenQuestion({
      key: 'sommerdekk', path: 'sommerdekk/', crumb: 'Sommerdekk', months: [4], icon: 'calendar', color: 'gray', headline: 'p90', safety: true, win: [doy(3, 1), doy(6, 15)],
      value: (r) => (r.lastFrost === undefined ? null : r.lastFrost === -1 ? -Infinity : Math.min(r.lastFrost, doy(5, 31))),
      fmt: junF, fmtCols: junF,
      neverShort: 'Ingen frost',
      h1Index: 'Når kan jeg bytte til sommerdekk?', leadIndex: 'Se når den siste frostnatta pleier å komme der du bor, og når piggdekkene må av.',
      kickerIndex: () => `Piggdekk til og med ${pigEndTxt({})} ${pigYear} i Sør-Norge`, heroKicker: () => `Piggdekk til og med ${pigEndTxt({})}`,
      heroPhrase: () => `år var siste frostnatt over innen ${dLong(todayDoy)}.`, heroYes: 'Siste frost var over', heroNo: 'Frost senere',
      firstTitle: 'Tidligst trygt', lastTitle: 'Senest trygt', colMain: 'Frost bare 1 av 10 år etter', colMid: 'Vanlig siste frost',
      titleIndex: `Når kan jeg bytte til sommerdekk ${pigYear}? Siste frost der du bor`, descIndex: (n) => `Se når den siste frostnatta om våren pleier å komme i ${n} norske byer, og når piggdekkene må av i ${pigYear}.`,
      method: `Siste frostnatt er den siste dagen før 1. august med minimumstemperatur under 0 °C ved nærmeste målestasjon, ${N}. Datoen vi viser er den som bare ett av ti år hadde frost senere. Har det vært frost i juni eller juli mer enn ett av ti år, står det «Juni». Frost kan gi glatte veier, særlig om morgenen og i høyden.`,
      indexIntro: () => `<p>Piggdekk kan brukes til og med første søndag etter 2. påskedag, som er <b>${pigEndTxt({})} ${pigYear}</b>. I Nordland, Troms og Finnmark gjelder 30. april. Piggfrie vinterdekk kan brukes hele året, og føret kan kreve vinterdekk også etter datoen (<a href="https://www.vegvesen.no/kjoretoy/eie-og-vedlikeholde/dekk-og-kjetting/">Statens vegvesen</a>).</p>`,
      omTitle: 'Frost og dekk', omText: `Siste frostnatt om våren er den siste dagen før 1. august med minimumstemperatur under 0 °C. Første frostnatt om høsten er den første dagen fra 1. juli med minimumstemperatur under 0 °C. Første snø er den første dagen fra 1. august med minst ${DEF.snowCm} cm snø på bakken. For vinterdekk bruker vi det som kommer først av frost og snø. Datoene for piggdekk er fra Statens vegvesen. Temperaturen måles to meter over bakken, så det kan være frost på bakken og på veien selv om målingen viser litt over null.`,
      whenTxt: () => `Piggdekk av ${pigEndTxt({})}`, subTxt: () => 'Siste frostnatt og piggdekkdatoen',
      h1Place: (p) => `Når kan jeg bytte til sommerdekk i ${p.name}?`,
      verdictTxt: (st) => (st.main >= doy(5, 31) ? 'Frost også i juni' : 'Frost bare 1 av 10 år etter'),
      answer: (p, st) => `${st.main >= doy(5, 31) ? `I ${esc(p.name)} har det vært frost i juni eller senere mer enn ett av ti år. Skal du kjøre tidlig om morgenen eller over fjellet, bør du <b>følge med på varselet også i juni</b>.` : `Etter <b>${dLong(st.main)}</b> har det vært frost i ${esc(p.name)} bare ett av ti år.`} Siste frostnatt kommer vanligvis ${!Number.isFinite(st.p50) ? 'før mars' : st.p50 >= doy(5, 31) ? 'i juni eller senere' : dLong(st.p50)}. Piggdekk kan brukes til og med ${pigEndTxt(p)}.`,
      status: (p, st) => (today.m >= 3 && today.m <= 5 ? frostStatus(p, st, 'Vent med å bytte til frosten er over, eller bruk piggfrie vinterdekk.') : null),
      facts: (p, st) => [[pigEndTxt(p), `siste dag med piggdekk ${pigYear}`], [Number.isFinite(st.p50) ? junF(st.p50) : '–', 'vanlig siste frostnatt'], [junF(st.main), st.main >= doy(5, 31) ? 'frost mer enn 1 av 10 år' : 'frost bare 1 av 10 år etter'], [junF(st.max), `seneste frostnatt på ${st.n} år`]],
      barsTitle: (p) => `Siste frostnatt i ${p.name}`, barsWhat: 'hadde siste frostnatt',
      legendEarly: 'Siste frost før datoen', legendLate: 'Senere frost',
      faq: (p, st) => [
        [`Når kan jeg bytte til sommerdekk i ${p.name}?`, st.main >= doy(5, 31) ? `Mer enn ett av ti år fra ${from} til ${to} var det frost i juni eller senere. Følg med på prognosen og føret, særlig om morgenen og over fjellet.` : `Etter ${dLong(st.main)} har det vært frost bare ett av ti år fra ${from} til ${to}. Følg likevel med på prognosen og føret.`],
        [`Hvor lenge kan jeg kjøre med piggdekk i ${pigYear}?`, north(p) ? 'I Nordland, Troms og Finnmark kan piggdekk brukes til og med 30. april. Krever føret det, kan du bruke piggdekk også etter datoen.' : `Til og med første søndag etter 2. påskedag, som er ${pigEndTxt(p)} ${pigYear}. Krever føret det, kan du bruke piggdekk også etter datoen.`],
        ['Kan jeg kjøre med piggfrie vinterdekk etter datoen?', 'Ja. Piggfrie vinterdekk kan brukes hele året. Datoen gjelder bare piggdekk.'],
        [`Hva er det seneste det har vært frost i ${p.name}?`, `${dLong(st.max)} ${st.years.find((r) => r.v === st.max).y}.`],
        ['Hvilken målestasjon brukes?', `Minimumstemperaturen kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'tn'))}. Den måles to meter over bakken, så det kan være frost på veien selv om målingen er litt over null.`],
      ],
      titlePlace: (p, st) => `Når kan jeg bytte til sommerdekk i ${p.name}? Frost sjelden etter ${dLong(st.main)}`,
      descPlace: (p, st) => `Etter ${dLong(st.main)} har det vært frost i ${p.name} bare ett av ti år. Piggdekk kan brukes til og med ${pigEndTxt(p)} ${pigYear}.`,
    });

    // ---------- Når kommer sommeren? ----------
    whenQuestion({
      key: 'sommer', path: 'sommeren/', crumb: 'Sommeren', months: [5], icon: 'sun', color: 'sun', headline: 'p50', win: [doy(4, 1), doy(8, 31)],
      value: (r) => (r.sommer === undefined ? null : r.sommer === -1 ? Infinity : r.sommer),
      neverShort: 'Kom ikke',
      h1Index: 'Når kommer sommeren?', leadIndex: 'Se når døgntemperaturen pleier å holde seg over ti grader der du bor.',
      kickerIndex: () => 'Sommeren', heroKicker: () => dLong(todayDoy),
      heroPhrase: () => `år hadde sommeren kommet innen ${dLong(todayDoy)}.`, heroYes: 'Sommeren var kommet', heroNo: 'Ikke ennå',
      firstTitle: 'Sommeren kommer først', lastTitle: 'Sommeren kommer sist', colMain: 'Vanlig dato',
      titleIndex: `Når kommer sommeren? Datoen for ${places.length} steder`, descIndex: (n) => `Se når sommeren pleier å komme i ${n} norske byer, regnet ut fra døgntemperaturen de siste 30 årene.`,
      method: `Sommeren regnes fra første dag i den første perioden med døgnmiddeltemperatur over 10 °C sju dager på rad, fra 1. april. Målingene kommer fra nærmeste målestasjon, ${N}.`,
      omTitle: null,
      whenTxt: (p, st) => `Oslo: ${dShort(st.main)}`, subTxt: () => 'Når døgntemperaturen holder seg over ti grader',
      h1Place: (p) => `Når kommer sommeren i ${p.name}?`,
      verdictTxt: () => 'Vanlig dato',
      answer: (p, st) => `Sommeren kommer vanligvis <b>${dLong(st.main)}</b> i ${esc(p.name)}. Det er da døgntemperaturen har holdt seg over ti grader en hel uke. Ett av ti år kom den før ${dLong(st.p10)}${Number.isFinite(st.p90) ? `, og ett av ti år etter ${dLong(st.p90)}` : ''}.${st.never ? ` ${pl(st.never, 'år', 'år')} kom den aldri.` : ''}`,
      status: (p, st) => (todayDoy >= doy(4, 15) && todayDoy <= doy(7, 31) ? { head: `Sommeren hadde kommet innen i dag ${st.by(todayDoy)} av ${st.n} år`, icon: 'sun', text: `Fram til ${dLong(todayDoy)} hadde sommeren kommet i ${esc(p.name)} ${st.by(todayDoy)} av ${st.n} år fra ${from} til ${to}.` } : null),
      facts: (p, st) => [[dShort(st.main), 'vanlig dato for sommeren'], [dShort(st.min), `tidligst på ${st.n} år`], [Number.isFinite(st.max) ? dShort(st.max) : '–', `senest på ${st.n} år`], [`${st.never} år`, 'uten sommer etter definisjonen']],
      barsTitle: (p) => `Når sommeren kom i ${p.name}`, barsWhat: 'sommeren kom',
      legendEarly: 'Før vanlig dato', legendLate: 'Senere',
      faq: (p, st) => [
        [`Når kommer sommeren i ${p.name}?`, `Vanligvis ${dLong(st.main)}. Det er midtverdien for årene ${from} til ${to}.`],
        ['Hva regnes som sommer?', 'Meteorologisk sommer starter den første dagen i den første perioden der døgnmiddeltemperaturen er over 10 °C sju dager på rad.'],
        [`Hva er det tidligste sommeren har kommet i ${p.name}?`, `${dLong(st.min)} ${st.years.find((r) => r.v === st.min).y}.`],
        [`Har det vært år uten sommer i ${p.name}?`, st.never ? `Ja, ${pl(st.never, 'år', 'år')} av ${st.n} holdt døgntemperaturen seg aldri over ti grader en hel uke: ${st.years.filter((r) => !Number.isFinite(r.v)).map((r) => r.y).join(', ')}.` : `Nei. Alle år fra ${from} til ${to} hadde minst én uke med døgnmiddel over ti grader.`],
        ['Hvilken målestasjon brukes?', `Døgntemperaturen kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'tg'))}.`],
      ],
      titlePlace: (p, st) => `Når kommer sommeren i ${p.name}? Vanligvis ${dLong(st.main)}`,
      descPlace: (p, st) => `Sommeren kommer vanligvis ${dLong(st.main)} i ${p.name}. Se hvor tidlig og sent den har kommet de siste 30 årene.`,
    });

    // ---------- Plante ute ----------
    whenQuestion({
      key: 'plante', path: 'plante-ute/', crumb: 'Plante ute', months: [5], icon: 'calendar', color: 'var', headline: 'p90', safety: true, win: [doy(3, 15), doy(6, 30)],
      value: (r) => (r.lastFrost === undefined ? null : r.lastFrost === -1 ? -Infinity : r.lastFrost),
      neverShort: 'Ingen frost',
      h1Index: 'Når kan jeg plante ute?', leadIndex: 'Se når den siste frostnatta pleier å komme der du bor, så du vet når det er trygt å sette ut planter.',
      kickerIndex: () => 'Siste frostnatt', heroKicker: () => dLong(todayDoy),
      heroPhrase: () => `år var siste frostnatt over innen ${dLong(todayDoy)}.`, heroYes: 'Frosten var over', heroNo: 'Frost senere',
      firstTitle: 'Tidligst trygt å plante', lastTitle: 'Senest trygt å plante', colMain: 'Trygg dato', colMid: 'Vanlig siste frost',
      titleIndex: 'Når kan jeg plante ute? Siste frostnatt der du bor', descIndex: (n) => `Se når den siste frostnatta om våren pleier å komme i ${n} norske byer, og når det er trygt å plante ute.`,
      method: `Trygg dato er datoen som bare ett av ti år hadde frost senere. Siste frostnatt er den siste dagen før 1. august med minimumstemperatur under 0 °C ved nærmeste målestasjon, ${N}. I hager i søkk og innlandet kan det være kaldere enn ved stasjonen.`,
      omTitle: null,
      whenTxt: (p, st) => `Oslo: ${dShort(st.main)}`, subTxt: () => 'Siste frostnatt om våren',
      h1Place: (p) => `Når kan jeg plante ute i ${p.name}?`,
      verdictTxt: (st) => (todayDoy > st.main && todayDoy < doy(8, 1) ? 'Trygt nå' : 'Trygg dato'),
      answer: (p, st) => `Etter <b>${dLong(st.main)}</b> har det vært frost i ${esc(p.name)} bare ett av ti år. Siste frostnatt kommer vanligvis ${Number.isFinite(st.p50) ? dLong(st.p50) : 'tidlig'}, så frostømfintlige planter bør vente til etter datoen.`,
      status: (p, st) => (today.m >= 4 && today.m <= 6 ? frostStatus(p, st, 'Dekk til eller vent med å sette ut planter som tåler lite frost.') : null),
      facts: (p, st) => [[dShort(st.main), 'trygg dato (frost 1 av 10 år etter)'], [Number.isFinite(st.p50) ? dShort(st.p50) : '–', 'vanlig siste frostnatt'], [dShort(st.max), `seneste frostnatt på ${st.n} år`], [`${st.years.filter((r) => r.v >= doy(6, 1)).length} år`, 'med frost i juni']],
      barsTitle: (p) => `Siste frostnatt i ${p.name}`, barsWhat: 'hadde siste frostnatt',
      legendEarly: 'Frosten over før trygg dato', legendLate: 'Frost etter trygg dato',
      faq: (p, st) => [
        [`Når kan jeg plante ute i ${p.name}?`, `Etter ${dLong(st.main)}. Da har det vært frost bare ett av ti år fra ${from} til ${to}. Planter som tåler litt kulde kan ofte settes ut tidligere.`],
        [`Når er siste frostnatt i ${p.name}?`, `Vanligvis ${Number.isFinite(st.p50) ? dLong(st.p50) : 'før mars'}. Den seneste var ${dLong(st.max)} ${st.years.find((r) => r.v === st.max).y}.`],
        ['Hva regnes som frost?', 'Minimumstemperatur under 0 °C, målt to meter over bakken. Ved bakken kan det være noen grader kaldere en klar natt, så det kan bli bakkefrost selv om målingen viser litt over null.'],
        ['Hva gjør jeg hvis prognosen viser frost?', 'Dekk til plantene med fiberduk, eller ta dem inn over natta. Vann gjerne om kvelden, fuktig jord holder bedre på varmen.'],
        ['Hvilken målestasjon brukes?', `Minimumstemperaturen kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'tn'))}.`],
      ],
      titlePlace: (p, st) => `Når kan jeg plante ute i ${p.name}? Trygt etter ${dLong(st.main)}`,
      descPlace: (p, st) => `Etter ${dLong(st.main)} har det vært frost i ${p.name} bare ett av ti år. Se siste frostnatt år for år.`,
    });

    // ---------- Nattefrost ----------
    whenQuestion({
      key: 'frost', path: 'nattefrost/', crumb: 'Nattefrost', months: [8], icon: 'snow', color: 'jul', headline: 'p50', safety: true, win: [doy(8, 1), doy(12, 1)],
      active: () => [8, 9, 10].includes(today.m),
      value: (r) => (r.firstFrost === undefined ? null : r.firstFrost === -1 ? Infinity : r.firstFrost),
      neverShort: 'Ingen frost',
      h1Index: 'Blir det nattefrost?', leadIndex: 'Se når den første frostnatta om høsten pleier å komme der du bor, og om prognosen viser frost.',
      kickerIndex: () => 'Første frostnatt', heroKicker: () => dLong(todayDoy),
      heroPhrase: () => `år hadde første frostnatt kommet innen ${dLong(todayDoy)}.`, heroYes: 'Frost hadde kommet', heroNo: 'Ikke ennå',
      firstTitle: 'Frosten kommer først', lastTitle: 'Frosten kommer sist', colMain: 'Vanlig dato',
      titleIndex: 'Blir det nattefrost? Første frostnatt der du bor', descIndex: (n) => `Se når den første frostnatta om høsten pleier å komme i ${n} norske byer, og om prognosen viser frost.`,
      method: `Første frostnatt er den første dagen fra 1. juli med minimumstemperatur under 0 °C ved nærmeste målestasjon, ${N}.`,
      omTitle: null,
      whenTxt: (p, st) => `Oslo: ${dShort(st.main)}`, subTxt: () => 'Første frostnatt om høsten',
      h1Place: (p) => `Blir det nattefrost i ${p.name}?`,
      verdictTxt: () => 'Vanlig første frostnatt',
      answer: (p, st) => `Den første frostnatta kommer vanligvis <b>${dLong(st.main)}</b> i ${esc(p.name)}. Ett av ti år kom den før ${dLong(st.p10)}${Number.isFinite(st.p90) ? `, og ett av ti år etter ${dLong(st.p90)}` : ''}.`,
      status: (p, st) => (today.m >= 8 && today.m <= 11 ? frostStatus(p, st, 'Ta inn planter som ikke tåler frost, og pass på glatte veier om morgenen.') : null),
      facts: (p, st) => [[dShort(st.main), 'vanlig første frostnatt'], [dShort(st.min), `tidligst på ${st.n} år`], [`${st.years.filter((r) => r.v < doy(9, 1)).length} år`, 'med frost i august'], [`${st.years.filter((r) => r.v < doy(10, 1)).length} år`, 'med frost før oktober']],
      barsTitle: (p) => `Første frostnatt i ${p.name}`, barsWhat: 'fikk første frostnatt',
      legendEarly: 'Frost før vanlig dato', legendLate: 'Senere',
      faq: (p, st) => [
        [`Når kommer nattefrosten i ${p.name}?`, `Vanligvis ${dLong(st.main)}. Det er midtverdien for årene ${from} til ${to}.`],
        [`Hva er det tidligste det har vært frost om høsten i ${p.name}?`, `${dLong(st.min)} ${st.years.find((r) => r.v === st.min).y}.`],
        ['Hva regnes som frostnatt?', 'Minimumstemperatur under 0 °C, målt to meter over bakken. Ved bakken kan det være kaldere, så det kan bli rim selv om målingen er litt over null.'],
        ['Hvor langt fram viser prognosen?', 'Omtrent ni dager. Siden oppdateres fire ganger i døgnet.'],
        ['Hvilken målestasjon brukes?', `Minimumstemperaturen kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'tn'))}.`],
      ],
      titlePlace: (p, st) => `Blir det nattefrost i ${p.name}? Første frost vanligvis ${dLong(st.main)}`,
      descPlace: (p, st) => `Den første frostnatta kommer vanligvis ${dLong(st.main)} i ${p.name}. Se prognosen og frosten år for år.`,
    });

    // ---------- Når kommer snøen? ----------
    whenQuestion({
      key: 'snoen', path: 'snoen/', crumb: 'Snøen', months: [10], icon: 'snow', color: 'jul', headline: 'p50', win: [doy(9, 1), doy(12, 31)],
      active: () => [10, 11].includes(today.m) && todayUTC < Date.UTC(today.y, 10, 10),
      value: (r) => (r.firstSnow === undefined ? null : r.firstSnow === -1 ? Infinity : r.firstSnow),
      neverShort: 'Ikke før nyttår',
      h1Index: 'Når kommer snøen?', leadIndex: 'Se når det pleier å legge seg snø på bakken for første gang om høsten der du bor.',
      kickerIndex: () => 'Første snø', heroKicker: () => dLong(todayDoy),
      heroPhrase: () => `år hadde det kommet snø innen ${dLong(todayDoy)}.`, heroYes: 'Snø hadde kommet', heroNo: 'Ikke ennå',
      firstTitle: 'Snøen kommer først', lastTitle: 'Snøen kommer sist', colMain: 'Vanlig dato',
      titleIndex: 'Når kommer snøen? Første snø der du bor', descIndex: (n) => `Se når den første snøen om høsten pleier å komme i ${n} norske byer, og om prognosen viser snø.`,
      method: `Første snø er den første dagen fra 1. august med minst ${DEF.snowCm} cm snø på bakken ved nærmeste målestasjon, ${N}. Snø som smelter før morgenmålingen kommer ikke med.`,
      omTitle: null,
      whenTxt: (p, st) => `Oslo: ${dShort(st.main)}`, subTxt: () => 'Første dag med snø på bakken',
      h1Place: (p) => `Når kommer snøen i ${p.name}?`,
      verdictTxt: () => 'Vanlig dato',
      answer: (p, st) => `Snøen legger seg vanligvis for første gang <b>${dLong(st.main)}</b> i ${esc(p.name)}. Ett av ti år kom den før ${dLong(st.p10)}${Number.isFinite(st.p90) ? `, og ett av ti år etter ${dLong(st.p90)}` : ''}.${st.never ? ` ${pl(st.never, 'år', 'år')} kom det ikke snø før nyttår.` : ''}`,
      status: (p, st) => {
        if (!(today.m >= 9 && today.m <= 12)) return null;
        const days = fcDays(p); if (!days.length) return null;
        const s = snowAhead(p);
        return s ? { head: `Prognosen viser snø ${wday(s.t)}`, icon: 'snowfall', level: 'høy', text: `Rundt ${r0(s.snow)} mm nedbør som snø ${wday(s.t)}. Om den blir liggende avhenger av temperaturen på bakken.` }
          : { head: 'Ingen snø i prognosen', icon: 'cloud', level: 'lav', text: `Prognosen for de neste ${days.length} dagene viser ingen snø av betydning. Den oppdateres fire ganger i døgnet.` };
      },
      facts: (p, st) => [[dShort(st.main), 'vanlig første snø'], [dShort(st.min), `tidligst på ${st.n} år`], [`${st.years.filter((r) => r.v < doy(11, 1)).length} år`, 'med snø i oktober eller før'], [`${st.never} år`, 'uten snø før nyttår']],
      barsTitle: (p) => `Første snø i ${p.name}`, barsWhat: 'fikk første snø',
      legendEarly: 'Snø før vanlig dato', legendLate: 'Senere',
      faq: (p, st) => [
        [`Når kommer snøen i ${p.name}?`, `Vanligvis ${dLong(st.main)}. Det er midtverdien for årene ${from} til ${to}.`],
        [`Hva er det tidligste snøen har kommet i ${p.name}?`, `${dLong(st.min)} ${st.years.find((r) => r.v === st.min).y}.`],
        ['Hva regnes som første snø?', `Første dag med minst ${DEF.snowCm} cm snø på bakken ved morgenmålingen. Snøbyger som smelter før det, regnes ikke med.`],
        [`Blir snøen liggende?`, 'Ofte ikke. Den første snøen smelter som regel bort igjen, og det kan gå uker før snøen blir liggende for vinteren.'],
        ['Hvilken målestasjon brukes?', `Snødybden kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'sd'))}.`],
      ],
      titlePlace: (p, st) => `Når kommer snøen i ${p.name}? Vanligvis ${dLong(st.main)}`,
      descPlace: (p, st) => `Den første snøen legger seg vanligvis ${dLong(st.main)} i ${p.name}. Se prognosen og første snø år for år.`,
    });

    // ---------- Vinterdekk ----------
    const sepF = (v) => (v <= doy(9, 1) ? 'Før sep.' : dShort(v));
    const minF = (a, b) => (a === undefined && b === undefined ? null : Math.min(a === undefined || a === -1 ? Infinity : a, b === undefined || b === -1 ? Infinity : b));
    whenQuestion({
      key: 'vinterdekk', path: 'vinterdekk/', crumb: 'Vinterdekk', months: [10], icon: 'calendar', color: 'gray', headline: 'p10', safety: true, win: [doy(8, 15), doy(12, 15)],
      active: () => today.m === 10 || (today.m === 11 && today.d <= 15),
      value: (r) => minF(r.firstFrost > 0 ? Math.max(r.firstFrost, doy(9, 1)) : r.firstFrost, r.firstSnow),
      fmt: sepF, fmtCols: sepF,
      neverShort: 'Ikke før nyttår',
      h1Index: 'Når bør jeg bytte til vinterdekk?', leadIndex: 'Se når frosten og snøen pleier å komme der du bor, og når piggdekk er lov.',
      kickerIndex: () => 'Piggdekk fra 1. november, i nord fra 16. oktober', heroKicker: () => 'Piggdekk fra 1. november',
      heroPhrase: () => `år hadde frost eller snø kommet innen ${dLong(todayDoy)}.`, heroYes: 'Frost eller snø', heroNo: 'Ikke ennå',
      firstTitle: 'Bytt først', lastTitle: 'Bytt sist', colMain: 'Bytt før', colMid: 'Vanlig første frost eller snø',
      titleIndex: 'Når bør jeg bytte til vinterdekk? Første frost og snø der du bor', descIndex: (n) => `Se når den første frosten eller snøen pleier å komme i ${n} norske byer, og når piggdekk er lov.`,
      method: `Vi bruker det som kommer først av frostnatt (minimumstemperatur under 0 °C) og snø på bakken ved nærmeste målestasjon, ${N}. Kommer frosten allerede i juli eller august, står det «Før sep.». «Bytt før» er datoen som bare ett av ti år hadde frost eller snø tidligere.`,
      indexIntro: () => `<p>Piggdekk kan brukes fra 1. november, og i Nordland, Troms og Finnmark fra 16. oktober. Krever føret det, er piggdekk lov også før datoen. Piggfrie vinterdekk kan du bruke hele året (<a href="https://www.vegvesen.no/kjoretoy/eie-og-vedlikeholde/dekk-og-kjetting/">Statens vegvesen</a>).</p>`,
      omTitle: null,
      whenTxt: () => 'Piggdekk fra 1. november', subTxt: () => 'Første frost og snø om høsten',
      h1Place: (p) => `Når bør jeg bytte til vinterdekk i ${p.name}?`,
      verdictTxt: (st) => (st.main <= doy(9, 1) ? 'Bytt i august' : 'Bytt før denne datoen'),
      answer: (p, st) => `${st.main <= doy(9, 1) ? `Ha vinterdekkene klare <b>i løpet av august</b>. I ${esc(p.name)} kan nattefrosten komme allerede om sommeren, så følg med på varselet.` : `Bytt helst før <b>${dLong(st.main)}</b>.`} ${st.main <= doy(9, 1) ? '' : `Bare ett av ti år har det vært frost eller snø i ${esc(p.name)} tidligere.`} Vanligvis kommer den første frostnatta eller snøen ${st.p50 <= doy(9, 1) ? 'før september' : dLong(st.p50)}. Piggdekk er lov fra ${north(p) ? '16. oktober' : '1. november'}.`,
      status: (p, st) => {
        if (!(today.m >= 9 && today.m <= 11)) return null;
        const { f, days } = frostAhead(p); const s = snowAhead(p);
        if (!days.length) return null;
        if (s && (!f || s.t <= f.t)) return { head: `Prognosen viser snø ${wday(s.t)}`, icon: 'snowfall', level: 'lav', text: `Rundt ${r0(s.snow)} mm nedbør som snø ${wday(s.t)}. Har du ikke byttet ennå, er det på tide.` };
        return frostStatus(p, st, 'Det kan bli glatt på veien om morgenen. Har du ikke byttet ennå, er det på tide.');
      },
      facts: (p, st) => [[sepF(st.main), 'bytt før (1 av 10 år tidligere)'], [sepF(st.p50), 'vanlig første frost eller snø'], [north(p) ? '16. okt.' : '1. nov.', 'første dag med piggdekk'], [dShort(st.min), `tidligst på ${st.n} år`]],
      barsTitle: (p) => `Første frost eller snø i ${p.name}`, barsWhat: 'fikk første frost eller snø',
      legendEarly: 'Før «bytt før»-datoen', legendLate: 'Senere',
      faq: (p, st) => [
        [`Når bør jeg bytte til vinterdekk i ${p.name}?`, `${st.main <= doy(9, 1) ? 'I løpet av august. Ett av ti år kom frosten allerede før september' : `Før ${dLong(st.main)}. Bare ett av ti år fra ${from} til ${to} kom den første frosten eller snøen tidligere`}. Vanligvis kommer den ${st.p50 <= doy(9, 1) ? 'før september' : dLong(st.p50)}.`],
        ['Når er det lov å bruke piggdekk?', north(p) ? 'I Nordland, Troms og Finnmark fra og med 16. oktober til og med 30. april. Krever føret det, er piggdekk lov også utenom datoene.' : 'Fra og med 1. november til og med første søndag etter 2. påskedag. Krever føret det, er piggdekk lov også utenom datoene.'],
        ['Kan jeg bytte til piggfrie vinterdekk tidligere?', 'Ja. Piggfrie vinterdekk kan brukes hele året.'],
        ['Hvorfor teller frost med?', 'Frost kan gi glatte veier, særlig om morgenen, på broer og i skyggen, selv om det ikke har kommet snø.'],
        ['Hvilken målestasjon brukes?', `Temperaturen og snødybden kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'tn'))}.`],
      ],
      titlePlace: (p, st) => `Når bør jeg bytte til vinterdekk i ${p.name}? Før ${dLong(st.main)}`,
      descPlace: (p, st) => `Bare ett av ti år har det vært frost eller snø i ${p.name} før ${dLong(st.main)}. Se første frost og snø år for år, og prognosen.`,
    });
  }

  // ================= Fint vær på én dag: 17. mai og sankthans =================
  function dayQuestion(c) {
    const { key, path, crumb, field, m, d } = c;
    if (!READY.has(key) && !H.SAMPLE) return;
    const fine = (r) => r[0] < DEF.dryMm && r[1] >= DEF.niceC;
    const list = places.map((p) => {
      const h = klima?.places?.[p.slug]; if (!h) return null;
      const ys = h.years.filter((r) => r[field]).map((r) => ({ y: r.y, rr: r[field][0], tx: r[field][1], fine: fine(r[field]), dry: r[field][0] < DEF.dryMm, warm: r[field][1] >= DEF.niceC }));
      if (ys.length < MIN_YEARS) return null;
      const ok = ys.filter((r) => r.fine).length;
      const txs = ys.map((r) => r.tx).sort((a, b) => a - b);
      p[`k_${key}`] = { h, years: ys, n: ys.length, ok, pct: (ok / ys.length) * 100, dry: ys.filter((r) => r.dry).length, warm: ys.filter((r) => r.warm).length, txMed: pctl(txs, 0.5), hot: ys.reduce((a, r) => (r.tx > a.tx ? r : a)), cold: ys.reduce((a, r) => (r.tx < a.tx ? r : a)), lastFine: [...ys].reverse().find((r) => r.fine) };
      return p;
    }).filter(Boolean);
    const ranked = list.sort((a, b) => b[`k_${key}`].pct - a[`k_${key}`].pct || byName(a, b));
    if (!ranked.length) return;
    const S = (p) => p[`k_${key}`];
    const yNext = Date.UTC(today.y, m - 1, d) >= todayUTC ? today.y : today.y + 1;
    const target = Date.UTC(yNext, m - 1, d);
    const daysTo = Math.round((target - todayUTC) / DAY);
    const oslo = ranked.find((p) => p.name === 'Oslo') || ranked[0];
    Q[key] = { path, active: () => daysTo >= 0 && daysTo <= c.daysBefore, when: () => (daysTo > 0 ? `${daysTo} dager` : 'I dag'), sub: () => `${c.subTxt}. Oslo: ${Math.round(S(oslo).pct)} %` };
    SEARCH[key] = (depth) => ranked.map((p) => [p.name, url(depth, `${path}${p.slug}/`), Math.round(S(p).pct), +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug]);
    UNIT[key] = ' %';
    const cellsOf = (p) => { let s = ''; for (let y = from; y <= to; y++) { const r = S(p).years.find((x) => x.y === y); s += !r ? 'x' : r.fine ? 'w' : 'o'; } return s; };
    HERO[key] = () => ({ list: ranked, pct: (p) => S(p).pct, path: (p) => `${path}${p.slug}/`, count: (p) => [S(p).ok, S(p).n], cells: cellsOf,
      kicker: daysTo > 0 ? `${daysTo} dager til ${c.dayName}` : `${c.dayNameCap} i dag`, h1: c.h1Index, lead: c.leadIndex, phrase: c.phrase, yes: 'Fint', no: 'Regn eller kaldt', icon: 'sun', from, to,
      top: 'Oftest fint', bottom: 'Sjeldnest fint', all: path, method: c.method, title: c.titleIndex(yNext), desc: c.descIndex(ranked.length) });
    if (c.omTitle) OM.push(`<h2>${esc(c.omTitle)}</h2>\n<p>${c.omText}</p>`);
    const fcFor = (p) => fcDays(p).find((x) => x.t === target);

    RENDER.push(() => {
      const top = ranked.slice(0, 8), bottom = ranked.slice(-8).reverse();
      const rl = (xs, low) => `<ol class="rank${low ? ' low' : ''}">${xs.map((p) => `<li><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)}</a><span class="meter"><i style="width:${S(p).pct.toFixed(0)}%"></i></span><span class="num">${pctFmt(S(p).pct)}</span></li>`).join('')}</ol>`;
      const idx = `<section class="hero hero-k"><div class="wrap" style="padding-bottom:clamp(32px,5vw,56px)">
<p class="kicker" style="color:var(--nightSoft)">${daysTo > 0 ? `${daysTo} dager til ${c.dayName}` : `${c.dayNameCap} i dag`}</p>
<h1>${esc(c.h1Index)}</h1>
<p class="lead">${esc(c.leadIndex)}</p>
${searchBox('q')}
</div></section>
<section class="band"><div class="wrap grid2">
<div class="flat"><h2>Oftest fint</h2>${rl(top)}</div>
<div class="flat"><h2>Sjeldnest fint</h2>${rl(bottom, true)}</div>
</div>
<div class="wrap"><h2>Alle steder</h2>
<ul class="chips">${[...ranked].sort(byName).map((p) => `<li><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)} <span class="small">${Math.round(S(p).pct)} %</span></a></li>`).join('')}</ul>
<p class="method" style="margin-top:28px">${c.method} <a href="${url(1, 'om/')}">Les mer om tallene</a></p>
</div></section>`;
      write(`${path}index.html`, page({ depth: 1, path, nav: key, title: `${c.titleIndex(yNext)} | ${cfg.siteName}`, desc: c.descIndex(ranked.length), body: idx }));

      for (const p of ranked) {
        const st = S(p), pct = Math.round(st.pct), f = fcFor(p);
        const near = nearOf(p, ranked);
        let status = null;
        if (f) {
          const ok = f.rr < DEF.dryMm && f.max >= DEF.niceC;
          status = { head: ok ? 'Prognosen ser fin ut' : f.rr >= DEF.dryMm ? 'Prognosen viser nedbør' : 'Prognosen viser kjølig vær', icon: ok ? 'sun' : f.rr >= DEF.dryMm ? 'rain' : 'cloud', level: ok ? 'høy' : 'lav', text: `Prognosen for ${c.dayName}: opptil ${r0(f.max)} °C og ${f.rr >= 0.5 ? `${fmt1(Math.round(f.rr * 10) / 10)} mm nedbør` : 'oppholdsvær'}. Den kan endre seg, og siden oppdateres fire ganger i døgnet.` };
        } else if (daysTo > 0 && daysTo <= 30) status = { head: `${daysTo} dager til ${c.dayName}`, icon: 'calendar', text: `Prognosen for ${c.dayName} kommer omtrent ni dager før. Til da er historikken det beste du har.` };
        const all = []; for (let y = from; y <= to; y++) all.push(st.years.find((r) => r.y === y) || { y, na: true });
        const tiles = all.map((r) => r.na ? `<li class="tile na" title="${r.y}: ingen måling"><b>${r.y}</b>–</li>`
          : `<li class="tile${r.fine ? ' w' : ''}" title="${r.y}: ${r0(r.tx)} °C, ${fmt1(r.rr)} mm">${ico(r.fine ? 'sun' : !r.dry ? 'rain' : 'cloud')}<b>${r.y}</b>${r0(r.tx)}°${!r.dry ? ` ${r0(r.rr)}mm` : ''}</li>`).join('');
        const faq = c.faq(p, st);
        const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, path)}">${esc(crumb)}</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>${esc(c.h1Place(p))}</h1>
<div class="answer card">${gauge(pct, 100, '%')}<div><p class="verdict">${verdict(pct)}</p><p><b>${st.ok} av ${st.n} år</b> siden ${from} var det oppholdsvær og minst ${DEF.niceC} grader ${c.onDay} i ${esc(p.name)}.</p><div class="actions">${shareBtn('nb')}</div></div></div>
${status ? `<section class="status card${status.level ? ` lvl-${status.level}` : ''}"><div class="status-head">${ico(status.icon)}<h2>${esc(status.head)}</h2></div><p>${status.text}</p></section>` : ''}
<section class="years" aria-label="Været ${esc(c.onDay)} per år"><h2>${st.n} år i ${esc(p.name)}</h2>
<ul class="tiles" style="list-style:none;margin:0;padding:0">${tiles}</ul>
<div class="legend"><span><i class="w"></i>Fint: tørt og minst ${DEF.niceC} °C</span><span><i></i>Regn eller kaldere</span><span><i class="na"></i>Ingen måling</span><span>Tallet er høyeste temperatur, og nedbøren når det regnet.</span></div></section>
<div class="facts">
<div class="fact"><b>${Math.round((st.dry / st.n) * 100)} %</b><span>oppholdsvær</span></div>
<div class="fact"><b>${Math.round((st.warm / st.n) * 100)} %</b><span>minst ${DEF.niceC} grader</span></div>
<div class="fact"><b>${r0(st.txMed)}°</b><span>vanlig høyeste temperatur</span></div>
<div class="fact"><b>${st.lastFine ? st.lastFine.y : 'Ingen'}</b><span>sist det var fint</span></div>
</div>
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `${path}${o.slug}/`)}">${ring(S(o).pct)}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${Math.round(S(o).pct)} %</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faqHtml(faq)}
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
        write(`${path}${p.slug}/index.html`, page({ depth: 2, path: `${path}${p.slug}/`, nav: key, title: `${c.h1Place(p)} Sjansen er ${pct} %`, desc: `Det var tørt og minst ${DEF.niceC} grader ${c.onDay} i ${p.name} ${st.ok} av ${st.n} år siden ${from}. Se været år for år og prognosen.`, body, jsonld: [faqLd(faq), crumbsLd([['Forside', ''], [crumb, path], [p.name, `${path}${p.slug}/`]])] }));
      }
    });
  }

  // ================= Badevær =================
  function badQuestion() {
    const key = 'bad', path = 'badevaer/', crumb = 'Badevær';
    if (!READY.has(key) && !H.SAMPLE) return;
    const list = places.map((p) => {
      const h = klima?.places?.[p.slug]; if (!h) return null;
      const ys = h.years.filter((r) => Array.isArray(r.hot)).map((r) => ({ y: r.y, hot: r.hot }));
      if (ys.length < MIN_YEARS) return null;
      const counts = ys.map((r) => r.hot.length).sort((a, b) => a - b);
      const firsts = ys.filter((r) => r.hot.length).map((r) => r.hot[0]).sort((a, b) => a - b);
      const withAny = ys.filter((r) => r.hot.length).length;
      const avg = ys.reduce((a, r) => a + r.hot.length, 0) / ys.length;
      p.k_bad = { h, years: ys, n: ys.length, withAny, pct: (withAny / ys.length) * 100, avg, med: pctl(counts, 0.5), first: firsts.length >= 3 ? pctl(firsts, 0.5) : null, most: ys.reduce((a, r) => (r.hot.length > a.hot.length ? r : a)) };
      return p;
    }).filter(Boolean);
    const ranked = list.sort((a, b) => b.k_bad.avg - a.k_bad.avg || byName(a, b));
    if (!ranked.length) return;
    const S = (p) => p.k_bad;
    const oslo = ranked.find((p) => p.name === 'Oslo') || ranked[0];
    const avgTxt = (x) => fmt1(Math.round(x * 10) / 10);
    Q[key] = { path, active: () => [6, 7].includes(today.m) || (today.m === 8 && today.d <= 15), when: () => 'Sommeren', sub: () => `Dager over 25 grader. Oslo: ${avgTxt(S(oslo).avg)} i en vanlig sommer` };
    SEARCH[key] = (depth) => ranked.map((p) => [p.name, url(depth, `${path}${p.slug}/`), `${avgTxt(S(p).avg)} dager`, +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug]);
    UNIT[key] = '';
    const cellsOf = (p) => { let s = ''; for (let y = from; y <= to; y++) { const r = S(p).years.find((x) => x.y === y); s += !r ? 'x' : r.hot.length ? 'w' : 'o'; } return s; };
    const method = `Badedag betyr at temperaturen nådde minst ${DEF.hotC} °C ved nærmeste målestasjon, fra mai til september, ${from} til ${to}. Vannet er som regel kaldere enn lufta tidlig på sommeren.`;
    HERO[key] = () => ({ list: [...ranked].sort((a, b) => b.k_bad.pct - a.k_bad.pct), pct: (p) => S(p).pct, path: (p) => `${path}${p.slug}/`, count: (p) => [S(p).withAny, S(p).n], cells: cellsOf,
      kicker: 'Sommeren', h1: 'Blir det badevær?', lead: `Se hvor mange dager over ${DEF.hotC} grader det pleier å bli der du bor, og når de kommer.`, phrase: `somre hadde minst én dag over ${DEF.hotC} grader.`, yes: 'Minst én badedag', no: 'Ingen', icon: 'sun', from, to,
      top: 'Flest somre med badevær', bottom: 'Færrest somre med badevær', all: path, method, title: 'Blir det badevær? Dager over 25 grader der du bor', desc: `Se hvor mange dager over ${DEF.hotC} grader det pleier å bli i ${ranked.length} norske byer, og hvilke uker de kommer.` });
    OM.push(`<h2>Badevær</h2>\n<p>En badedag er en dag der maksimumstemperaturen ved nærmeste målestasjon var minst ${DEF.hotC} °C. Vi teller dagene fra mai til september hvert år fra ${from} til ${to}. Vanlig antall er snittet for årene.</p>`);
    const WEEKS = []; for (let s = doy(5, 25); s <= doy(9, 7); s += 7) WEEKS.push(s);

    RENDER.push(() => {
      const top = ranked.slice(0, 8), bottom = ranked.slice(-8).reverse();
      const maxAvg = Math.max(...ranked.map((p) => S(p).avg), 1);
      const rl = (xs, low) => `<ol class="rank${low ? ' low' : ''}">${xs.map((p) => `<li><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)}</a><span class="meter"><i style="width:${((S(p).avg / maxAvg) * 100).toFixed(0)}%"></i></span><span class="num">${avgTxt(S(p).avg)}</span></li>`).join('')}</ol>`;
      const idx = `<section class="hero hero-k"><div class="wrap" style="padding-bottom:clamp(32px,5vw,56px)">
<p class="kicker" style="color:var(--nightSoft)">Sommeren</p>
<h1>Blir det badevær?</h1>
<p class="lead">Se hvor mange dager over ${DEF.hotC} grader det pleier å bli der du bor, og hvilke uker de kommer.</p>
${searchBox('q')}
</div></section>
<section class="band"><div class="wrap grid2">
<div class="flat"><h2>Flest badedager</h2><p class="small">Dager over ${DEF.hotC} grader i en vanlig sommer</p>${rl(top)}</div>
<div class="flat"><h2>Færrest badedager</h2><p class="small">Dager over ${DEF.hotC} grader i en vanlig sommer</p>${rl(bottom, true)}</div>
</div>
<div class="wrap"><h2>Alle steder</h2>
<ul class="chips">${[...ranked].sort(byName).map((p) => `<li><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)} <span class="small">${avgTxt(S(p).avg)} dager</span></a></li>`).join('')}</ul>
<p class="method" style="margin-top:28px">${method} <a href="${url(1, 'om/')}">Les mer om tallene</a></p>
</div></section>`;
      write(`${path}index.html`, page({ depth: 1, path, nav: key, title: `Blir det badevær? Dager over 25 grader der du bor | ${cfg.siteName}`, desc: `Se hvor mange dager over ${DEF.hotC} grader det pleier å bli i ${ranked.length} norske byer, og hvilke uker de kommer.`, body: idx }));

      for (const p of ranked) {
        const st = S(p), pct = Math.round(st.pct);
        const near = nearOf(p, ranked);
        const wk = WEEKS.map((s) => ({ s, n: st.years.filter((r) => r.hot.some((d) => d >= s && d < s + 7)).length }));
        const best = wk.reduce((a, w) => (w.n > a.n ? w : a));
        let lastM = -1;
        const axis = wk.map((w) => { const m = doyDate(w.s).m; const t = m !== lastM ? MONTHS_SHORT[m - 1].replace('.', '') : ''; lastM = m; return `<span>${t}</span>`; }).join('');
        const bars = `<div class="kb-bars" role="img" aria-label="Sjansen for minst én badedag uke for uke">${wk.map((w) => `<span title="Uka fra ${dShort(w.s)}: ${Math.round((w.n / st.n) * 100)} %"><i style="height:${w.n ? Math.max(3, Math.round((w.n / st.n) * 100)) : 0}%"></i></span>`).join('')}</div><div class="kb-axis" style="grid-template-columns:repeat(${wk.length},1fr)">${axis}</div>`;
        const fc = fcDays(p).filter((d) => d.max >= DEF.hotC);
        const days = fcDays(p);
        const status = days.length && today.m >= 5 && today.m <= 9 ? (fc.length ? { head: `Prognosen viser badevær ${wday(fc[0].t)}`, icon: 'sun', level: 'høy', text: `Opptil ${r0(fc[0].max)} °C ${wday(fc[0].t)}${fc.length > 1 ? `, og ${pl(fc.length - 1, 'dag til', 'dager til')} over ${DEF.hotC} grader de neste ${days.length} dagene` : ''}.` }
          : { head: `Ingen dager over ${DEF.hotC} grader i prognosen`, icon: 'cloud', level: 'lav', text: `Varmeste dag de neste ${days.length} dagene ser ut til å bli ${r0(Math.max(...days.map((d) => d.max)))} °C.` }) : null;
        const all = []; for (let y = from; y <= to; y++) all.push(st.years.find((r) => r.y === y) || { y, na: true });
        const tiles = all.map((r) => r.na ? `<li class="tile na"><b>${r.y}</b>–</li>` : `<li class="tile${r.hot.length ? ' w' : ''}" title="${r.y}: ${pl(r.hot.length, 'dag', 'dager')} over ${DEF.hotC} °C">${ico(r.hot.length ? 'sun' : 'cloud')}<b>${r.y}</b>${r.hot.length}</li>`).join('');
        const faq = [
          [`Hvor mange badedager er det i ${p.name}?`, `I en vanlig sommer er det ${avgTxt(st.avg)} dager med minst ${DEF.hotC} grader. ${st.withAny} av ${st.n} somre fra ${from} til ${to} hadde minst én slik dag.`],
          [`Når kommer den første badedagen i ${p.name}?`, st.first !== null ? `Vanligvis ${dLong(st.first)}, i årene med minst én dag over ${DEF.hotC} grader.` : 'Det er for få varme dager til å si det.'],
          [`Hvilken uke er det oftest badevær i ${p.name}?`, best.n ? `Uka fra ${dLong(best.s)}. ${Math.round((best.n / st.n) * 100)} % av somrene hadde minst én dag over ${DEF.hotC} grader den uka.` : 'Det er for få varme dager til å si det.'],
          [`Hvilken sommer hadde flest badedager i ${p.name}?`, `${st.most.y}, med ${pl(st.most.hot.length, 'dag', 'dager')} over ${DEF.hotC} grader.`],
          ['Hvilken målestasjon brukes?', `Maksimumstemperaturen kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'tx'))}.`],
        ];
        const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, path)}">${crumb}</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>Blir det badevær i ${esc(p.name)}?</h1>
<div class="answer card">${gauge(pct, 100, '%')}<div><p class="verdict">${st.withAny === st.n ? `Hver sommer siden ${st.years[0].y}` : verdict(pct)}</p><p><b>${st.withAny} av ${st.n} somre</b> siden ${from} hadde minst én dag over ${DEF.hotC} grader i ${esc(p.name)}. I en vanlig sommer er det ${avgTxt(st.avg)} slike dager.</p><div class="actions">${shareBtn('nb')}</div></div></div>
${status ? `<section class="status card lvl-${status.level}"><div class="status-head">${ico(status.icon)}<h2>${esc(status.head)}</h2></div><p>${status.text}</p></section>` : ''}
<div class="facts">
<div class="fact"><b>${avgTxt(st.avg)}</b><span>badedager i en vanlig sommer</span></div>
<div class="fact"><b>${st.first !== null ? dShort(st.first) : '–'}</b><span>vanlig første badedag</span></div>
<div class="fact"><b>${best.n ? dShort(best.s) : '–'}</b><span>uka med oftest badevær</span></div>
<div class="fact"><b>${st.most.hot.length}</b><span>flest på én sommer (${st.most.y})</span></div>
</div>
<section><h2>Sjansen uke for uke</h2>${bars}<p class="small" style="margin-top:8px">Høyden viser hvor mange av somrene som hadde minst én dag over ${DEF.hotC} grader den uka.</p></section>
<section class="years"><h2>${st.n} somre i ${esc(p.name)}</h2><ul class="tiles" style="list-style:none;margin:0;padding:0">${tiles}</ul>
<div class="legend"><span><i class="w"></i>Minst én badedag</span><span><i></i>Ingen</span><span>Tallet er antall dager over ${DEF.hotC} grader.</span></div></section>
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `${path}${o.slug}/`)}">${ico('sun', 'c-sun')}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${avgTxt(S(o).avg)} d</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faqHtml(faq)}
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
        write(`${path}${p.slug}/index.html`, page({ depth: 2, path: `${path}${p.slug}/`, nav: key, title: `Blir det badevær i ${p.name}? ${avgTxt(st.avg)} dager over 25 grader i en vanlig sommer`, desc: `${st.withAny} av ${st.n} somre hadde minst én dag over ${DEF.hotC} grader i ${p.name}. Se uke for uke når badeværet pleier å komme.`, body, jsonld: [faqLd(faq), crumbsLd([['Forside', ''], [crumb, path], [p.name, `${path}${p.slug}/`]])] }));
      }
    });
  }

  // ================= Ferier: fellesferien (uke 28–30) og høstferien (uke 40–41) =================
  function periodQuestion(c) {
    const { key, path, crumb } = c;
    if (!READY.has(key) && !H.SAMPLE) return;
    const list = places.map((p) => {
      const h = klima?.places?.[p.slug]; if (!h) return null;
      const ys = h.years.map((r) => c.pick(r)).filter(Boolean);
      if (ys.length < MIN_YEARS) return null;
      const ok = ys.reduce((a, r) => a + r.ok, 0), n = ys.reduce((a, r) => a + r.n, 0);
      p[`k_${key}`] = { h, years: ys, nYears: ys.length, pct: (ok / n) * 100, avgOk: (ok / n) * c.days, good: ys.filter((r) => r.ok / r.n >= 0.5).length, best: ys.reduce((a, r) => (r.ok / r.n > a.ok / a.n ? r : a)), extra: c.extra ? c.extra(ys) : null };
      return p;
    }).filter(Boolean);
    const ranked = list.sort((a, b) => b[`k_${key}`].pct - a[`k_${key}`].pct || byName(a, b));
    if (!ranked.length) return;
    const S = (p) => p[`k_${key}`];
    const oslo = ranked.find((p) => p.name === 'Oslo') || ranked[0];
    Q[key] = { path, active: c.active, when: c.whenTxt, sub: () => `${c.subTxt}. Oslo: ${Math.round(S(oslo).pct)} %` };
    SEARCH[key] = (depth) => ranked.map((p) => [p.name, url(depth, `${path}${p.slug}/`), Math.round(S(p).pct), +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug]);
    UNIT[key] = ' %';
    const cellsOf = (p) => { let s = ''; for (let y = from; y <= to; y++) { const r = S(p).years.find((x) => x.y === y); s += !r ? 'x' : r.ok / r.n >= 0.5 ? 'w' : 'o'; } return s; };
    HERO[key] = () => ({ list: ranked, pct: (p) => S(p).pct, path: (p) => `${path}${p.slug}/`, count: (p) => [Math.round(S(p).avgOk), c.days], cells: cellsOf,
      kicker: c.whenTxt(), h1: c.h1Index, lead: c.leadIndex, phrase: c.heroPhrase, yes: c.yesTxt, no: c.noTxt, icon: 'sun', from, to,
      top: c.topTitle, bottom: c.bottomTitle, all: path, method: c.method, title: c.titleIndex, desc: c.descIndex(ranked.length) });
    if (c.omTitle) OM.push(`<h2>${esc(c.omTitle)}</h2>\n<p>${c.omText}</p>`);

    RENDER.push(() => {
      const top = ranked.slice(0, 8), bottom = ranked.slice(-8).reverse();
      const rl = (xs, low) => `<ol class="rank${low ? ' low' : ''}">${xs.map((p) => `<li><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)}</a><span class="meter"><i style="width:${S(p).pct.toFixed(0)}%"></i></span><span class="num">${pctFmt(S(p).pct)}</span></li>`).join('')}</ol>`;
      const idx = `<section class="hero hero-k"><div class="wrap" style="padding-bottom:clamp(32px,5vw,56px)">
<p class="kicker" style="color:var(--nightSoft)">${esc(c.whenTxt())}</p>
<h1>${esc(c.h1Index)}</h1>
<p class="lead">${esc(c.leadIndex)}</p>
${searchBox('q')}
</div></section>
<section class="band"><div class="wrap grid2">
<div class="flat"><h2>${esc(c.topTitle)}</h2><p class="small">${esc(c.pctWhat)}</p>${rl(top)}</div>
<div class="flat"><h2>${esc(c.bottomTitle)}</h2><p class="small">${esc(c.pctWhat)}</p>${rl(bottom, true)}</div>
</div>
<div class="wrap"><h2>Alle steder</h2>
<ul class="chips">${[...ranked].sort(byName).map((p) => `<li><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)} <span class="small">${Math.round(S(p).pct)} %</span></a></li>`).join('')}</ul>
<p class="method" style="margin-top:28px">${c.method} <a href="${url(1, 'om/')}">Les mer om tallene</a></p>
</div></section>`;
      write(`${path}index.html`, page({ depth: 1, path, nav: key, title: `${c.titleIndex} | ${cfg.siteName}`, desc: c.descIndex(ranked.length), body: idx }));

      for (const p of ranked) {
        const st = S(p), pct = Math.round(st.pct);
        const near = nearOf(p, ranked);
        const all = []; for (let y = from; y <= to; y++) all.push(st.years.find((r) => r.y === y) || { y, na: true });
        const tiles = all.map((r) => r.na ? `<li class="tile na"><b>${r.y}</b>–</li>` : `<li class="tile${r.ok / r.n >= 0.5 ? ' w' : ''}" title="${r.y}: ${r.ok} av ${r.n} dager">${ico(r.ok / r.n >= 0.5 ? 'sun' : 'rain')}<b>${r.y}</b>${r.ok}/${r.n}</li>`).join('');
        const faq = c.faq(p, st);
        const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, path)}">${esc(crumb)}</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>${esc(c.h1Place(p))}</h1>
<div class="answer card">${gauge(pct, 100, '%')}<div><p class="verdict">${verdict(pct)}</p><p>${c.answer(p, st)}</p><div class="actions">${shareBtn('nb')}</div></div></div>
<section class="years"><h2>${st.nYears} år i ${esc(p.name)}</h2><ul class="tiles" style="list-style:none;margin:0;padding:0">${tiles}</ul>
<div class="legend"><span><i class="w"></i>${esc(c.yesTxt)}</span><span><i></i>${esc(c.noTxt)}</span><span>${esc(c.tileTxt)}</span></div></section>
<div class="facts">${c.facts(p, st).map(([b, s]) => `<div class="fact"><b>${b}</b><span>${s}</span></div>`).join('')}</div>
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `${path}${o.slug}/`)}">${ring(S(o).pct)}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${Math.round(S(o).pct)} %</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faqHtml(faq)}
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
        write(`${path}${p.slug}/index.html`, page({ depth: 2, path: `${path}${p.slug}/`, nav: key, title: c.titlePlace(p, st), desc: c.descPlace(p, st), body, jsonld: [faqLd(faq), crumbsLd([['Forside', ''], [crumb, path], [p.name, `${path}${p.slug}/`]])] }));
      }
    });
  }

  if (klima) {
    dayQuestion({
      key: '17mai', path: '17-mai/', crumb: '17. mai', field: 'mai17', m: 5, d: 17, daysBefore: 30, dayName: '17. mai', dayNameCap: '17. mai', onDay: '17. mai',
      subTxt: 'Oppholdsvær og minst 12 grader', phrase: 'nasjonaldager var tørre og minst 12 grader.',
      h1Index: 'Blir det fint vær 17. mai?', leadIndex: 'Se hvor ofte det har vært tørt og minst tolv grader på nasjonaldagen der du bor.',
      titleIndex: (y) => `Blir det fint vær 17. mai ${y}? Se sjansen der du bor`, descIndex: (n) => `Se hvor ofte det har vært tørt og minst 12 grader 17. mai i ${n} norske byer, og følg prognosen fram mot nasjonaldagen.`,
      method: `Fint vær betyr under ${DEF.dryMm} mm nedbør i døgnet og minst ${DEF.niceC} °C som høyeste temperatur, målt ved nærmeste målestasjon 17. mai hvert år fra ${from} til ${to}.`,
      omTitle: '17. mai og sankthans', omText: `Fint vær betyr oppholdsvær (under ${DEF.dryMm} mm nedbør i døgnet) og minst ${DEF.niceC} °C som høyeste temperatur. Nedbøren måles for døgnet fra kl. 08 til 08 norsk tid, så regn tidlig om morgenen kan telle med på dagen før. Sankthans gjelder 23. juni.`,
      h1Place: (p) => `Blir det fint vær 17. mai i ${p.name}?`,
      faq: (p, st) => [
        [`Hvor ofte er det fint vær 17. mai i ${p.name}?`, `Det var oppholdsvær og minst ${DEF.niceC} grader ${st.ok} av ${st.n} år fra ${from} til ${to}, altså ${Math.round(st.pct)} %.`],
        [`Hvor ofte regner det 17. mai i ${p.name}?`, `Det kom minst ${DEF.dryMm} mm nedbør ${st.n - st.dry} av ${st.n} år.`],
        [`Hva er det varmeste 17. mai i ${p.name}?`, `${r0(st.hot.tx)} grader i ${st.hot.y}. Det kaldeste var ${r0(st.cold.tx)} grader i ${st.cold.y}.`],
        ['Når kommer prognosen for 17. mai?', 'MET sine prognoser går omtrent ni dager fram i tid, så prognosen for 17. mai kommer rundt 8. mai. Siden oppdateres fire ganger i døgnet.'],
        ['Hvilken målestasjon brukes?', `Temperatur og nedbør kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'rr'))}.`],
      ],
    });
    dayQuestion({
      key: 'sankthans', path: 'sankthans/', crumb: 'Sankthans', field: 'sankthans', m: 6, d: 23, daysBefore: 30, dayName: 'sankthansaften', dayNameCap: 'Sankthansaften', onDay: 'på sankthansaften',
      subTxt: 'Tørt og lunt 23. juni', phrase: 'sankthansaftener var tørre og minst 12 grader.',
      h1Index: 'Blir det fint vær på sankthans?', leadIndex: 'Se hvor ofte det har vært tørt og minst tolv grader på sankthansaften der du bor.',
      titleIndex: (y) => `Blir det fint vær på sankthans ${y}? Se sjansen der du bor`, descIndex: (n) => `Se hvor ofte det har vært tørt og minst 12 grader på sankthansaften i ${n} norske byer, og følg prognosen.`,
      method: `Fint vær betyr under ${DEF.dryMm} mm nedbør i døgnet og minst ${DEF.niceC} °C som høyeste temperatur, målt ved nærmeste målestasjon 23. juni hvert år fra ${from} til ${to}.`,
      omTitle: null,
      h1Place: (p) => `Blir det fint vær på sankthans i ${p.name}?`,
      faq: (p, st) => [
        [`Hvor ofte er det fint vær på sankthans i ${p.name}?`, `Det var oppholdsvær og minst ${DEF.niceC} grader 23. juni ${st.ok} av ${st.n} år fra ${from} til ${to}, altså ${Math.round(st.pct)} %.`],
        [`Hvor ofte regner det på sankthans i ${p.name}?`, `Det kom minst ${DEF.dryMm} mm nedbør ${st.n - st.dry} av ${st.n} år.`],
        [`Hva er det varmeste sankthans i ${p.name}?`, `${r0(st.hot.tx)} grader i ${st.hot.y}. Det kaldeste var ${r0(st.cold.tx)} grader i ${st.cold.y}.`],
        ['Er det bålforbud på sankthans?', 'I mange kommuner er det forbudt å brenne bål i skog og mark fra 15. april til 15. september. Sjekk hva som gjelder hos kommunen og brannvesenet der du bor.'],
        ['Hvilken målestasjon brukes?', `Temperatur og nedbør kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'rr'))}.`],
      ],
    });
    badQuestion();
    periodQuestion({
      key: 'ferie', path: 'fellesferien/', crumb: 'Fellesferien', days: 21,
      pick: (r) => (r.ferie ? { y: r.y, ok: r.ferie[0], dry: r.ferie[1], warm: r.ferie[2], n: r.ferie[3] } : null),
      active: () => today.m === 6 && today.d >= 10 || today.m === 7 || (today.m === 8 && today.d <= 2), whenTxt: () => 'Uke 28–30', subTxt: 'Oppholdsvær og minst 20 grader',
      h1Index: 'Hvor blir det best vær i fellesferien?', leadIndex: 'Se hvor ofte det har vært tørt og minst 20 grader i uke 28–30, sted for sted.',
      heroPhrase: 'dager i uke 28–30 var tørre og minst 20 grader i snitt.', yesTxt: 'Minst halvparten fine dager', noTxt: 'Færre fine dager', tileTxt: 'Tallet er fine dager av dagene med måling.',
      topTitle: 'Best vær i fellesferien', bottomTitle: 'Dårligst vær i fellesferien', pctWhat: 'Andel fine dager i uke 28–30',
      titleIndex: 'Hvor blir det best vær i fellesferien? Fine dager i uke 28–30', descIndex: (n) => `Se hvor ofte det har vært tørt og minst 20 grader i fellesferien i ${n} norske byer.`,
      method: `En fin dag har under ${DEF.dryMm} mm nedbør og minst ${DEF.ferieC} °C som høyeste temperatur, målt ved nærmeste målestasjon i uke 28, 29 og 30 hvert år fra ${from} til ${to}.`,
      omTitle: 'Fellesferien og høstferien', omText: `En fin feriedag i fellesferien har under ${DEF.dryMm} mm nedbør og minst ${DEF.ferieC} °C som høyeste temperatur. Vi ser på uke 28, 29 og 30 hvert år. I høstferien teller vi tørre dager (under ${DEF.dryMm} mm nedbør) i uke 40 og 41, siden kommunene har høstferie i én av dem.`,
      h1Place: (p) => `Blir det fint vær i fellesferien i ${p.name}?`,
      answer: (p, st) => `<b>${Math.round(st.avgOk)} av 21 dager</b> i uke 28–30 er tørre og minst ${DEF.ferieC} grader i ${esc(p.name)} i et vanlig år. ${st.good} av ${st.nYears} år siden ${from} var minst halvparten av dagene fine.`,
      facts: (p, st) => { const dry = st.years.reduce((a, r) => a + r.dry, 0) / st.years.reduce((a, r) => a + r.n, 0), warm = st.years.reduce((a, r) => a + r.warm, 0) / st.years.reduce((a, r) => a + r.n, 0); return [[`${Math.round(dry * 100)} %`, 'tørre dager'], [`${Math.round(warm * 100)} %`, `dager over ${DEF.ferieC} grader`], [`${st.best.ok} av ${st.best.n}`, `fine dager i ${st.best.y}, det beste året`], [`${st.good} år`, 'med minst halvparten fine dager']]; },
      faq: (p, st) => [
        [`Blir det fint vær i fellesferien i ${p.name}?`, `I et vanlig år er ${Math.round(st.avgOk)} av 21 dager i uke 28–30 tørre og minst ${DEF.ferieC} grader. Det er ${Math.round(st.pct)} % av dagene.`],
        ['Når er fellesferien?', 'Fellesferien er tradisjonelt uke 28, 29 og 30, altså de tre midterste ukene i juli.'],
        [`Hvilket år hadde best vær i fellesferien i ${p.name}?`, `${st.best.y}, med ${st.best.ok} fine dager av ${st.best.n} med måling.`],
        ['Hvor er det best vær i fellesferien?', `Se listen over alle steder. Øst- og Sørlandet har som regel flest fine dager, mens Vestlandet og kysten i nord har flere dager med regn.`],
        ['Hvilken målestasjon brukes?', `Temperatur og nedbør kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'rr'))}.`],
      ],
      titlePlace: (p, st) => `Blir det fint vær i fellesferien i ${p.name}? ${Math.round(st.avgOk)} av 21 dager er fine`,
      descPlace: (p, st) => `I et vanlig år er ${Math.round(st.avgOk)} av 21 dager i uke 28–30 tørre og minst ${DEF.ferieC} grader i ${p.name}. Se år for år.`,
    });
    periodQuestion({
      key: 'hostferie', path: 'hostferien/', crumb: 'Høstferien', days: 7,
      pick: (r) => (r.h40 || r.h41 ? { y: r.y, ok: (r.h40?.[0] || 0) + (r.h41?.[0] || 0), n: (r.h40?.[1] || 0) + (r.h41?.[1] || 0), w40: r.h40, w41: r.h41 } : null),
      extra: (ys) => { const s = (k) => { const v = ys.filter((r) => r[k]); const ok = v.reduce((a, r) => a + r[k][0], 0), n = v.reduce((a, r) => a + r[k][1], 0); return n ? (ok / n) * 100 : null; }; return { w40: s('w40'), w41: s('w41') }; },
      active: () => (today.m === 9 && today.d >= 15) || (today.m === 10 && today.d <= 16), whenTxt: () => 'Uke 40 og 41', subTxt: 'Tørre dager i uke 40 og 41',
      h1Index: 'Blir det fint i høstferien?', leadIndex: 'Se hvor mange tørre dager det pleier å være i uke 40 og 41 der du bor.',
      heroPhrase: 'dager i høstferieuka var tørre i snitt.', yesTxt: 'Minst halvparten tørre dager', noTxt: 'Mer regn', tileTxt: 'Tallet er tørre dager av dagene med måling i uke 40 og 41.',
      topTitle: 'Flest tørre dager', bottomTitle: 'Færrest tørre dager', pctWhat: 'Andel tørre dager i uke 40 og 41',
      titleIndex: 'Blir det fint i høstferien? Tørre dager i uke 40 og 41', descIndex: (n) => `Se hvor ofte det har vært tørt i høstferien, uke 40 og 41, i ${n} norske byer.`,
      method: `En tørr dag har under ${DEF.dryMm} mm nedbør ved nærmeste målestasjon. Vi teller uke 40 og 41 hvert år fra ${from} til ${to}.`,
      omTitle: null,
      h1Place: (p) => `Blir det fint i høstferien i ${p.name}?`,
      answer: (p, st) => `<b>${Math.round(st.avgOk)} av 7 dager</b> i en høstferieuke er tørre i ${esc(p.name)} i et vanlig år, altså ${Math.round(st.pct)} % av dagene.${st.extra.w40 !== null && st.extra.w41 !== null ? ` Uke 40 har ${Math.round(st.extra.w40)} % tørre dager og uke 41 ${Math.round(st.extra.w41)} %.` : ''}`,
      facts: (p, st) => [[st.extra.w40 !== null ? `${Math.round(st.extra.w40)} %` : '–', 'tørre dager i uke 40'], [st.extra.w41 !== null ? `${Math.round(st.extra.w41)} %` : '–', 'tørre dager i uke 41'], [`${st.best.ok} av ${st.best.n}`, `tørre dager i ${st.best.y}, det beste året`], [`${st.good} år`, 'med minst halvparten tørre dager']],
      faq: (p, st) => [
        [`Blir det fint i høstferien i ${p.name}?`, `I et vanlig år er ${Math.round(st.avgOk)} av 7 dager i høstferien tørre, altså ${Math.round(st.pct)} %.`],
        ['Når er høstferien?', 'De fleste kommuner har høstferie i uke 40 eller 41. Sjekk skoleruta i din kommune.'],
        [`Er uke 40 eller 41 best i ${p.name}?`, st.extra.w40 !== null && st.extra.w41 !== null ? (Math.abs(st.extra.w40 - st.extra.w41) < 5 ? `Omtrent likt: ${Math.round(st.extra.w40)} % tørre dager i uke 40 og ${Math.round(st.extra.w41)} % i uke 41.` : `Uke ${st.extra.w40 > st.extra.w41 ? 40 : 41} har oftest vært tørrest: ${Math.round(st.extra.w40)} % tørre dager i uke 40 og ${Math.round(st.extra.w41)} % i uke 41.`) : 'Det finnes for få målinger til å si det.'],
        [`Hvilket år var høstferien tørrest i ${p.name}?`, `${st.best.y}, med ${st.best.ok} tørre dager av ${st.best.n} med måling.`],
        ['Hvilken målestasjon brukes?', `Nedbøren kommer fra nærmeste målestasjon innen 35 km${stTxt(station(st.h, 'rr'))}.`],
      ],
      titlePlace: (p, st) => `Blir det fint i høstferien i ${p.name}? ${Math.round(st.pct)} % tørre dager`,
      descPlace: (p, st) => `I et vanlig år er ${Math.round(st.avgOk)} av 7 dager i høstferien tørre i ${p.name}. Se uke 40 og 41 år for år.`,
    });
  }

  // ================= Midnattssol (regnes ut fra solhøyden) =================
  {
    const key = 'midnattssol', path = 'midnattssol/', crumb = 'Midnattssol';
    const sy = today.m >= 8 ? today.y + 1 : today.y;
    const mid = Date.UTC(sy, 5, 21);
    const all = [];
    for (const p of solCandidates) {
      const s = sunDay(p, mid);
      if (s.mins < 1440) { all.push({ p, none: true, nightMins: 1440 - s.mins }); continue; }
      let a = mid, b = mid;
      while (sunDay(p, a - DAY).mins >= 1440) a -= DAY;
      while (sunDay(p, b + DAY).mins >= 1440) b += DAY;
      p.ms = { first: a, last: b, days: Math.round((b - a) / DAY) + 1, minEl: s.max };
      all.push({ p });
    }
    const ms = all.filter((x) => !x.none).map((x) => x.p).sort((x, y) => x.ms.first - y.ms.first || byName(x, y));
    const noMs = all.filter((x) => x.none).sort((x, y) => y.p.lat - x.p.lat);
    if (ms.length) {
      const dm = (t) => { const d = new Date(t); return `${d.getUTCDate()}. ${MONTHS_LONG[d.getUTCMonth()]}`; };
      const ds = (t) => { const d = new Date(t); return `${d.getUTCDate()}. ${MONTHS_SHORT[d.getUTCMonth()]}`; };
      const anchor = ms.find((p) => p.name === 'Tromsø') || ms[0];
      const minFirst = Math.min(...ms.map((p) => p.ms.first)), maxLast = Math.max(...ms.map((p) => p.ms.last));
      Q[key] = { path, active: () => todayUTC >= minFirst - 21 * DAY && todayUTC <= maxLast, when: () => (todayUTC < anchor.ms.first ? `${anchor.name} om ${Math.round((anchor.ms.first - todayUTC) / DAY)} dager` : todayUTC <= anchor.ms.last ? `Midnattssol i ${anchor.name}` : 'Sommeren'), sub: () => `Når sola ikke går ned, for ${ms.length} steder i nord` };
      SEARCH[key] = (depth) => ms.map((p) => [p.name, url(depth, `${path}${p.slug}/`), ds(p.ms.first), +p.lat.toFixed(3), +p.lon.toFixed(3), p.slug]);
      UNIT[key] = '';
      OM.push(`<h2>Midnattssol</h2>\n<p>Midnattssol betyr at sola er over horisonten hele døgnet. Datoene er regnet ut fra solas posisjon minutt for minutt for hvert sted, med flat horisont og vanlig lysbrytning, som for «Når kommer sola tilbake?». Fjell kan skjule sola midt på natta selv om den er over horisonten.</p>`);
      RENDER.push(() => {
        const rows = ms.map((p) => `<tr><td><a href="${url(1, `${path}${p.slug}/`)}">${esc(p.name)}</a></td><td>${esc(p.region || p.area || '')}</td><td class="num"><b>${ds(p.ms.first)}</b></td><td class="num">${ds(p.ms.last)}</td><td class="num">${p.ms.days}</td></tr>`).join('');
        const idx = `<section class="hero hero-k"><div class="wrap" style="padding-bottom:clamp(32px,5vw,56px)">
<p class="kicker" style="color:var(--nightSoft)">Sommeren ${sy}</p>
<h1>Når er det midnattssol?</h1>
<p class="lead">Datoene sola er over horisonten hele døgnet, for ${ms.length} steder i Nord-Norge og på Svalbard.</p>
${searchBox('q')}
</div></section>
<section class="band"><div class="wrap">
<h2 style="margin-top:0">Midnattssol ${sy}</h2>
<div class="scroll card" style="padding:6px 14px"><table>
<thead><tr><th>Sted</th><th>Fylke</th><th class="num">Fra</th><th class="num">Til</th><th class="num">Døgn</th></tr></thead>
<tbody>${rows}</tbody></table></div>
${noMs.length ? `<p style="margin-top:22px">${esc(noMs.map((x) => x.p.name).join(', '))} har ikke midnattssol. Der går sola så vidt ned midt i juni, men nettene er lyse.</p>` : ''}
<p class="method" style="margin-top:28px">Datoene er regnet ut fra solas posisjon for hvert sted, for flat horisont som ved havet. Fjell mot nord kan skjule midnattssola. <a href="${url(1, 'om/')}">Les mer om tallene</a></p>
</div></section>`;
        write(`${path}index.html`, page({ depth: 1, path, nav: key, title: `Når er det midnattssol i ${sy}? Datoene for ${ms.length} steder i nord | ${cfg.siteName}`, desc: `Se når midnattssola kommer og går i ${ms.slice(0, 3).map((p) => p.name).join(', ')} og ${ms.length - 3} andre steder i nord.`, body: idx }));
        for (const p of ms) {
          const S = p.ms, fd = new Date(S.first);
          const daysTo = Math.round((S.first - todayUTC) / DAY);
          const near = nearOf(p, ms);
          // Laveste solhøyde i døgnet ved sommersolverv (rundt midnatt).
          let low = 90; for (let i = 0; i < 1440; i += 5) low = Math.min(low, sunElevation(new Date(mid - 2 * 3600000 + i * 60000), p.lat, p.lon));
          const head = daysTo > 0 ? `Midnattssola kommer om ${daysTo} dager` : todayUTC <= S.last ? 'Det er midnattssol nå' : `Midnattssola er over for i år`;
          const status = { head, icon: 'sun', text: daysTo > 0 ? `Første natt med sol hele døgnet er natt til ${dm(S.first + DAY)}.` : todayUTC <= S.last ? `Sola går ikke ned før ${dm(S.last + DAY)}.` : `Neste sommer kommer den rundt ${dm(S.first)}.` };
          const faq = [
            [`Når er det midnattssol i ${p.name}?`, `Fra ${dm(S.first)} til ${dm(S.last)} ${sy}. Da er sola over horisonten hele døgnet, ${S.days} døgn i alt.`],
            ['Hva er midnattssol?', 'At sola er over horisonten hele døgnet, også midt på natta. Det skjer nord for polarsirkelen rundt sommersolverv.'],
            ['Hvorfor ser jeg ikke sola midt på natta?', 'Datoene gjelder flat horisont, som ved havet. Midt på natta står sola lavt i nord, så fjell og åser i nord kan skjule den.'],
            [`Når er det mørketid i ${p.name}?`, p.sol?.dark ? `Fra ${dm(p.sol.last.dayT + DAY)} til ${dm(p.sol.back.dayT - DAY)} er sola under horisonten hele døgnet.` : `${p.name} har ikke mørketid. Sola er over horisonten litt hver dag, også i desember.`],
          ];
          const solLink = p.sol?.dark ? `<a class="more-q" href="${url(2, `sola/${p.slug}/`)}">${ico('sun', 'c-sol')}<span class="mq-t"><strong>Når kommer sola tilbake?</strong><span>Etter mørketida er sola tilbake ${dm(p.sol.back.dayT)}.</span></span><span class="mq-n">${new Date(p.sol.back.dayT).getUTCDate()}<small>${MONTHS_SHORT[new Date(p.sol.back.dayT).getUTCMonth()]}</small></span></a>` : '';
          const body = `<div class="wrap" style="max-width:920px">
<p class="crumbs"><a href="${url(2, '')}">Forside</a> / <a href="${url(2, path)}">${crumb}</a> / <span data-visit="${p.slug}">${esc(p.name)}</span></p>
<h1>Når er det midnattssol i ${esc(p.name)}?</h1>
<div class="answer card">${gauge(fd.getUTCDate(), new Date(Date.UTC(sy, fd.getUTCMonth() + 1, 0)).getUTCDate(), MONTHS_SHORT[fd.getUTCMonth()])}<div><p class="verdict">${S.days} døgn med sol</p><p><b>Fra ${dm(S.first)} til ${dm(S.last)}</b> er sola over horisonten hele døgnet i ${esc(p.name)}.</p><div class="actions">${shareBtn('nb')}</div></div></div>
<section class="status card"><div class="status-head">${ico(status.icon)}<h2>${esc(status.head)}</h2></div><p>${status.text}</p></section>
<div class="facts">
<div class="fact"><b>${ds(S.first)}</b><span>første døgn med sol</span></div>
<div class="fact"><b>${ds(S.last)}</b><span>siste døgn med sol</span></div>
<div class="fact"><b>${S.days}</b><span>døgn uten solnedgang</span></div>
<div class="fact"><b>${fmt1(Math.round(low * 10) / 10)}°</b><span>solhøyde ved midnatt ved sommersolverv</span></div>
</div>
${solLink ? `<h2>Mer for ${esc(p.name)}</h2>${solLink}` : ''}
<h2>I nærheten</h2>
<ul class="near">${near.map(({ o, km }) => `<li><a href="${url(2, `${path}${o.slug}/`)}">${ico('sun', 'c-sun')}<span class="n">${esc(o.name)}</span><span class="km">${Math.round(km)} km</span><span class="num">${ds(o.ms.first)}</span></a></li>`).join('')}</ul>
<h2>Spørsmål og svar</h2>
${faqHtml(faq)}
<section class="again"><h2>Sjekk et annet sted</h2>${searchBox('q2', true)}</section>
</div>`;
          write(`${path}${p.slug}/index.html`, page({ depth: 2, path: `${path}${p.slug}/`, nav: key, title: `Når er det midnattssol i ${p.name}? ${dm(S.first)} til ${dm(S.last)}`, desc: `Midnattssola er over horisonten hele døgnet i ${p.name} fra ${dm(S.first)} til ${dm(S.last)} ${sy}, ${S.days} døgn i alt.`, body, jsonld: [faqLd(faq), crumbsLd([['Forside', ''], [crumb, path], [p.name, `${path}${p.slug}/`]])] }));
        }
      });
    }
  }

  return {
    q: Q, search: SEARCH, unit: UNIT, hero: HERO,
    om: () => OM.join('\n'),
    render: () => { for (const r of RENDER) r(); },
  };
}
