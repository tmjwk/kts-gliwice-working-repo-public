/**
 * sync_tv.ts — KTS TV: arkusz „KTS TV” → tv.json dla strony statycznej.
 *
 * KANAŁ ODCZYTU (zamknięcie arkusza, 2026-11-18):
 *   WYŁĄCZNIE WERSJA OPUBLIKOWANA (pub) — wszystkie 3 zakładki:
 *     · TV_Transmisje  (gid 191595212) → transmisje
 *     · TV_Mecze       (gid 994938779) → najbliższe mecze (kontekst)
 *     · TV_Ustawienia  (gid 114494092) → formularz_url
 *   Publikacja zweryfikowana: dokładnie te 3 zakładki, zero danych
 *   osobowych, zero kluczy API (klucz YouTube siedzi w Script Properties,
 *   których publikacja NIE obejmuje). Surowe ID arkusza zostało USUNIĘTE
 *   z kodu — kanał gviz porzucony, więc arkusz można (i należy) zamknąć:
 *   udostępnianie „każdy z linkiem” → wyłączone. Publikacja działa
 *   niezależnie od ustawień udostępniania (również przy arkuszu prywatnym).
 * Zakładki TV_Zgłoszenia / TV_Zgłaszający / TV_Log zawierają dane
 *   osobowe i NIE są czytane z żadnego kanału (RODO).
 *
 * v1.1 (13.12.2026, Task 228 — ARCHIWUM STREAMÓW):
 *   Strona /tv.html pokazywała puste archiwum, bo TV_Transmisje (pub)
 *   nie miała ani jednego wiersza — GS nie przetworzył zgłoszeń przed
 *   publicznym startem (linki do zgłoszeń krążą dopiero od v1.2.6).
 *   Naprawa: tv.json dostaje ZASIEW archiwum — 7 transmisji 1LM sezonu
 *   2026/27, zweryfikowanych 13.12.2026 NA ŻYWO (oEmbed 200 + daty
 *   streamów z watch; kolejki 2,3,4,5,6,8,10). Braki jawnie odnotowane
 *   w zrodloArchiwum: kolejka 1 (19.09 KATS Kraków) i 7 (28.11 Borucin)
 *   nie istnieją w wyszukiwarce YT.
 *   MERGE: po videoId — wiersz z arkusza WYGRYWA z zasiewem (arkusz
 *   to źródło prawdy, gdy GS zacznie pisać); zasiew dokłada tylko to,
 *   czego arkusz nie zna. Gdy arkusz zaśnie na stałe, archiwum i tak
 *   jest pełne. Usunięcie zasiewu: jedna tablica poniżej (historia
 *   decyzji w worklog Task 228).
 *
 * Zapis: tv.json TYLKO przy realnej zmianie treści (porównanie stringify) —
 *   puste przebiegi nie commitują, zero szumu w historii repo.
 *
 * Uruchomienie (lokalny test):  bun scripts/sync_tv.ts
 * Uruchomienie (Actions):       .github/workflows/tv-sync.yml
 *
 * Awaria pub (HTTP != 200): process exit 1, tv.json zostaje ostatni
 *   znany stan — strona trzyma dane, run czerwienieje (widoczne w badge).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Wersja opublikowana „KTS TV” — JEDYNY kanał odczytu (publikacja działa
// niezależnie od udostępniania arkusza; przy NOWEJ publikacji URL i gid-y
// się zmieniają — wtedy zaktualizować). Zakładki w publikacji (zweryfikowane
// 2026-11-18, pubhtml): Transmisje 191595212 · Ustawienia 114494092 ·
// Mecze 994938779. NIE DODAWAĆ zakładek z danymi osobowymi (Zgłoszenia,
// Zgłaszający, Log) — publikacja ich nigdy nie obejmuje.
const PUB_TV = "https://docs.google.com/spreadsheets/d/e/" +
  "2PACX-1vShni3KQFw-viXRvO_qoTGKX4_2OUxJzs4DZrVYchM2P71d7ynhxuAjQQgj8Ho0123G4C5bpoJrF4lI/pub";
const GID_TRANSMISJE = "191595212";
const GID_MECZE = "994938779";
const GID_USTAWIENIA = "114494092";
const WYJSCIE = process.env.TV_WYJSCIE ?? "tv.json";
const UA = "KTS-Gliwice-TV-Sync/1.1 (+strona: tmjwk.github.io)";

/**
 * ZASIEW ARCHIWUM v1.1 (Task 228, 13.12.2026) — transmisje 1LM sezonu
 * 2026/27, zweryfikowane NA ŻYWO 13.12: oEmbed HTTP 200 (tytuł + kanał)
 * + dataTransmisji z watch.dateText (zgadza się z datą meczu co do dnia).
 * Kolejność pól 1:1 jak wiersz TV_Transmisje (sync_tv mapuje wez()).
 * Brakujące (nie istnieją w wyszukiwarce YT — jawnie, nie zmyślam):
 *   kolejka 1 (19.09 KATS Kraków), kolejka 7 (28.11 Borucin).
 */
const ARCHIWUM_ZASIEW: Array<Record<string, string>> = [
  {
    videoId: "w1GtFk73bT0", Kanał: "Artur Białek - Table Tennis Lifestyle",
    Tytuł: "KTS Gliwice 🆚 GMKS Strzelec Frysztak | 2. Kolejka 1. Ligi | LIVE",
    Stan: "VOD", Mecz: "KTS Gliwice – GMKS Strzelec Frysztak",
    Liga: "1LM", Kolejka: "2", DataMeczu: "2026-09-20", DataTransmisji: "2026-09-20",
  },
  {
    videoId: "rn_I6eINcp8", Kanał: "Artur Białek - Table Tennis Lifestyle",
    Tytuł: "Advatech ZKS Zielona Góra 🆚 KTS Gliwice | 3. Kolejka 1. Ligi | LIVE",
    Stan: "VOD", Mecz: "Advatech ZKS Zielona Góra – KTS Gliwice",
    Liga: "1LM", Kolejka: "3", DataMeczu: "2026-10-03", DataTransmisji: "2026-10-03",
  },
  {
    videoId: "rk-hUf3Vkcs", Kanał: "Artur Białek - Table Tennis Lifestyle",
    Tytuł: "Jom-Elektro Orzeł Lizawice 🆚 KTS Gliwice | 4. Kolejka 1. Ligi | LIVE",
    Stan: "VOD", Mecz: "Jom-Elektro Orzeł Lizawice – KTS Gliwice",
    Liga: "1LM", Kolejka: "4", DataMeczu: "2026-10-04", DataTransmisji: "2026-10-04",
  },
  {
    videoId: "r7L0vedJjz4", Kanał: "Artur Białek - Table Tennis Lifestyle",
    Tytuł: "KTS Gliwice 🆚 PGE Fibrain AZS Politechnika Rzeszów | 5. Kolejka 1. Ligi | LIVE",
    Stan: "VOD", Mecz: "KTS Gliwice – PGE Fibrain AZS Politechnika Rzeszów",
    Liga: "1LM", Kolejka: "5", DataMeczu: "2026-10-17", DataTransmisji: "2026-10-17",
  },
  {
    videoId: "cY36gTvmu14", Kanał: "Artur Białek - Table Tennis Lifestyle",
    Tytuł: "KTS Gliwice 🆚 MATS UR Rzeszów | 6. Kolejka 1. Ligi | LIVE",
    Stan: "VOD", Mecz: "KTS Gliwice – MATS UR Rzeszów",
    Liga: "1LM", Kolejka: "6", DataMeczu: "2026-10-18", DataTransmisji: "2026-10-18",
  },
  {
    videoId: "bnmbwiROtzg", Kanał: "BKS Stal Bielsko-Biała",
    Tytuł: "BKS STAL Vs GLIWICE KLUB TENISA STOŁOWEGO ST1",
    Stan: "VOD", Mecz: "BKS Stal Bielsko-Biała – KTS Gliwice",
    Liga: "1LM", Kolejka: "8", DataMeczu: "2026-11-27", DataTransmisji: "2026-11-27",
  },
  {
    videoId: "QQm1Cs6fc14", Kanał: "UKS Piast Ostrzeszów",
    Tytuł: "1 LIGA MĘŻCZYZN - UKS PIAST POPRAWA OSTRZESZÓW - KTS GLIWICE",
    Stan: "VOD", Mecz: "UKS Piast Poprawa Ostrzeszów – KTS Gliwice",
    Liga: "1LM", Kolejka: "10", DataMeczu: "2026-12-12", DataTransmisji: "2026-12-12",
  },
];

/** Pobierz zakładkę z wersji opublikowanej jako macierz CSV. */
async function pubArkusz(gid: string, nazwa: string): Promise<string[][]> {
  const res = await fetch(`${PUB_TV}?gid=${gid}&single=true&output=csv&_cb=${Date.now()}`, {
    headers: { "User-Agent": UA }, redirect: "follow",
  });
  if (!res.ok) {
    throw new Error(`pub ${nazwa} (gid ${gid}): HTTP ${res.status}`);
  }
  const tekst = await res.text();
  return parsujCsv(tekst.replace(/^\uFEFF/, ""));
}

/** Mini-parser CSV (pola w cudzysłowach, przecinki w polach, "" = cytat). */
function parsujCsv(tekst: string): string[][] {
  const wiersze: string[][] = [];
  let pole = "";
  let wiersz: string[] = [];
  let wCudz = false;
  for (let i = 0; i < tekst.length; i++) {
    const zn = tekst[i];
    if (wCudz) {
      if (zn === '"') {
        if (tekst[i + 1] === '"') { pole += '"'; i++; }
        else wCudz = false;
      } else pole += zn;
    } else if (zn === '"') wCudz = true;
    else if (zn === ",") { wiersz.push(pole); pole = ""; }
    else if (zn === "\n") { wiersz.push(pole); wiersze.push(wiersz); pole = ""; wiersz = []; }
    else if (zn !== "\r") pole += zn;
  }
  if (pole !== "" || wiersz.length) { wiersz.push(pole); wiersze.push(wiersz); }
  return wiersze.filter((w) => w.length > 1 || (w[0] ?? "") !== "");
}

/** Mapa nagłówek → indeks kolumny (odporny na zmianę kolejności kolumn). */
function indeksy(naglowek: string[]): Record<string, number> {
  const mapa: Record<string, number> = {};
  naglowek.forEach((n, i) => { mapa[n.trim()] = i; });
  return mapa;

}

interface Transmisja {
  videoId: string;
  kanal: string;
  tytul: string;
  url: string;
  stan: string;
  mecz: string;
  liga: string;
  kolejka: string;
  dataMeczu: string;
  dataTransmisji: string;
  zaktualizowano: string;
}

interface Mecz {
  data: string;
  godzina: string;
  liga: string;
  kolejka: string;
  gospodarz: string;
  gosc: string;
}

async function main() {
  // --- TV_Transmisje (serce tv.json) — wersja opublikowana ---
  const tr = await pubArkusz(GID_TRANSMISJE, "TV_Transmisje");
  const trIdx = indeksy(tr[0] ?? []);
  const transmisje: Transmisja[] = [];
  for (const w of tr.slice(1)) {
    const wez = (k: string) => (w[trIdx[k]] ?? "").trim();
    const videoId = wez("videoId");
    if (!videoId) continue; // puste wiersze / śmieci
    transmisje.push({
      videoId,
      kanal: wez("Kanał"),
      tytul: wez("Tytuł"),
      url: wez("URL") || `https://www.youtube.com/watch?v=${videoId}`,
      // normalizacja stanu na wielkie litery (arkusz pisze LIVE/WKRÓTCE/VOD/ZAKOŃCZONA)
      stan: (wez("Stan") || "VOD").toUpperCase(),
      mecz: wez("Mecz"),
      liga: wez("Liga"),
      kolejka: wez("Kolejka"),
      dataMeczu: wez("DataMeczu"),
      dataTransmisji: wez("DataTransmisji"),
      zaktualizowano: wez("Zaktualizowano"),
    });
  }

  // --- v1.1: ZASIEW ARCHIWUM — merge po videoId, arkusz wygrywa ---
  // GS nie przetworzył zgłoszeń (linki krążą dopiero od v1.2.6) →
  // TV_Transmisje puste → strona pokazywała puste archiwum. Zasiew
  // dokłada zweryfikowane VOD-y 1LM; gdy arkusz zacznie pisać, jego
  // wiersze nadpisują zasiew (arkusz = źródło prawdy).
  const zArkusza = new Set(transmisje.map((t) => t.videoId));
  let dodanychZZasiewu = 0;
  for (const z of ARCHIWUM_ZASIEW) {
    if (zArkusza.has(z.videoId)) continue;
    transmisje.push({
      videoId: z.videoId,
      kanal: z.Kanał,
      tytul: z["Tytuł"],
      url: `https://www.youtube.com/watch?v=${z.videoId}`,
      stan: (z.Stan || "VOD").toUpperCase(),
      mecz: z.Mecz,
      liga: z.Liga,
      kolejka: z.Kolejka,
      dataMeczu: z.DataMeczu,
      dataTransmisji: z.DataTransmisji,
      zaktualizowano: "",
    });
    dodanychZZasiewu++;
  }

  // --- TV_Mecze (kontekst „najbliższe mecze” przy braku transmisji) ---
  // pub — odporny na ukrycie zakładek i na wyłączenie udostępniania.
  let mecze: Mecz[] = [];
  let zrodloMeczy = "arkusz KTS TV · zakładka TV_Mecze · wersja opublikowana (pub)";
  const stary = existsSync(WYJSCIE)
    ? (() => { try { return JSON.parse(readFileSync(WYJSCIE, "utf8")); } catch { return null; } })()
    : null;
  try {
    const me = await pubArkusz(GID_MECZE, "TV_Mecze");
    const meIdx = indeksy(me[0] ?? []);
    const dzis = new Date().toISOString().slice(0, 10);
    for (const w of me.slice(1)) {
      const wez = (k: string) => (w[meIdx[k]] ?? "").trim();
      const data = wez("Data");
      if (!data) continue;
      // tylko mecze z dziś lub przyszłe — archiwum meczowe nie interesuje tv.json
      if (data < dzis) continue;
      if ((wez("Rozegrany") || "").toLowerCase() === "tak") continue;
      mecze.push({
        data,
        godzina: wez("Godzina"),
        liga: wez("Liga"),
        kolejka: wez("Kolejka"),
        gospodarz: wez("Gospodarz"),
        gosc: wez("Gość"),
      });
    }
    mecze.sort((a, b) => (a.data + a.godzina).localeCompare(b.data + b.godzina));
  } catch (e) {
    // chwilowa awaria pub dla tej zakładki — trzymaj ostatni znany stan
    if (stary?.mecze && Array.isArray(stary.mecze)) {
      mecze = stary.mecze as Mecz[];
      zrodloMeczy = "tv.json (ostatni znany stan — zakładka niedostępna)";
    }
    console.warn(`sync_tv: TV_Mecze pominięte (${e instanceof Error ? e.message : e})`);
  }

  // --- TV_Ustawienia: wyłącznie formularz_url (publiczny link do zgłoszeń) ---
  // pub — jak wyżej: odporny na ukrycie i na zamknięcie arkusza.
  let formularz = "https://docs.google.com/forms/d/e/1FAIpQLSf94l-9wYjL3ptLZ4JSxLtIrvUCFKz9LfuGch0Cf0n-IDWy3A/viewform";
  if (stary?.formularz) formularz = String(stary.formularz);
  try {
    const us = await pubArkusz(GID_USTAWIENIA, "TV_Ustawienia");
    const usIdx = indeksy(us[0] ?? []);
    for (const w of us.slice(1)) {
      if ((w[usIdx["Klucz"]] ?? "").trim() === "formularz_url") {
        const v = (w[usIdx["Wartość"]] ?? "").trim();
        if (v) formularz = v;
      }
    }
  } catch (e) {
    console.warn(`sync_tv: TV_Ustawienia pominięte (${e instanceof Error ? e.message : e}) — formularz z ostatniego stanu`);
  }

  // --- montaż tv.json ---
  const json = {
    aktualizacja: new Date().toISOString(),
    zrodlo: "arkusz KTS TV · 3 zakładki (Transmisje/Mecze/Ustawienia) · wersja opublikowana (pub)",
    zrodloMeczy,
    // v1.1: skąd archiwum (jasność dla właściciela; braki k1/k7 jawnie)
    zrodloArchiwum:
      `arkusz (0 wierszy po przetworzeniu) + ZASIEW 7 VOD-ów 1LM 2026/27 ` +
      `(zweryfikowane 13.12 oEmbed+watch: kolejki 2,3,4,5,6,8,10; ` +
      `brak w YT: k1 19.09 KATS Kraków, k7 28.11 Borucin)`,
    formularz,
    transmisje,
    mecze: mecze.slice(0, 5), // najbliższe 5 nierozegranych
    statystyka: {
      transmisji: transmisje.length,
      live: transmisje.filter((t) => t.stan === "LIVE").length,
      wkrotce: transmisje.filter((t) => t.stan === "WKRÓTCE").length,
      archiwum: transmisje.filter((t) => t.stan === "VOD" || t.stan === "ZAKOŃCZONA").length,
    },
  };

  // --- zapis TYLKO przy zmianie (porównanie bez pola aktualizacja) ---
  const istnieje = stary;
  const bezZnacznika = (o: typeof json) => JSON.stringify({ ...o, aktualizacja: "" });
  if (istnieje && bezZnacznika(istnieje) === bezZnacznika(json)) {
    console.log(`tv.json: bez zmian (${transmisje.length} transmisji, ${mecze.length} meczów) — nie zapisuję.`);
    return;
  }
  writeFileSync(WYJSCIE, JSON.stringify(json, null, 2) + "\n");
  console.log(`tv.json: ZAPISANY · transmisje: ${transmisje.length} ` +
    `(LIVE ${json.statystyka.live} · WKRÓTCE ${json.statystyka.wkrotce} · archiwum ${json.statystyka.archiwum}) · mecze: ${mecze.length}` +
    (dodanychZZasiewu > 0 ? ` · zasiew: +${dodanychZZasiewu} z ${ARCHIWUM_ZASIEW.length} (arkusz ${zArkusza.size} wierszy)` : " · zasiew wyczerpany (arkusz przejął)"));
}

main().catch((e) => {
  console.error("sync_tv: AWARIA —", e instanceof Error ? e.message : e);
  process.exit(1); // run czerwienieje; tv.json w repo zostaje ostatni znany stan
});
