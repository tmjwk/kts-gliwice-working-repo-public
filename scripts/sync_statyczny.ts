/**
 * SAMODZIELNY skrypt synchronizacji dla hostingu statycznego (GitHub Actions).
 *
 * Nie wymaga bazy danych ani serwera — pobiera ligi ŚZTS z ligi.slzts.pl
 * i pisze plik dane.json, którego strona statyczna nie może zmieniać,
 * ale może natychmiast wczytywać z CDN.
 *
 * Źródła danych:
 *  - ŚZTS (ligi 2–4 + amatorzy): pełny automat — ten skrypt pobiera
 *    tabele i terminarze przy każdym uruchomieniu (cron Actions).
 *  - PZTS (1. liga, KTS Gliwice I): pzts.pl jest za Cloudflare — runner
 *    Actions nie odczyta go bezpośrednio. Kolejność prób (v2.1, 13.12.2026
 *    — usunięcie starego mostu formułowego i czytnika r.jina.ai):
 *    a) zmienna PZTS_MECZE (JSON z wklejki ręcznej — najwyższy priorytet,
 *       backup gdyby nowy most zawiózł),
 *    b) MOST KTS→SLZTS (gviz CSV; Apps Script v1.7.x, arkusz publiczny
 *       1NQw…): zakładka „PZTS 1LM” — tabela Z–R–P + terminarz + skład
 *       ze Skutecznością; strażnik świeżości na Puls (tyka co 15 min),
 *    c) zachowanie ostatniego znanego stanu z poprzedniego dane.json.
 *    Usunięte w v2.1 (decyzja właściciela 13.12.2026, po 50/50 przebiegów
 *    „most-nowy” bez ani jednego użycia fallbacku): stary most formułowy
 *    14ub… (ImportXML), czytnik r.jina.ai (darmowy limit 401/429 na IP
 *    runnerów — bezużyteczny) i ich parsery (gviz/Markdown).
 *
 * Uruchomienie:  bun scripts/sync_statyczny.ts
 *   (z katalogu głównego repo; wymaga bun albo: npx tsx scripts/sync_statyczny.ts)
 *
 * v2.0 (14.11.2026 — „nowa metoda” jako podstawowa, decyzja właściciela):
 *  - ŚZTS: kanałem GŁÓWNYM staje się MOST KTS→SLZTS (Google Apps Script
 *    v1.7.x, arkusz publiczny — kanał gviz CSV, moduł ./most-szts.ts):
 *    tabele, terminarze, mecze, stany i składy w jednym odczycie, z Puls
 *    jako strażnikiem świeżości (Zarządca tyka co 15 min). Scraping
 *    bezpośredni (ten plik, v1.x) zostaje fallbackiem 1:1 — włączenie
 *    jednym env: KANAL_SZTS=scrape (albo „shadow” = scraping publikuje,
 *    most tylko porównywany — diff w runs.json).
 *  - PZTS: przed starym mostem formułowym wchodzi ten sam nowy most
 *    (zakładka „PZTS 1LM”: tabela Z–R–P + terminarz + skład ze
 *    Skutecznością z „Zawodników”). Kolejność: wklejka PZTS_MECZE →
 *    NOWY most → stary most (formuły) → czytnik jina → zachowano.
 *  - Okres obserwacji: do meczu PZTS 1LM z 27.11.2026 (kryterium końca
 *    testu — dane z tego meczu mają przyjść na stronę nową metodą).
 *    Wniosku dokonano 13.12 (Task 228): 50/50 „most-nowy”, zero użyć
 *    fallbacków, wynik 12.12 przepłynął nowym mostem.
 *
 * v2.1 (13.12.2026 — porządki po zakończonym okresie obserwacji):
 *  - USUNIĘTY stary most formułowy (arkusz 14ub…) i czytnik r.jina.ai
 *    wraz z ich parserami (parsujTerminarzGviz/parsujTabeleGviz/
 *    slotyZSkanu/parsujSkladGviz/parseMD). Decyzja właściciela: „możemy
 *    usunąć stary most i r.jinę z kodu (jina ma limit i jest bezużyteczna)”
 *    — po 50/50 przebiegów „most-nowy” bez użycia fallbacków. Łańcuch
 *    PZTS: wklejka → nowy most → zachowano. Awaria nowego mostu trzyma
 *    ostatni stan (semantyka „zachowano” przeniesiona do catch(b0)).
 *  - runs.json bez zmian kształtu; opiszMost nie wypełnia już slotów
 *    (panel czyta wyłącznie kanal/kanalSzts — zweryfikowane w app.js).
 *
 * Od v1.5.2: KAŻDE uruchomienie (także puste, bez zmian danych) dopisuje
 * wpis do runs.json — dziennik przebiegów dla panelu na stronie:
 *   szts:"ok"    = dane odczytane (sukces, również „bez zmian"),
 *   szts:"blad"  = źródło nie odpowiedziało (szczegół w polu blad),
 *   brak wpisu  = slot crona nie wystartował (GitHub pominął termin).
 * runs.json trzyma ostatnie 50 przebiegów; workflow commituje go ZAWSZE
 * (świadoma zmiana zasady „pusty przebieg = brak commita" — historia
 * dane.json pozostaje czysta, commity runs.json to nowy, osobny szum).
 *
 * Od v1.6.1 (poziom 1): pobierzHtml (szts-core.ts) ponawia pobieranie
 * (3 próby / timeout 90 s / 10 s + 20 s) — użycie retry trafia do runs.json
 * (pole „retry"), żeby pomiar błędów przejściowych nie umarł z retry.
 *
 * Od v1.6.1 (poziom 2): IZOLACJA ŹRÓDEŁ — błąd ŚZTS nie blokuje PZTS
 * (i odwrotnie). Awaria jednego źródła = przytrzymanie jego danych
 * z poprzedniego dane.json + status w polu „zrodla" + run czerwony
 * (exit 1 PO zapisie), ale część udana ląduje w repo (commit if:always
 * w workflow). Świadoma zgoda właściciela na częściowo świeże dane
 * zamiast all-or-nothing (decyzja 03.10: „wykonaj 1+2").
 *
 * Nowy sezon: PZTS przepina się SAM (most: sonda hubu w Skan!A3 łapie nowe
 *   ligi, sloty I2:I7 wskakują same — zero edycji formuł). Ręcznie zostaje
 *   tylko ZESPOLY (nazwa karty i NAZWA ligi do wyświetlenia — most zna
 *   URL-e, nie nazwy) oraz ewentualnie LIGI_SZTS w szts-core.ts (ŚZTS nie
 *   ma własnej sondy).
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  LIGI_SZTS,
  dopasujZespoly,
  meczeZespolu,
  parsujTabele,
  parsujTerminarz,
  pobierzHtml,
  parsujSklad,
  parsujLinkiDruzyn,
  pobierzHtmlDruzyny,
  type ZawodnikSkladu,
  STATYSTYKI_POBIERANIA,
  KOREKTY_ZASTOSOWANE,
  type MeczLigi,
} from "./szts-core";
import {
  czytajMostSzts,
  czytajMostPzts,
  mapujNaDaneSzts,
  porownajZMostem,
  type MapaMostu,
} from "./most-szts";

// ====== KONFIGURACJA SEZONU 2026/27 (edytuj przy nowym sezonie) ======
const SEZON = "2026/27";

// 1. Liga Mężczyzn gr. południowa — od v2.1 czytana WYŁĄCZNIE przez nowy
// most KTS→SLZTS (zakładka „PZTS 1LM”); bezpośredni URL pzts.pl służy
// tylko jako odnośnik „zrodlo” składu w dane.json.

const ZESPOLY = [
  // ligaKlucz od v1.9 = KLUCZ TABELI w dane.tabele (jawne wiązanie dla
  // dialogu/podstrony drużyny): ŚZTS → „sezon/grupa”, PZTS → „pzts/1lm”.
  { nazwa: "KTS Gliwice I", liga: "1. Liga Mężczyzn · gr. południowa", tryb: "PZTS · automat", url: "https://pzts.pl/rozgrywki-ligowe/druzyna/960/", ligaKlucz: "pzts/1lm" as string | null },
  { nazwa: "KTS II", liga: "2. Liga Mężczyzn", tryb: "ŚZTS · automat", url: "https://ligi.slzts.pl/liga/18/136/", ligaKlucz: "18/136" },
  { nazwa: "KTS III", liga: "2. Liga Mężczyzn", tryb: "ŚZTS · automat", url: "https://ligi.slzts.pl/liga/18/136/", ligaKlucz: "18/136" },
  { nazwa: "KTS IV", liga: "3. Liga Mężczyzn · gr. II", tryb: "ŚZTS · automat", url: "https://ligi.slzts.pl/liga/18/138/", ligaKlucz: "18/138" },
  { nazwa: "KTS V", liga: "4. Liga Mężczyzn · gr. IV", tryb: "ŚZTS · automat", url: "https://ligi.slzts.pl/liga/18/142/", ligaKlucz: "18/142" },
  { nazwa: "KTS VI", liga: "4. Liga Mężczyzn · gr. IV", tryb: "ŚZTS · automat", url: "https://ligi.slzts.pl/liga/18/142/", ligaKlucz: "18/142" },
  { nazwa: "KA Krokus VII", liga: "4. Liga Mężczyzn · gr. IV", tryb: "ŚZTS · automat", url: "https://ligi.slzts.pl/liga/18/142/", ligaKlucz: "18/142" },
  { nazwa: "KTS Gliwice · amatorzy", liga: "2. Śląska Liga Amatorów", tryb: "ŚZTS · automat", url: "https://ligi.slzts.pl/liga/18/144/", ligaKlucz: "18/144" },
];

const WYJSCIE = process.env.DANE_WYJSCIE ?? "dane.json";

// ====== v2.0 (14.11): KANAŁ ŚZTS — „nowa metoda” (most arkuszowy) ======
// most    — most KTS→SLZTS jako ŹRÓDŁO GŁÓWNE (tabele+terminarze+mecze+
//           stany+składy jednym odczytem gviz; Puls = strażnik świeżości),
//           scraping bezpośredni = fallback automatyczny;
// shadow  — publikuje scraping, most tylko porównywany (diff w runs.json);
// scrape  — wymusza stary kanał (plan awaryjny: jedna zmienna, zero kodu).
// Domyślnie „most” — okres obserwacji nowej metody (do meczu PZTS 27.11).
const KANAL_SZTS = (process.env.KANAL_SZTS ?? "most").toLowerCase();

// ====== Dziennik przebiegów (runs.json) — panel „Automat: ✓/✗" na stronie ======
const RUNY_WYJSCIE = process.env.RUNY_WYJSCIE ?? "runs.json";
const RUNY_LIMIT = 50;

type StanSzts = "ok" | "blad";
type StanPzts = "ok" | "recznie" | "blad-czytnika" | "pominieto";
interface WpisRunu {
  start: string; // ISO rozpoczęcia skryptu
  czasS: number; // czas trwania (sekundy) — miara „zamulania" źródeł
  szts: StanSzts;
  pzts: StanPzts;
  zmieniono: boolean; // czy dane.json został zapisany (realna zmiana danych)
  zmiany: string; // „bez zmian" / „+2 wyniki (ŚZTS)" / „—"
  blad: string | null; // treść błędu, gdy szts === "blad"
  retry?: string | null; // v1.6.1: użycie ponowień, np. „ŚZTS: sukces po 2. próbie (18/138)"
  // v1.7.5 (Task 94, „sprytny kod”): jawny stan korekt godzin w ŻYWYM
  // odczycie — "data gospodarz–gość: źródło X → korekta Y" albo
  // "źródło przejęło Y — wpis można zdjąć". Pole opcjonalne: wpis
  // bez korekt (mapa pusta / meczów brak) go pomija — runs.json
  // pozostaje wstecznie zgodny z dotychczasowym frontem.
  korekty?: string[];
  /** v1.9: moment ostatniego ODŚWIEŻENIA składów ŚZTS (zegar TTL —
   *  runs.json zapisywany przy każdym przebiegu, więc zegar przetrzyma
   *  nawet przebieg bez commita dane.json). null = jeszcze nie czytano. */
  skladyOdczyt?: string | null;
  /** v1.8: diagnostyka mostu Google Sheets — kanał, który obsłużył PZTS
   *  (most-nowy | recznie | zachowano | brak), bez slotów od v2.1
   *  drużyn ze Skanu starego mostu oraz alarm o nowej drużynie; v2.0:
   *  + kanalSzts — kanał, który faktycznie obsłużył ŚZTS (most | scrape |
   *  „most→scrape” | shadow) — panel obserwacji nowej metody. */
  // v2.1: sloty wygasły ze starym mostem — pole opcjonalne;
  // uwaga zostaje (shadow ŚZTS), kanalSzts bez zmian.
  most?: { kanal: string; uwaga?: string; kanalSzts?: string };
}

// ====== Typy danych wyjściowych (kontrakt dla strony statycznej) ======
interface MeczSzts extends MeczLigi {
  liga: string;
  zespoly: string[]; // nasze drużyny w meczu (derby → dwie)
}
interface MeczPzts extends MeczLigi {
  liga: string;
  zespol: string;
}
interface Dane {
  wygenerowano: string;
  sezon: string;
  /** v1.9: zespoly zyskują jawne wiązania — tabela (klucz w tabele[])
   *  i wiersz (dokładna nazwa wiersza u źródła; „KTS Gliwice” w 1. lidze
   *  PZTS vs nazwa karty „KTS Gliwice I”). Front (1.12.1) używa ich
   *  zamiast heurystyk dopasowywania nazw. */
  zespoly: Array<{
    nazwa: string; liga: string; tryb: string; stan: string; url: string;
    tabela?: string | null; wiersz?: string | null;
  }>;
  /** v1.9: kolumna4 = nagłówek 4. kolumny tabeli (domyślnie „Sety”;
   *  PZTS ma Z–R–P, bo źródło nie wystawia bilansu setów). */
  tabele: Array<{ klucz: string; nazwa: string; wiersze: unknown[]; zaktualizowano: string; kolumna4?: string }>;
  meczeSzts: MeczSzts[];
  meczePzts: MeczPzts[];
  /** v1.9: składy drużyn ze statystykami (ŚZTS: podstrony /druzyna/…
   *  z TTL 12 h; PZTS: zakładka „Skład” mostu Google Sheets, opcjonalna).
   *  Pole opcjonalne — stary front bez niego działa. */
  sklady?: SkladDruzyny[];
  ostatniSync: { szts: string | null; pzts: string | null };
  /** v1.6.1 (poziom 2): status per źródło. "ok" jest stabilne (nie szumi
   *  w ochronie przed zapisem bez zmian); awaria i wyzdrowienie zmieniają
   *  treść → realny commit — dokładnie wtedy, gdy warto to pokazać. */
  zrodla: { szts: string; pzts: string };
}

/** Skład drużyny — kontrakt dla dialogu i podstrony drużyny (front 1.12+). */
interface SkladDruzyny {
  zespol: string; // nazwa z ZESPOLY (klucz dopasowania po slugu)
  zrodlo: string; // URL podstrony u źródła
  zaktualizowano: string;
  zawodnicy: ZawodnikSkladu[];
}

/** Polska odmiana liczebników (1 zwycięstwo, 2 zwycięstwa, 5 zwycięstw). */
function odmien(n: number, formy: [string, string, string]): string {
  if (n === 1) return formy[0];
  const r10 = n % 10;
  const r100 = n % 100;
  if (r10 >= 2 && r10 <= 4 && !(r100 >= 12 && r100 <= 14)) return formy[1];
  return formy[2];
}

/** Bilans 1. drużyny z meczów PZTS („1 zwycięstwo · 1 remis”). */
function bilansPzts(mecze: MeczPzts[]): string {
  let w = 0;
  let r = 0;
  let p = 0;
  for (const m of mecze) {
    if (!m.rozegrany) continue;
    const naszGospodarz = m.gospodarz.includes("KTS"); // w 1. lidze jedyny „KTS" to my
    const [a, b] = m.wynik.split(":").map((x) => parseInt(x.trim(), 10));
    if (Number.isNaN(a) || Number.isNaN(b)) continue;
    const my = naszGospodarz ? a : b;
    const rywal = naszGospodarz ? b : a;
    if (my > rywal) w++;
    else if (my === rywal) r++;
    else p++;
  }
  const czesci: string[] = [];
  if (w > 0) czesci.push(`${w} ${odmien(w, ["zwycięstwo", "zwycięstwa", "zwycięstw"])}`);
  if (r > 0) czesci.push(`${r} ${odmien(r, ["remis", "remisy", "remisów"])}`);
  if (p > 0) czesci.push(`${p} ${odmien(p, ["porażka", "porażki", "porażek"])}`);
  return czesci.join(" · ") || "—";
}

/* ============================================================
 * PZTS — od v2.1 WYŁĄCZNIE nowy most KTS→SLZTS (most-szts.ts,
 * czytajMostPzts). Stary most formułowy 14ub…, czytnik r.jina.ai
 * i ich parsery (gviz/Markdown) USUNIĘTE po 50/50 przebiegów
 * „most-nowy” bez użycia fallbacków (decyzja właściciela 13.12.2026).
 * ============================================================ */

interface WierszTabeliPzts {
  pozycja: number;
  nazwa: string;
  mecze: number;
  zwyciestwa: number;
  remisy: number;
  porazki: number;
  pojedynki: string;
  punkty: number;
}

// v1.8: stan mostu dla runs.json (wpis.most — wstecznie zgodne, pole opcjonalne)
let MOST_KANAL: string = "brak"; // most-nowy | recznie | zachowano | brak (v2.1: most/czytnik usunięte)
// v2.1: MOST_UWAGA zostaje — blok shadow ŚZTS raportuje w niej diff;
// MOST_SLOTY wygasły ze starym mostem (Skan!I2:I5 nie istnieje).
let MOST_UWAGA: string | undefined;
// v2.0: kanał ŚZTS faktycznie użyty w tym runie + mapa mostu dla trybu shadow
let KANAL_SZTS_UZYTY = "scrape"; // most | scrape | „most→scrape” | shadow
let MOST_SHADOW: MapaMostu | null = null;
// v1.9: zegar TTL składów (modułowo — widoczny też w wrapperze błędów;
// ustawiany w main() po ≥1 udanym odczycie składu)
let SKLADY_ODCZYT_TS: string | null = null;

function opiszMost(): { kanal: string; uwaga?: string; kanalSzts?: string } {
  // v2.1: sloty wygasły ze starym mostem; uwaga zostaje (shadow ŚZTS).
  // Panel (app.js) czyta kanal/kanalSzts — kształt runs.json zachowany.
  const o: { kanal: string; uwaga?: string; kanalSzts?: string } = {
    kanal: MOST_KANAL,
    kanalSzts: KANAL_SZTS_UZYTY,
  };
  if (MOST_UWAGA) o.uwaga = MOST_UWAGA;
  return o;
}

/** Krótki, ludzki opis różnicy między dwoma stanami danych (do runs.json). */
export function opiszZmiany(stary: Dane | null, nowy: Dane): string {
  if (!stary) return "pierwszy zapis";
  const klucz = (m: MeczLigi) => `${m.dataMeczu}|${m.gospodarz}|${m.gosc}`;
  const para = (m: MeczLigi) => `${m.gospodarz}|${m.gosc}`;
  const czesci: string[] = [];
  // v1.7.5 (Task 94, „sprytny kod”): źródło bywa zawodne — zmiany TERMINÓW
  // (godziny, przesunięcia dat, usunięcia) muszą być JAWNIE raportowane,
  // nie przemykać cicho w commicie. Wcześniejsza luka: klucz meczu nie
  // zawiera godziny → zmiana 19:15→19:00 była niewidoczna; przesunięcie
  // daty wyglądało jak „+nowy termin” bez zniknięcia starego.
  const raportMeczy = (nazwa: string, stare: MeczLigi[], nowe: MeczLigi[]) => {
    const stareMapa = new Map(stare.map((m) => [klucz(m), m]));
    const noweKlucze = new Set(nowe.map((m) => klucz(m)));
    const nowePary = new Set(nowe.map((m) => para(m)));
    let noweWyniki = 0;
    let poprawione = 0;
    let noweTerminy = 0;
    let usuniete = 0;
    const zmianyGodzin: string[] = [];
    const przesuniete: string[] = [];
    for (const m of nowe) {
      const st = stareMapa.get(klucz(m));
      if (!st) {
        // „nowy” klucz: przesunięcie (ta sama para pod inną datą, a stara
        // data zniknęła z terminarza) czy naprawdę nowy mecz?
        const zniknieta = stare.filter((s) => para(s) === para(m) && !noweKlucze.has(klucz(s)));
        if (zniknieta.length > 0) {
          przesuniete.push(`${zniknieta[0].dataMeczu}→${m.dataMeczu} ${m.gospodarz}–${m.gosc}`);
        } else {
          noweTerminy++;
        }
      } else if (m.rozegrany && !st.rozegrany) {
        noweWyniki++;
      } else if (m.rozegrany && st.rozegrany && m.wynik !== st.wynik) {
        poprawione++; // korekta błędnie wpisanego wyniku
      } else if (m.godzina !== st.godzina) {
        zmianyGodzin.push(`${m.dataMeczu} ${m.gospodarz}–${m.gosc}: ${st.godzina ?? "?"}→${m.godzina ?? "?"}`);
      }
    }
    for (const s of stare) {
      // para zniknęła CAŁKOWICIE (stare daty nie wróciły pod innym kluczem)
      if (!noweKlucze.has(klucz(s)) && !nowePary.has(para(s))) usuniete++;
    }
    if (noweWyniki > 0) czesci.push(`+${noweWyniki} ${odmien(noweWyniki, ["wynik", "wyniki", "wyników"])} (${nazwa})`);
    if (poprawione > 0) czesci.push(`poprawione: ${poprawione} (${nazwa})`);
    if (zmianyGodzin.length > 0) {
      czesci.push(`godziny (${nazwa}): ${zmianyGodzin.slice(0, 3).join("; ")}${zmianyGodzin.length > 3 ? " …" : ""}`);
    }
    if (przesuniete.length > 0) {
      czesci.push(`przesunięte terminy (${nazwa}): ${przesuniete.slice(0, 3).join("; ")}${przesuniete.length > 3 ? " …" : ""}`);
    }
    if (usuniete > 0) czesci.push(`usunięte z terminarza: ${usuniete} (${nazwa})`);
    if (noweTerminy > 0) czesci.push(`+${noweTerminy} w terminarzu (${nazwa})`);
  };
  raportMeczy("ŚZTS", stary.meczeSzts ?? [], nowy.meczeSzts);
  raportMeczy("PZTS", stary.meczePzts ?? [], nowy.meczePzts);
  const wierszeTabel = (t: Dane["tabele"]) => JSON.stringify(t.map((x) => [x.klucz, x.wiersze, x.kolumna4 ?? null]));
  if (wierszeTabel(stary.tabele ?? []) !== wierszeTabel(nowy.tabele)) {
    const klucze = nowy.tabele
      .filter((nt) => {
        const st = (stary.tabele ?? []).find((x) => x.klucz === nt.klucz);
        return !st || JSON.stringify(st.wiersze) !== JSON.stringify(nt.wiersze);
      })
      .map((t) => t.klucz);
    if (klucze.length > 0) czesci.push(`tabele: ${klucze.join(", ")}`);
  }
  const stanyDruzyn = (d: Dane) => JSON.stringify(d.zespoly.map((z) => [z.nazwa, z.stan]));
  if (stanyDruzyn(stary) !== stanyDruzyn(nowy)) czesci.push("stan drużyn");
  // v1.9: zmiany składów (nowy zawodnik, statystyki, zniknięcie)
  const sygnaturaSkladow = (d: Dane) =>
    JSON.stringify((d.sklady ?? []).map((s) => [s.zespol, s.zawodnicy]));
  if (sygnaturaSkladow(stary) !== sygnaturaSkladow(nowy)) {
    const nowe = new Set((nowy.sklady ?? []).map((s) => s.zespol));
    const stare = new Set((stary.sklady ?? []).map((s) => s.zespol));
    const dodatki = [...nowe].filter((x) => !stare.has(x)).length;
    czesci.push(dodatki > 0 ? `+${dodatki} ${odmien(dodatki, ["skład", "składy", "składów"])}` : "składy (statystyki)");
  }
  return czesci.length > 0 ? czesci.join(" · ") : "bez zmian";
}

/** Dopisuje przebieg do runs.json (ostatnie RUNY_LIMIT wpisów) — każda ścieżka wyjścia. */
function zapiszRun(wpis: WpisRunu): void {
  let runs: WpisRunu[] = [];
  try {
    const plik = JSON.parse(readFileSync(RUNY_WYJSCIE, "utf-8")) as { runs?: WpisRunu[] };
    if (Array.isArray(plik.runs)) runs = plik.runs;
  } catch {
    // brak pliku lub uszkodzony — zaczynamy świeżo (utrata historii ≠ utrata danych)
  }
  runs.push(wpis);
  if (runs.length > RUNY_LIMIT) runs = runs.slice(-RUNY_LIMIT);
  writeFileSync(
    RUNY_WYJSCIE,
    JSON.stringify({ wygenerowano: new Date().toISOString(), przechowuje: RUNY_LIMIT, runs }, null, 2) + "\n",
    "utf-8",
  );
}

/** Faza runu dla etykiety błędu w runs.json (awaria ŚZTS vs PZTS). */
let FAZA_RUNU: "szts" | "pzts" = "szts";

type WynikRunu = {
  szts: StanSzts;
  pzts: StanPzts;
  zmieniono: boolean;
  zmiany: string;
  blad: string | null; // treść błędu źródła (izolacja: błąd NIE ubija runu)
  retry: string | null; // opis użycia ponowień („ŚZTS: sukces po 2. próbie…”)
  korekty: string[]; // v1.7.5: stan korekt godzin (opiszKorekty) — jawnie
  skladyOdczyt: string | null; // v1.9: zegar TTL składów (do runs.json)
};

/** Opis użycia ponowień dla runs.json — pomiar błędów przejściowych w locie. */
function opiszRetry(): string | null {
  const czesci: string[] = [];
  if (STATYSTYKI_POBIERANIA.length > 0) {
    const klucze = STATYSTYKI_POBIERANIA.map((s) => s.url.match(/\d+\/\d+/)?.[0] ?? s.url);
    czesci.push(`ŚZTS: sukces po ${STATYSTYKI_POBIERANIA[0].proby}. próbie (${klucze.join(", ")})`);
  }
  return czesci.length > 0 ? czesci.join(" · ") : null;
}

/**
 * Stan korekt godzin po ŻYWYM odczycie (v1.7.5, Task 94) — z rejestru
 * wypełnianego przez parsujTerminarz. Cel: właściciel w dzienniku przebiegów
 * (runs.json) widzi bez zaglądania w kod, czy korekta wiedzy klubowej:
 *  - nadal pracuje („źródło 19:15 → korekta 19:00”) — źródło kłamie,
 *  - stała się zbędna („źródło przejęło 19:00 — wpis można zdjąć”) —
 *    ŚZTS poprawił dane i mapę można oczyścić przy najbliższych porządkach,
 *  - źródło zgłosiło wartość trzecią (np. 19:30) — jawnie wprost, bo
 *    korekta zamaskowałaby ją w danych; tu prawda pozostaje widoczna.
 * Puste gdy mapa pusta lub mecze nieobjęte korektą (pole pomijane we wpisie).
 */
function opiszKorekty(): string[] {
  return KOREKTY_ZASTOSOWANE.map((k) => {
    const kto = `${k.data} ${k.gospodarz}–${k.gosc}`;
    if (k.zeZrodla === k.korekta) {
      return `${kto}: źródło przejęło ${k.korekta} — wpis można zdjąć z KOREKTY_GODZIN`;
    }
    if (k.zeZrodla === null) {
      return `${kto}: źródło BEZ godziny — korekta ${k.korekta}`;
    }
    return `${kto}: źródło ${k.zeZrodla} → korekta ${k.korekta}`;
  });
}

async function main(): Promise<WynikRunu> {
  const teraz = new Date().toISOString();
  const staryPlik = existsSync(WYJSCIE) ? (JSON.parse(readFileSync(WYJSCIE, "utf-8")) as Dane) : null;

  // ===== 1. ŚZTS — żywy odczyt (tabele + terminarze + stany) =====
  // v1.6.1 (poziom 2): IZOLACJA — awaria ŚZTS przytrzymuje poprzednie dane
  // tego źródła i NIE blokuje odczytu PZTS; run kończy się czerwono
  // (exit 1 w wrapperze PO zapisie), ale część udana ląduje w repo.
  let tabele: Dane["tabele"] = staryPlik?.tabele ?? [];
  let meczeSzts: MeczSzts[] = staryPlik?.meczeSzts ?? [];
  let sztsSync: string | null = staryPlik?.ostatniSync?.szts ?? null;
  // stany ŚZTS przytrzymane z poprzedniego pliku (awaria nie kasuje kart)
  const stany = new Map<string, string>();
  for (const z of staryPlik?.zespoly ?? []) {
    if (z.tryb.startsWith("ŚZTS")) stany.set(z.nazwa, z.stan);
  }
  // v1.9: jawne wiązanie zespół→wiersz tabeli — przy awarii ŚZTS
  // trzymamy poprzednie (konwencja lustrzana ze stanami wyżej)
  const WIERSZE_NASZE = new Map<string, string>();
  for (const z of staryPlik?.zespoly ?? []) {
    if (z.wiersz) WIERSZE_NASZE.set(z.nazwa, z.wiersz);
  }
  let sztsBlad: string | null = null;

  // v1.9: składy ŚZTS — TTL 12 h, ale zegar żyje w runs.json (zapisywanym
  // przy KAŻDYM przebiegu), nie w dane.json (tam znaczniki są maskowane
  // przy ochronie przed szumem — zegar by nie przetrwał przebiegu bez
  // commita i odświeżanie strzelałoby przy każdym runie: 84–252 zapytań
  // dziennie zamiast ~14). Statystyki składów zmieniają się po meczach —
  // 12 h w zupełności wystarcza.
  const SKLAD_TTL_MS = 12 * 60 * 60 * 1000;
  let ostatniOdczytSkladow: Date | null = null;
  try {
    const runs = JSON.parse(readFileSync(RUNY_WYJSCIE, "utf-8")) as { runs?: WpisRunu[] };
    for (let i = (runs.runs ?? []).length - 1; i >= 0; i--) {
      const ts = runs.runs?.[i]?.skladyOdczyt;
      if (ts) { ostatniOdczytSkladow = new Date(ts); break; }
    }
  } catch { /* brak/uszkodzony runs.json — pierwsze czytanie */ }
  const ODSWIEZ_SKLADY =
    !ostatniOdczytSkladow || Date.now() - ostatniOdczytSkladow.getTime() > SKLAD_TTL_MS;
  const skladyStare = new Map<string, SkladDruzyny>();
  for (const s of staryPlik?.sklady ?? []) skladyStare.set(s.zespol, s);
  const skladyNowe = new Map<string, SkladDruzyny | null>();

  // ===== 1a. v2.0: MOST KTS→SLZTS — kanał główny ŚZTS (nowa metoda) =====
  // Jeden odczyt gviz (Puls + Drużyny + 4 ligi + Mecze KTS + Zawodnicy)
  // zamiast ~13 zapytań scrapingowych; strażnik świeżości na Puls (Zarządca
  // tyka co 15 min). Porażka = cichy fallback na 1b (scraping, bez zmian).
  if (KANAL_SZTS !== "scrape") {
    try {
      const odczyt = await czytajMostSzts(LIGI_SZTS, { swiezoscMinut: 60 });
      const mapa = mapujNaDaneSzts(
        odczyt,
        ZESPOLY.map((z) => ({ karta: z.nazwa, liga: z.liga, ligaKlucz: z.ligaKlucz })),
        { teraz, stareSklady: skladyStare },
      );
      if (KANAL_SZTS === "shadow") {
        MOST_SHADOW = mapa; // publikuje poniższy scraping; diff po jego sukcesie
        KANAL_SZTS_UZYTY = "shadow";
        console.log(`ŚZTS (shadow): most przeczytany (${mapa.mecze.length} meczów) — diff po scrapingu`);
      } else {
        tabele = mapa.tabele.map((t) => ({ ...t, zaktualizowano: teraz }));
        meczeSzts = mapa.mecze as MeczSzts[];
        stany.clear();
        for (const [k, v] of mapa.stany) stany.set(k, v);
        WIERSZE_NASZE.clear();
        for (const [k, v] of mapa.wierszeNasze) WIERSZE_NASZE.set(k, v);
        sztsSync = teraz;
        KANAL_SZTS_UZYTY = "most";
        // składy ŚZTS z karty „Zawodnicy” (karty bez danych = trzymamy stare;
        // most odświeża swoje składy z własnym TTL 12 h — tu 1 zapytanie)
        for (const z of ZESPOLY) {
          if (z.ligaKlucz === null || z.ligaKlucz.startsWith("pzts")) continue;
          const s = mapa.sklady.get(z.nazwa);
          skladyNowe.set(z.nazwa, s ?? skladyStare.get(z.nazwa) ?? null);
        }
        if (mapa.sklady.size > 0) SKLADY_ODCZYT_TS = teraz; // zegar TTL tyka
        if (odczyt.skladyUwaga) console.warn(`MOST: ${odczyt.skladyUwaga}`);
        for (const u of mapa.uwagi) console.warn(`MOST: ${u}`);
        console.log(
          `ŚZTS: MOST arkuszowy OK (Puls ${odczyt.puls.tykniecieRaw} · v${odczyt.puls.wersja}) — ` +
            `${mapa.tabele.length} tabele, ${mapa.mecze.length} meczów, ${mapa.sklady.size} składów` +
            (odczyt.liczbaMeczyPzts > 0
              ? `, ${odczyt.liczbaMeczyPzts} meczów PZTS płynie własnym kanałem`
              : ""),
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      KANAL_SZTS_UZYTY = "most→scrape";
      console.warn(
        `ŚZTS: most arkuszowy niedostępny (${msg}) — ` +
          (KANAL_SZTS === "shadow"
            ? "shadow bez porównania"
            : "fallback na scraping bezpośredni (stary kanał)"),
      );
    }
  }

  // ===== 1b. Scraping bezpośredni — fallback v1.x (kod bez zmian) =====
  if (KANAL_SZTS_UZYTY !== "most")
  try {
    const tabeleNowe: Dane["tabele"] = [];
    const meczeMap = new Map<string, MeczSzts>();
    const stanyNowe = new Map<string, string>();
    // v1.9: wiersz OUR w tabeli per zespół (jawne wiązanie dla frontu)
    const wierszeNasze = new Map<string, string>();

    for (const liga of LIGI_SZTS) {
      const html = await pobierzHtml(liga.url);
      const tabela = parsujTabele(html);
      if (tabela.length === 0) throw new Error(`pusta tabela ${liga.klucz} — zmiana struktury ligi.slzts.pl?`);
      tabeleNowe.push({ klucz: liga.klucz, nazwa: liga.nazwa, wiersze: tabela, zaktualizowano: teraz });

      const nasi = ZESPOLY.filter((z) => z.ligaKlucz === liga.klucz);
      if (nasi.length === 0) continue;
      const pary = dopasujZespoly(
        nasi.map((z) => z.nazwa),
        tabela,
      );
      const terminarz = parsujTerminarz(html);

      // v1.9: linki do podstron drużyn (sekcja „Tabela ligowa”)
      const linkiDruzyn = parsujLinkiDruzyn(html);

      for (const { nasza, szts } of pary) {
        const z = nasi.find((x) => x.nazwa === nasza);
        const wiersz = tabela.find((t) => t.nazwa === szts);
        if (z && wiersz) stanyNowe.set(nasza, `${wiersz.pozycja}. miejsce · ${wiersz.punkty} pkt`);
        wierszeNasze.set(nasza, szts);
        for (const m of meczeZespolu(terminarz, szts)) {
          const klucz = `${m.dataMeczu}|${m.gospodarz}|${m.gosc}`;
          const istniejacy = meczeMap.get(klucz);
          if (istniejacy) {
            if (!istniejacy.zespoly.includes(nasza)) istniejacy.zespoly.push(nasza); // derby
          } else {
            meczeMap.set(klucz, { ...m, liga: z?.liga ?? liga.nazwa, zespoly: [nasza] });
          }
        }

        // v1.9: skład drużyny — TYLKO w oknie odświeżania (zegar TTL w
        // runs.json, patrz blok konfiguracji wyżej); poza oknem trzymamy
        // stary wpis 1:1 (bez dotykania zaktualizowano → brak szumu w
        // dane.json). Awaria podstrony = stare dane lub brak — NIE ubija
        // runu (składy to dodatek, nie fundament).
        const starySklad = skladyStare.get(nasza);
        if (!ODSWIEZ_SKLADY) {
          skladyNowe.set(nasza, starySklad ?? null);
          continue;
        }
        const urlDruzyny = linkiDruzyn.get(szts);
        if (!urlDruzyny) {
          console.warn(`SKŁAD: brak linku podstrony dla „${szts}” w ${liga.klucz} — pomijam`);
          skladyNowe.set(nasza, starySklad ?? null);
          continue;
        }
        try {
          const htmlDruzyny = await pobierzHtmlDruzyny(urlDruzyny);
          const zawodnicy = parsujSklad(htmlDruzyny);
          if (zawodnicy.length === 0) throw new Error("0 zawodników — zmiana struktury strony drużyny?");
          skladyNowe.set(nasza, { zespol: nasza, zrodlo: urlDruzyny, zaktualizowano: teraz, zawodnicy });
          SKLADY_ODCZYT_TS = teraz; // ≥1 sukces = zegar TYKA (totalna awaria
                                    // zostawia zegar — następna próba w runie)
          console.log(`SKŁAD ${nasza}: ${zawodnicy.length} zawodników (${urlDruzyny})`);
        } catch (errSklad) {
          console.warn(`SKŁAD ${nasza}: odczyt nieudany (${(errSklad as Error).message}) — ${starySklad ? "trzymam stary" : "pomijam"}`);
          skladyNowe.set(nasza, starySklad ?? null);
        }
      }
      console.log(`${liga.klucz}: tabela ${tabela.length} drużyn, terminarz ${terminarz.length} meczów, dopasowano ${pary.length}/${nasi.length}`);
    }

    tabele = tabeleNowe;
    meczeSzts = [...meczeMap.values()];
    stany.clear();
    for (const [k, v] of stanyNowe) stany.set(k, v);
    WIERSZE_NASZE.clear();
    for (const [k, v] of wierszeNasze) WIERSZE_NASZE.set(k, v);
    sztsSync = teraz;
  } catch (err) {
    sztsBlad = err instanceof Error ? err.message : String(err);
    if (!staryPlik) throw err; // brak danych do przytrzymania — totalna awaria = fail loud
    console.warn(`ŚZTS: awaria odczytu (${sztsBlad}) — przytrzymuję dane z poprzedniego pliku`);
  }

  // ===== 1c. v2.0: shadow — diff most ↔ scraping (bez publikacji mostu) =====
  if (MOST_SHADOW && KANAL_SZTS === "shadow" && !sztsBlad) {
    const d = porownajZMostem(MOST_SHADOW, {
      tabele: tabele.map((t) => ({ klucz: t.klucz, wiersze: t.wiersze })),
      meczeSzts,
      sklady: [...skladyNowe.values()].filter((s): s is SkladDruzyny => s !== null),
    });
    const txt =
      `shadow: tabele różne ${d.tabeleRozne}/${LIGI_SZTS.length} · mecze różne ${d.meczeRozne} · ` +
      `tylko scraping ${d.meczeTylkoDirect} · tylko most ${d.meczeTylkoMost} · składy różne ${d.skladyRozne}`;
    console.log(`ŚZTS ${txt}`);
    MOST_UWAGA = MOST_UWAGA ? `${MOST_UWAGA}; ${txt}` : txt;
  }

  // ===== 2. PZTS — v2.1: wklej (env) → NOWY most → zachowano =====
  FAZA_RUNU = "pzts";
  let meczePzts: MeczPzts[] = [];
  let pztsSync: string | null = staryPlik?.ostatniSync?.pzts ?? null;
  let stanPztsTabela: string | null = null; // „4. miejsce · 3 pkt” z tabeli ligi
  let pztsStan: StanPzts = "pominieto";
  // v1.9: pełna tabela 1. ligi z mostu (klienta: dialog + podstrona drużyny);
  // PZTS nie wystawia bilansu setów → 4. kolumna = Z–R–P (kolumna4)
  let tabelaPzts: Dane["tabele"][number] | null = null;
  // v1.9: skład 1. drużyny z zakładki „Skład” mostu (opcjonalna — jeśli
  // właściciel jej nie dodał, skład PZTS po prostu nie płynie;
  // formuły do wklejenia w arkuszu: patrz README/worklog 01.11)
  let skladPzts: SkladDruzyny | null = null;

  /** Wiersze tabeli PZTS → format tabel strony (kolumna4 = Z–R–P). */
  const zbudujTabelePzts = (w: WierszTabeliPzts[], zaktualizowano: string): Dane["tabele"][number] => ({
    klucz: "pzts/1lm",
    nazwa: "1. Liga Mężczyzn · gr. południowa",
    wiersze: w.map((x) => ({
      pozycja: x.pozycja,
      nazwa: x.nazwa,
      mecze: x.mecze,
      punkty: x.punkty,
      stosunek: `${x.zwyciestwa}-${x.remisy}-${x.porazki}`,
    })),
    zaktualizowano,
    kolumna4: "Z–R–P",
  });

  const przyjmijMecze = (lista: MeczLigi[], zrodlo: string, stan: StanPzts): void => {
    meczePzts = lista.map((m) => ({
      ...m,
      liga: "1. Liga Mężczyzn · gr. południowa",
      zespol: "KTS Gliwice I",
    }));
    pztsSync = teraz;
    pztsStan = stan;
    console.log(`PZTS: przyjęto ${meczePzts.length} meczów (${zrodlo})`);
  };

  if (process.env.PZTS_MECZE) {
    // (a) ręczna wklejka — najwyższy priorytet (backup)
    const zEnv = JSON.parse(process.env.PZTS_MECZE) as MeczLigi[];
    przyjmijMecze(zEnv, "zmienna PZTS_MECZE — wklejka ręczna", "recznie");
    MOST_KANAL = "recznie";
  } else {
    // (b0) v2.0 — NOWY MOST KTS→SLZTS (Apps Script v1.7.x): ten sam arkusz
    // co kanał ŚZTS 1a (strażnik świeżości na Puls), zakładka „PZTS 1LM”
    // (tabela Z–R–P + terminarz) + skład 1. drużyny z „Zawodników” (ze
    // Skutecznością — stary kanał jej nie znosił z formuł). Stary most
    // formułowy (b) i czytnik (c) zostają fallbackami.
    try {
      const pzts = await czytajMostPzts({ kartaPzts: "KTS Gliwice I" });
      const nasi = pzts.terminarz.filter(
        (m) => m.gospodarz.includes("KTS Gliwice") || m.gosc.includes("KTS Gliwice"),
      );
      if (nasi.length === 0) throw new Error("most: brak meczów KTS w zakładce „PZTS 1LM”");
      // Ochrona przed partial read — jak w starym moście (liczba meczów
      // drużyny w sezonie nie maleje).
      if (staryPlik?.meczePzts && nasi.length < staryPlik.meczePzts.length) {
        throw new Error(`most oddał mniej meczów niż znamy (${nasi.length} < ${staryPlik.meczePzts.length}) — przeliczanie w trakcie`);
      }
      przyjmijMecze(nasi, `most KTS→SLZTS: ${pzts.terminarz.length} meczów, ${nasi.length} naszych`, "ok");
      MOST_KANAL = "most-nowy";
      const my = pzts.tabela.find((w) => w.nazwa.includes("KTS Gliwice"));
      if (my && Number.isFinite(my.pozycja) && Number.isFinite(my.punkty)) {
        stanPztsTabela = `${my.pozycja}. miejsce · ${my.punkty} pkt`;
        WIERSZE_NASZE.set("KTS Gliwice I", my.nazwa);
        tabelaPzts = zbudujTabelePzts(pzts.tabela, teraz);
        console.log(`PZTS: tabela ligowa z NOWEGO mostu OK (${pzts.tabela.length} drużyn) — KTS: ${stanPztsTabela}`);
      }
      if (pzts.sklad && pzts.sklad.length > 0) {
        skladPzts = {
          zespol: "KTS Gliwice I",
          zrodlo: "https://pzts.pl/rozgrywki-ligowe/druzyna/960/",
          zaktualizowano: teraz,
          zawodnicy: pzts.sklad,
        };
        console.log(`PZTS: skład z NOWEGO mostu OK (${pzts.sklad.length} zawodników — skuteczność płynie)`);
      }
      if (pzts.skladUwaga) console.warn(`PZTS: ${pzts.skladUwaga}`);
    } catch (err) {
      // (d) v2.1: awaria nowego mostu — przytrzymanie ostatniego stanu.
      // Semantyka „zachowano” przeniesiona z usuniętego bloku (c) jin-y;
      // izolacja awarii (v1.9): karta drużyny, tabela i skład 1. ligi NIE
      // są tasowane — trzymamy ostatnie DOBRE wartości.
      pztsStan = "blad-czytnika";
      console.warn(`PZTS: nowy most zawiózł (${err instanceof Error ? err.message : String(err)}) —${staryPlik?.meczePzts?.length ? " zachowuję ostatni znany stan" : " brak danych"}`);
      if (staryPlik?.meczePzts) {
        meczePzts = staryPlik.meczePzts;
        MOST_KANAL = "zachowano";
        console.log(`PZTS: zachowano ${meczePzts.length} meczów z poprzedniego pliku`);
        const staryStan = staryPlik.zespoly?.find((z) => z.nazwa === "KTS Gliwice I")?.stan;
        if (staryStan) stanPztsTabela = staryStan;
        const staraTabela = (staryPlik.tabele ?? []).find((t) => t.klucz === "pzts/1lm");
        if (staraTabela) tabelaPzts = staraTabela;
        const starySklad = (staryPlik.sklady ?? []).find((s) => s.zespol === "KTS Gliwice I");
        if (starySklad) skladPzts = starySklad;
      } else {
        console.log("PZTS: brak danych (przekaż PZTS_MECZE przy uruchomieniu ręcznym)");
      }
    }
  }

  // ===== 3. Skład danych + zapis =====
  // v1.9: tabela 1. ligi PZTS doklejana do tabel ŚZTS (bez duplikatu —
  // po awarii mostu tabele mogą już zawierać przytrzymaną wersję pzts/1lm)
  const tabeleFinal = [...tabele.filter((t) => t.klucz !== "pzts/1lm")];
  if (tabelaPzts) tabeleFinal.push(tabelaPzts);

  // v1.9: składy — porządek jak ZESPOLY; awaria ŚZTS trzyma stare
  // (izolacja awarii: skład to dodatek, nie fundament)
  const skladyFinal: SkladDruzyny[] = [];
  for (const z of ZESPOLY) {
    if (z.nazwa === "KTS Gliwice I") {
      if (skladPzts) skladyFinal.push(skladPzts);
    } else {
      const s = sztsBlad
        ? skladyStare.get(z.nazwa) ?? null
        : skladyNowe.get(z.nazwa) ?? null;
      if (s) skladyFinal.push(s);
    }
  }

  const dane: Dane = {
    wygenerowano: teraz,
    sezon: SEZON,
    zespoly: ZESPOLY.map((z) => ({
      nazwa: z.nazwa,
      liga: z.liga,
      tryb: z.tryb,
      stan: z.nazwa === "KTS Gliwice I" ? (stanPztsTabela ?? bilansPzts(meczePzts)) : stany.get(z.nazwa) ?? "—",
      url: z.url,
      // v1.9: jawne wiązania dla dialogu/podstrony drużyny (front 1.12.1+):
      // tabela = klucz w tabele[], wiersz = dokładna nazwa u źródła
      // („KTS Gliwice” w 1. lidze ≠ nazwa karty „KTS Gliwice I”)
      tabela: z.ligaKlucz,
      wiersz: WIERSZE_NASZE.get(z.nazwa) ?? null,
    })),
    tabele: tabeleFinal,
    meczeSzts,
    meczePzts,
    sklady: skladyFinal,
    ostatniSync: { szts: sztsSync, pzts: pztsSync },
    // v1.6.1 (poziom 2): status per źródło — „ok” stabilne, awaria/wyzdrowienie
    // zmienia treść → realny commit dokładnie wtedy, gdy warto to pokazać.
    zrodla: {
      szts: sztsBlad ? `blad: ${sztsBlad.slice(0, 120)}` : "ok",
      pzts: pztsStan === "blad-czytnika" ? "blad: most PZTS — dane przytrzymane" : (pztsStan === "pominieto" ? "pominieto" : "ok"),
    },
  };

  // ===== 3. Ochrona przed szumem: zapis TYLKO przy realnej zmianie danych =====
  // Znaczniki czasu (wygenerowano / zaktualizowano / ostatniSync) zmieniają
  // się przy KAŻDYM przebiegu — porównujemy treść bez nich. Bez różnicy
  // = bez zapisu = bez commita i przebudowy Pages (cron może chodzić dalej,
  // historia repo pokazuje wyłącznie ISTOTNE zmiany).
  const zmiany = opiszZmiany(staryPlik, dane);
  const zmianyPelne = sztsBlad
    ? `AWARIA ŚZTS — dane przytrzymane (${sztsBlad.slice(0, 80)})${zmiany !== "bez zmian" ? ` · ${zmiany}` : ""}`
    : (pztsStan === "blad-czytnika" ? `AWARIA PZTS — dane przytrzymane${zmiany !== "bez zmian" ? ` · ${zmiany}` : ""}` : zmiany);
  const doZapisu = JSON.stringify(dane, null, 2) + "\n";
  if (staryPlik) {
    const bezZnacznikow = (tekst: string): string => tekst
      .replace(/"wygenerowano": "[^"]*"/, '"wygenerowano": "X"')
      .replace(/"zaktualizowano": "[^"]*"/g, '"zaktualizowano": "X"')
      .replace(/"szts": "[^"]*"/, '"szts": "X"')
      .replace(/"pzts": "[^"]*"/, '"pzts": "X"');
    const stary = JSON.stringify(staryPlik, null, 2) + "\n";
    if (bezZnacznikow(doZapisu) === bezZnacznikow(stary)) {
      console.log("Dane bez zmian — pomijam zapis (brak commita/przebudowy).");
      return {
        szts: sztsBlad ? "blad" : "ok", pzts: pztsStan, zmieniono: false,
        zmiany: zmianyPelne, blad: sztsBlad, retry: opiszRetry(), korekty: opiszKorekty(),
        skladyOdczyt: SKLADY_ODCZYT_TS,
      };
    }
  }
  writeFileSync(WYJSCIE, doZapisu, "utf-8");
  console.log(
    `Zapisano ${WYJSCIE}: ${dane.zespoly.length} zespołów, ${dane.tabele.length} tabel, ` +
      `${dane.meczeSzts.length} meczów ŚZTS, ${dane.meczePzts.length} meczów PZTS, ` +
      `${dane.sklady?.length ?? 0} składów`,
  );
  return {
    szts: sztsBlad ? "blad" : "ok", pzts: pztsStan, zmieniono: true,
    zmiany: zmianyPelne, blad: sztsBlad, retry: opiszRetry(), korekty: opiszKorekty(),
    skladyOdczyt: SKLADY_ODCZYT_TS,
  };
}

// Osłona: main() TYLKO przy bezpośrednim uruchomieniu (bun scripts/sync_statyczny.ts),
// nie przy imporcie do testów (import.meta.main — konwencja buna/deno).
// Od v1.5.2 KAŻDA ścieżka wyjścia (sukces / bez zmian / awaria) zapisuje
// wpis do runs.json — panel na stronie odczytuje go zamiast API GitHuba.
// Od v1.6.1 (poziom 2): błąd jednego źródła = run CZERWONY (exit 1 PO zapisie
// runs.json i dane.json), żeby awaria była widoczna w historii Actions;
// workflow i tak commituje (krok Commit ma if:always()).
if (import.meta.main) {
  const startMs = Date.now();
  const startIso = () => new Date(startMs).toISOString();
  const czasTrwania = () => Math.round((Date.now() - startMs) / 1000);
  main()
    .then((w) => {
      const wpis: WpisRunu = {
        start: startIso(), czasS: czasTrwania(),
        szts: w.szts, pzts: w.pzts, zmieniono: w.zmieniono, zmiany: w.zmiany,
        blad: w.blad, retry: w.retry,
        skladyOdczyt: w.skladyOdczyt,
      };
      // pole jawne tylko gdy korekty wystąpiły (wsteczna zgodność runs.json)
      const korekty = opiszKorekty();
      if (korekty.length > 0) wpis.korekty = korekty;
      wpis.most = opiszMost();
      zapiszRun(wpis);
      // v1.6.1: awaria któregokolwiek źródła = świadomie czerwony run
      // (widoczny w Actions), ale dane i dziennik już zapisane.
      if (w.szts === "blad" || w.pzts === "blad-czytnika") process.exit(1);
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("BŁĄD synchronizacji:", err);
      const wpis: WpisRunu = {
        start: startIso(), czasS: czasTrwania(),
        szts: FAZA_RUNU === "szts" ? "blad" : "ok",
        pzts: FAZA_RUNU === "pzts" ? "blad-czytnika" : "pominieto",
        zmieniono: false, zmiany: "—", blad: msg.slice(0, 300), retry: opiszRetry(),
        skladyOdczyt: SKLADY_ODCZYT_TS,
      };
      const korekty = opiszKorekty();
      if (korekty.length > 0) wpis.korekty = korekty;
      wpis.most = opiszMost();
      zapiszRun(wpis);
      process.exit(1);
    });
}
