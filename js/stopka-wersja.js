/* js/stopka-wersja.js — 1.38.6: WERSJA STRONY W STOPCE — jeden render
   dla WSZYSTKICH stron. Do 1.38.5 linę rysowało 7 kopii w 6 plikach
   (app.js ×2, gra.js ×2, druzyna.js, galeria.js, inline w archiwum.html
   i tv.html), każda doklejała „· {opis}” na końcu.

   Właściciel 17.12 — dwa wymagania:
   • linia ma być KRÓTKA: „KTS Gliwice 2026 · wersja v1.38.6” — bez opisu;
   • OPIS ZMIAN rozwija KLIK w OSTATNI ZNAK numeru wersji (tu: „6”);
     drugi klik zawija (toggle). aria-expanded nazywa stan, enter/space
     działa natywnie (button type=button).
   1.38.7 (właściciel 17.12: „podświetlanie ostatniego znaku jest
   niepotrzebne — to tylko dla tych, którzy wiedzą, że można weń
   kliknąć”): znak jest NIEODRÓŻNIALNY od zwykłego tekstu — bez
   podkreślenia, kursora i hovera (patrz css/style.css .wersja-znak);
   jedyny sygnał to obrys focus-visible przy nawigacji klawiaturą.

   Render PODMIENIA zawartość #wersja-strony (fallback w HTML: „wersja —”),
   więc żadna stara kopia już linii nie nadpisze — te zostały usunięte.
   Komunikaty „dostępna nowa wersja” (toast) żyją gdzie dotąd — app.js,
   druzyna.js, galeria.js, gra.js, inline archiwum.html; ten plik NIE
   powiela ich — ładuje się tylko po wersję do stopki.

   Pobieranie: wersja.json, cache: no-cache — jak wszystkie kopie dotąd.
   CDN github.io trzyma go do 10 min, więc nowa wersja po deploju
   pojawi się w stopce najpóźniej po tym czasie. */
(function () {
  "use strict";

  function renderuj(w) {
    var el = document.getElementById("wersja-strony");
    if (!el || !w || !w.wersja) return;
    var v = String(w.wersja);
    var opisTekst = (w.opis || "").trim();

    /* wersja całości jako tekst + ostatni znak jako PRZYCISK:
       „wersja v1.38.” + <button>6</button> — wizualnie jedno „v1.38.6”,
       a klikalne jest dokładnie to, o co prosił właściciel. Działa też
       dla dwucyfrowych łatek (v1.38.10 → klik w „0”). */
    el.textContent = "wersja v" + v.slice(0, -1);
    if (!opisTekst) {
      el.insertAdjacentText("beforeend", v.slice(-1));
      return; // bez opisu nie ma czego rozwijać — zwykły tekst
    }

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wersja-znak";
    btn.textContent = v.slice(-1);
    btn.setAttribute("aria-label", "Pokaż opis zmian w wersji v" + v);
    btn.setAttribute("aria-expanded", "false");

    var opis = document.createElement("span");
    opis.className = "wersja-opis";
    opis.hidden = true;
    opis.textContent = opisTekst;

    btn.addEventListener("click", function () {
      var otwarte = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!otwarte));
      btn.setAttribute("aria-label",
        (otwarte ? "Pokaż" : "Ukryj") + " opis zmian w wersji v" + v);
      opis.hidden = otwarte;
    });

    el.appendChild(btn);
    el.appendChild(opis);
  }

  function start() {
    fetch("wersja.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(renderuj)
      .catch(function () { /* sieć — zostaje „wersja —” z HTML */ });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
