# Kontynuacja pracy na innym komputerze

## 1. Przygotowanie (jednorazowo)

Potrzebne: **git**, **Python 3**, **GitHub CLI (`gh`)** i **Claude Code**.

- Linux (Arch/CachyOS): `sudo pacman -S git python github-cli`
- Debian/Ubuntu: `sudo apt install git python3 gh`
- Windows: zainstaluj Git for Windows, Python 3 (zaznacz „Add to PATH”) i GitHub CLI ze stron producentów.

Zaloguj się do GitHuba (to samo konto, `pictureworkshop`):

```
gh auth login
gh auth setup-git
```

## 2. Pobranie repozytorium

```
git clone https://github.com/pictureworkshop/RPG-Game.git
cd RPG-Game
```

## 3. Polecenie dla Claude Code

Otwórz folder `RPG-Game` w Claude Code i wklej:

> Kontynuujemy pracę nad grą Kroniki Popiołu. Przeczytaj CLAUDE.md i zastosuj się do zasad. Utwórz .claude/launch.json tak, jak opisano w CLAUDE.md, zrób `git pull`, uruchom grę w podglądzie i sprawdź, czy działa bez błędów w konsoli. Potem czekaj na moje polecenia. Rozmawiamy po polsku.

Claude sam wczyta `CLAUDE.md` (zasady projektu, mapa kodu, historia zmian).

## 4. Codzienna praca na dwóch komputerach

- **Przed rozpoczęciem pracy:** `git pull` (albo poproś Claude: „pobierz najnowsze zmiany z GitHuba”).
- **Po skończeniu:** poproś Claude: „zrób commit i wypchnij na GitHuba” (albo `git add -A && git commit -m "opis" && git push`).
- Nie pracuj na obu komputerach jednocześnie bez wypychania zmian — unikniesz konfliktów.

## 5. Przeniesienie zapisanych postaci (opcjonalnie)

Postacie są w przeglądarce, nie w repozytorium. Instrukcja przeniesienia jest w `CLAUDE.md`,
w sekcji „Zapisy gry między komputerami” — możesz też poprosić Claude, żeby Cię przez to przeprowadził.
