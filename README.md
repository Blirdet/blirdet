# Blir det

Statisk nettsted med sjansen for hvit jul i 50 norske byer og nordlysvarsel (engelsk) for 13 steder i Nord-Norge.
Sidene bygges automatisk fire ganger i døgnet og publiseres gratis på GitHub Pages.

- `/hvit-jul/<sted>/` – historisk sjanse, snødybde julaften år for år, prognose fram mot jul
- `/en/northern-lights/<sted>/` – nordlysscore time for time i kveld
- `/om/` – metode og kilder
- `sitemap.xml` og `robots.txt` lages automatisk

Ingen avhengigheter: alt kjører på Node 20 eller nyere.

## Kom i gang (omtrent én time)

### 1. Velg navn og domene
Endre `config.json`:

```json
{
  "siteName": "Blir det",
  "domain": "https://www.dittdomene.no",
  "contactEmail": "din@epost.no"
}
```

`contactEmail` sendes med i forespørslene til MET (det er et krav i vilkårene deres) og vises nederst på sidene.
Domenet kjøper du hos for eksempel Domeneshop eller One.com.

### 2. Skaff gratis tilgang til MET sine historiske data
Gå til <https://frost.met.no/auth/requestCredentials.html>, skriv inn e-posten din og ta vare på **Client ID**.

### 3. Legg koden på GitHub
1. Lag en gratis konto på <https://github.com> og opprett et nytt repo, for eksempel `blirdet`.
2. Klikk **Add file → Upload files** og dra inn alle filene og mappene fra denne pakken.
   Mappen `.github` er skjult på Mac. Trykk Cmd + Shift + punktum i Finder for å se den, eller lag filene
   `.github/workflows/oppdater.yml` og `.github/workflows/historikk.yml` med **Add file → Create new file** og lim inn innholdet.

### 4. Legg inn Frost-ID-en som hemmelighet
**Settings → Secrets and variables → Actions → New repository secret**
Navn: `FROST_CLIENT_ID`, verdi: Client ID fra steg 2.

### 5. Slå på GitHub Pages
**Settings → Pages → Build and deployment → Source: GitHub Actions**

### 6. Hent historikken (én gang)
**Actions → Hent historikk → Run workflow**. Den bruker 5–15 minutter og lagrer `data/history.json`.

### 7. Publiser nettstedet
**Actions → Oppdater nettsiden → Run workflow**. Etter et par minutter ligger siden på
`https://<brukernavn>.github.io/blirdet/`. Deretter oppdateres den av seg selv fire ganger i døgnet.

### 8. Koble til domenet
**Settings → Pages → Custom domain**: skriv `www.dittdomene.no` og huk av for **Enforce HTTPS** når det blir mulig.
Hos domeneleverandøren legger du inn:

| Type | Navn | Verdi |
|---|---|---|
| CNAME | www | `<brukernavn>.github.io` |
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |

Det kan ta noen timer før domenet virker.

### 9. Få Google til å finne sidene
Legg domenet til i [Google Search Console](https://search.google.com/search-console), bekreft eierskapet og send inn
`https://www.dittdomene.no/sitemap.xml`.

## Jobbe lokalt

```bash
npm run sample      # lag eksempeldata
npm run preview     # bygg med eksempeldata, åpne dist/index.html i nettleseren
FROST_CLIENT_ID=xxx npm run history   # hent ekte historikk
FROST_CLIENT_ID=xxx npm run all       # hent prognose og bygg
```

## Legge til flere steder
Legg til en linje i `data/places.json` (hvit jul) eller `data/aurora-places.json` (nordlys) med navn og koordinater,
og kjør **Hent historikk** på nytt. Koordinatene i listene er omtrentlige sentrumspunkter, så sjekk gjerne de viktigste.

## Kilder og vilkår
- Prognose og historiske målinger: MET Norway (api.met.no og frost.met.no), CC BY 4.0. Kildehenvisningen står nederst på alle sider og må ikke fjernes.
- Kp-prognose: NOAA Space Weather Prediction Center.
- Nettstedet setter ingen informasjonskapsler. Legger du til statistikk, velg et verktøy uten informasjonskapsler, for eksempel Plausible eller Umami, så slipper du samtykkebanner.

## Kjente begrensninger
- Én målestasjon per sted. Høyde over havet kan gi store forskjeller innen samme kommune.
- Nordlysscoren er en indikator laget for dette nettstedet, ikke en offisiell prognose.
- Vil du ha prognose for julaften for flere enn 50 steder, øk listen. MET ber om at du ikke sender mer enn 20 forespørsler per sekund. Skriptet venter mellom hvert kall.
