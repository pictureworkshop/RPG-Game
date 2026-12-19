# Kroniki Popiołu — zasady pracy dla Claude

Przeglądarkowa, izometryczna gra RPG akcji (hack & slash) w duchu Path of Exile 2 / Diablo 4.
Repozytorium: https://github.com/pictureworkshop/RPG-Game (publiczne, gałąź `main`).

## Wizja i wymagania właściciela (obowiązują zawsze)

- **Komunikacja z użytkownikiem po polsku.** Wszystkie teksty w grze, komentarze w kodzie i opisy commitów też po polsku.
- Gra **oryginalna**: żadnych nazw, postaci, grafik ani muzyki z istniejących gier.
- **Rozwój postaci jest najważniejszy**: atrybuty, rangi umiejętności z wariantami, wspólne drzewo pasywne, przedmioty z afiksami i unikaty. Nowe funkcje mają go wzmacniać.
- 5 klas: człowiek wojownik, elf łucznik (z elementami czarów), człowiek czarodziej, człowiek czarodziejka, ork barbarzyńca.
- Widok **izometryczny** + opcjonalny widok z oczu postaci (klawisz ` lub V).
- **Jeden wielki, ciągły świat** — nie dzielić go na osobne mapy czy akty.
- Grafika i dźwięk są **proceduralne** (canvas, WebGL, Web Audio) — nie ma plików graficznych ani dźwiękowych poza `ikona.svg`.

## Stos i uruchamianie

- Czysty JavaScript (moduły ES), **bez budowania, bez npm, bez zależności**. Nie dodawać frameworków ani bundlerów.
- Serwer deweloperski: `python3 serve.py` → http://127.0.0.1:8642 (wysyła nagłówki no-store, więc odświeżenie zawsze ładuje nowy kod).
  Skróty: `./uruchom.sh` (Linux/macOS), `uruchom.bat` (Windows), `python3 serve.py --open`.
- Plik `Kroniki Popiołu.desktop` ma wpisaną ścieżkę z pierwszego komputera — na nowym komputerze trzeba ją poprawić albo używać `uruchom.sh`.
- Do podglądu w Claude Code (panel przeglądarki) utwórz `.claude/launch.json` (folder `.claude/` jest w `.gitignore`):
  ```json
  { "version": "0.0.1", "configurations": [ { "name": "gra", "runtimeExecutable": "python3", "runtimeArgs": ["serve.py"], "port": 8642 } ] }
  ```
- Sprawdzanie składni po zmianie: `node --check js/plik.js` (jeśli jest Node). Brak testów automatycznych — weryfikacja w przeglądarce.

## Mapa kodu (`js/`)

| Plik | Zawartość |
|---|---|
| `main.js` | główna pętla, wejście (mysz/klawiatura), start gry, wyjście do menu |
| `state.js` | globalny stan `G` (gracz, potwory, pociski, UI, kamera), `CHUNK = 16` |
| `world.js` | generowanie świata: biomy, poziomy stref, drogi, osady, budynki, kolizje, cache chunków; miasto w (0,0), mur `TOWN_WALL = 19` |
| `iso.js` | projekcja izometryczna `w2s(x,y) = ((x−y)·32, (x+y)·16)` |
| `render.js` | rysowanie świata w widoku izometrycznym, podgląd postaci w ekwipunku |
| `rig.js` | szkieletowa postać 2.5D (kości liczone w 3D, rzutowane); wygląd zależny od ekwipunku; animacje: idle, walk, dash, attack (slash/wide/overhead/throw/bow/cast/roar…), spin, roll, leap, stun, dead; `setRigView(elev)` dla innych kątów kamery |
| `figures.js` | potwory, dekoracje, budowle (2D proceduralnie), łączenie z `rig.js` |
| `fpv.js` | widok z oczu postaci — własny mini-silnik WebGL1 (teren, drzewa, domy z wnętrzami, światła, sprite'y postaci, broń w dłoniach, celownik) |
| `player.js`, `skillexec.js`, `combat.js`, `stats.js` | ruch, umiejętności, obrażenia, statystyki |
| `monsters.js`, `loot.js`, `items.js` | AI potworów i bossów, łupy, generowanie przedmiotów |
| `passives.js` | wspólne drzewo pasywne (generowane deterministycznie, każda klasa ma swój start) |
| `audio.js` | cały dźwięk i muzyka syntezowane w Web Audio, profile muzyczne krain, ustawienia |
| `weather.js` | pogoda i drobinki zależne od krainy |
| `save.js` | zapis w `localStorage` |
| `data/` | klasy, umiejętności, przedmioty i afiksy, potwory, opisy statystyk |
| `ui/` | `title.js` (animowany ekran powitalny), `menu.js` (wybór/tworzenie postaci), `hud.js`, `panels.js` (postać, ekwipunek, kupiec, skrytka, ustawienia, pomoc), `tree.js` (drzewo pasywne), `map.js` (minimapa, mapa świata) |

Każdy plik zaczyna się komentarzem z opisem — czytaj go przed zmianami.

## Zasady przy zmianach

- Dopasuj się do istniejącego stylu: małe funkcje, komentarze po polsku, 2 spacje wcięcia, średniki, pojedyncze cudzysłowy.
- Nowe teksty interfejsu tylko po polsku, z polskimi znakami.
- Po każdej zmianie widocznej w grze: uruchom serwer, sprawdź w przeglądarce, sprawdź konsolę (brak błędów), sprawdź wydajność przy wielu potworach.
- Przy testach w przeglądarce **nie nadpisuj zapisów użytkownika** — przed testem zablokuj zapis kluczy z postaciami, np. w konsoli:
  `const _s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.includes('chars') || k.includes('stash')) return; return _s.call(this, k, v); };`
- Pomoc przy debugowaniu: w konsoli przeglądarki dostępne jest `window.__G` (stan gry), moduły można importować `await import('/js/…')`.
- Zmiana formatu zapisu wymaga zgodności wstecz (stare postacie muszą się wczytać).
- Commity po polsku, krótki tytuł + opis. Wypychaj na `main` dopiero, gdy użytkownik o to prosi albo potwierdzi.

## Zapisy gry między komputerami

Postacie **nie są w repozytorium** — leżą w `localStorage` przeglądarki pod kluczami:
`kroniki_popiolu_chars_v1` (postacie), `kroniki_popiolu_stash_v1` (skrytka), `kroniki_popiolu_settings_v1` (ustawienia).
Przeniesienie: na starym komputerze w konsoli przeglądarki (na stronie gry)
`copy(JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('kroniki_popiolu')))))`
i wklej wynik do pliku; na nowym:
`Object.entries(JSON.parse(/* wklejony tekst */)).forEach(([k, v]) => localStorage.setItem(k, v))` i odśwież stronę.
Gra musi być otwarta pod tym samym adresem (http://127.0.0.1:8642).

## Co już zrobiono (historia w skrócie)

1. Podstawa gry: 5 klas, świat z 6 krainami (Dolina Świtu, Mroczny Las, Gnijące Mokradła, Pustynia Sethkar, Mroźne Szczyty, Popielne Pustkowia), osady i teleporty, bossowie, przedmioty, drzewo pasywne, kupiec, skrytka.
2. Dźwięk i efekty: muzyka i dźwięki proceduralne, otoczenie, pogoda, światła, krew, snopy nad łupem, ustawienia.
3. Uruchamianie z folderu gry (`uruchom.sh`, `uruchom.bat`, `.desktop`).
4. Poprawki: drzewo pasywne dostępne z każdej klasy, wchodzenie do budynków.
5. Szkieletowe animacje postaci, wygląd zmienia się z ekwipunkiem (pas, zbroja, broń…).
6. Widok z oczu postaci (WebGL), przełączany klawiszem ` lub V; ustawienia czułości myszy, pola widzenia, kołysania.
7. Animowany ekran powitalny z bohaterami przy ognisku.
