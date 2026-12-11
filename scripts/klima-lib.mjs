// Felles utregning for klimaspørsmålene (vår, sommer, frost, snø, 17. mai, sankthans, badevær, ferier).
// Brukes både av fetch-klima.mjs (ekte data fra Frost) og make-sample.mjs (eksempeldata),
// så definisjonene står bare ett sted.
//
// Inndata for ett år: { tg, tn, tx, rr, sd } der hver er en tabell med 365 verdier (null = ingen måling).
// Dag 0 = 1. januar. 29. februar tas bort i skuddår, så samme indeks er samme dato hvert år.
// Utdata: én rad per år med datoer som dagnummer (0–364) eller null når det er for lite data.

export const DEF = {
  springC: 0,       // vår: døgnmiddel over 0 °C ...
  summerC: 10,      // sommer: døgnmiddel over 10 °C ...
  runDays: 7,       // ... sju dager på rad
  frostC: 0,        // frostnatt: minimumstemperatur under 0 °C
  snowCm: 1,        // snø på bakken: minst 1 cm
  dryMm: 1,         // oppholdsvær: under 1 mm nedbør i døgnet
  niceC: 12,        // 17. mai og sankthans: minst 12 °C (maksimumstemperatur)
  ferieC: 20,       // fellesferien: minst 20 °C
  hotC: 25,         // badevær: minst 25 °C
};

const REF = 2025; // et år uten 29. februar
export const doy = (m, d) => Math.round((Date.UTC(REF, m - 1, d) - Date.UTC(REF, 0, 1)) / 864e5);
export const doyDate = (n) => { const t = new Date(Date.UTC(REF, 0, 1) + n * 864e5); return { m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
// Dagnummer (uten 29. februar) for en ekte dato.
export function dayIndex(y, m, d) {
  if (m === 2 && d === 29) return null;
  return doy(m, d);
}
// Mandag i ISO-uke w i år y, som [måned, dag].
export function isoWeekDays(y, w) {
  const j4 = Date.UTC(y, 0, 4);
  const mon = j4 - ((new Date(j4).getUTCDay() + 6) % 7) * 864e5 + (w - 1) * 7 * 864e5;
  const out = [];
  for (let k = 0; k < 7; k++) { const t = new Date(mon + k * 864e5); const i = dayIndex(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); if (i !== null) out.push(i); }
  return out;
}

const count = (arr, a, b) => { let n = 0; for (let i = a; i <= b; i++) if (arr[i] !== null && arr[i] !== undefined) n++; return n; };

// Første dag i den første perioden på runDays dager der alle døgn har verdi > grensen. Manglende dager bryter ikke rekka.
function firstRun(arr, limit, from, to) {
  let start = null, len = 0;
  for (let i = from; i <= to; i++) {
    const v = arr[i];
    if (v === null || v === undefined) continue;
    if (v > limit) { if (start === null) start = i; len++; if (len >= DEF.runDays) return start; }
    else { start = null; len = 0; }
  }
  return -1;
}

export function deriveYear(y, s) {
  const { tg, tn, tx, rr, sd } = s;
  const r = { y };
  // Vår: fra 1. februar. Starter rekka 1. februar, var det ingen ordentlig vinter (early = true).
  if (count(tg, doy(1, 15), doy(6, 30)) >= 140) {
    const v = firstRun(tg, DEF.springC, doy(2, 1), doy(6, 30));
    r.var = v; if (v === doy(2, 1)) r.varEarly = 1;
  }
  // Sommer: fra 1. april til 31. august. -1 = sommeren kom ikke.
  if (count(tg, doy(4, 1), doy(8, 31)) >= 130) r.sommer = firstRun(tg, DEF.summerC, doy(4, 1), doy(8, 31));
  // Siste frostnatt om våren (1. januar – 31. juli). -1 = ingen frost.
  if (count(tn, doy(3, 1), doy(6, 30)) >= 100) {
    let last = -1; for (let i = 0; i <= doy(7, 31); i++) if (tn[i] !== null && tn[i] !== undefined && tn[i] < DEF.frostC) last = i;
    r.lastFrost = last;
  }
  // Første frostnatt om høsten (fra 1. juli). -1 = ingen frost før nyttår.
  if (count(tn, doy(7, 1), doy(11, 30)) >= 130) {
    let first = -1; for (let i = doy(7, 1); i <= 364; i++) if (tn[i] !== null && tn[i] !== undefined && tn[i] < DEF.frostC) { first = i; break; }
    r.firstFrost = first;
  }
  // Første dag med snø på bakken om høsten (fra 1. august). -1 = ingen snø før nyttår.
  if (count(sd, doy(9, 1), doy(12, 31)) >= 90) {
    let first = -1; for (let i = doy(8, 1); i <= 364; i++) if (sd[i] !== null && sd[i] !== undefined && sd[i] >= DEF.snowCm) { first = i; break; }
    r.firstSnow = first;
  }
  // Én dag: nedbør og maksimumstemperatur.
  const day = (m, d) => { const i = doy(m, d); return rr[i] !== null && rr[i] !== undefined && tx[i] !== null && tx[i] !== undefined ? [Math.round(rr[i] * 10) / 10, Math.round(tx[i] * 10) / 10] : null; };
  const d17 = day(5, 17); if (d17) r.mai17 = d17;
  const d23 = day(6, 23); if (d23) r.sankthans = d23;
  // Badevær: dager med minst 25 °C, som dagnummer.
  if (count(tx, doy(5, 15), doy(8, 31)) >= 90) { r.hot = []; for (let i = doy(5, 1); i <= doy(9, 30); i++) if (tx[i] !== null && tx[i] !== undefined && tx[i] >= DEF.hotC) r.hot.push(i); }
  // Fellesferien (uke 28–30): [fine dager, tørre dager, varme dager, dager med måling].
  const weeks = (ws, fn) => { let a = 0, b = 0, c = 0, n = 0; for (const w of ws) for (const i of isoWeekDays(y, w)) { const res = fn(i); if (!res) continue; n++; a += res[0]; b += res[1]; c += res[2]; } return n ? [a, b, c, n] : null; };
  const both = (i) => (rr[i] === null || rr[i] === undefined || tx[i] === null || tx[i] === undefined ? null : [rr[i] < DEF.dryMm && tx[i] >= DEF.ferieC ? 1 : 0, rr[i] < DEF.dryMm ? 1 : 0, tx[i] >= DEF.ferieC ? 1 : 0]);
  const f = weeks([28, 29, 30], both); if (f && f[3] >= 15) r.ferie = f;
  // Høstferien: uke 40 og 41 hver for seg (kommunene velger én av dem). [tørre dager, dager med måling].
  const dry = (i) => (rr[i] === null || rr[i] === undefined ? null : [rr[i] < DEF.dryMm ? 1 : 0, 0, 0]);
  for (const w of [40, 41]) { const h = weeks([w], dry); if (h && h[3] >= 5) r[`h${w}`] = [h[0], h[3]]; }
  return r;
}
