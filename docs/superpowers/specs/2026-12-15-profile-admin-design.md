# Profil gracza i edycja państw

## Profil

Kliknięcie nazwy w nagłówku prowadzi do `/profile`. Strona pobiera tylko
wyniki bieżącego konta (`requireUser`). Pokazuje aktualną i najdłuższą serię
oraz historię wygranych od najnowszej: dzień, tryb i numer zwycięskiej próby.
Bez wygranych obie serie wynoszą zero. Interfejs pozostaje anglojęzyczny.

Po poprawnym sprawdzeniu próby przez `/api/game/guess` serwer zapisuje ją
w MongoDB dla zalogowanego gracza. Jeden dokument na konto, warszawski dzień
i tryb. Unikalne państwa liczą się raz, a pierwsza wygrana zamyka wynik.
Zapis jest atomowy; ponowienie żądania nie zwiększa licznika. Przy błędzie
zapisu gracz może ponowić próbę. Goście grają lokalnie, bez importu ich prób.

Seria to kolejne dni z wygraną w co najmniej jednym trybie. Dwie wygrane
jednego dnia to dwa wpisy i jeden dzień serii. Bieżąca seria kończy się
dzisiaj lub wczoraj; po całym opuszczonym dniu spada do zera. Liczymy daty
kalendarzowe Europe/Warsaw, również przy zmianach czasu.

## Panel

Tylko administrator widzi w profilu odnośnik do `/admin`. Strona i każda
akcja zapisu osobno wywołują `requireAdmin()`. Formularze korzystają
z definicji GameConfig, a serwer waliduje dane przed zapisem.

- Państwa: wybór istniejącego rekordu, zmiana nazwy i wartości aktywnych
  atrybutów. Bez zmian identyfikatora, dat publikacji, statusu i obrazów.
- Kolumny: dodawanie, edycja etykiet i opcji, zmiana kolejności i ukrywanie.
  Klucz i typ istniejącej kolumny są stałe. Ukrycie usuwa definicję z gry
  bez kasowania wartości na rekordach. Edycja państwa zachowuje ukryte pola.
- Po zapisie gra i panel odczytują aktualne dane. Błędny formularz pokazuje
  komunikat i nie modyfikuje danych.

## Weryfikacja

Vitest: granice dni i przerwy w serii, dwa tryby, izolacja kont, goście,
powtórzone próby, odmowa dostępu, walidacja pól i zachowanie ukrytych danych.
Osobne commity profilu i panelu po testach, kontroli typów i lintowaniu.
Na koniec produkcyjny build Next.js.
