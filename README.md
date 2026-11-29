# Mój budżet: instrukcja

Samodzielna aplikacja (PWA) do pilnowania budżetu miesięcznego. Działa w przeglądarce Chrome na telefonie, da się ją zainstalować jak zwykłą aplikację i działa bez internetu. Wszystkie dane zostają w Twoim telefonie, nie ma żadnego serwera ani konta.

## Co jest w paczce

- `index.html`, `app.css`, `app.js`: sama aplikacja
- `parser.js`: odczyt kwoty i miejsca z treści powiadomienia z banku oraz dobór kategorii
- `manifest.webmanifest`, `sw.js`, `icon*.png`, `icon.svg`: to, dzięki czemu strona instaluje się jak aplikacja i działa offline
- `README.md`: ten plik

Ważne: pliki muszą zostać razem, w jednym folderze.

## 1. Gdzie to wrzucić (własny hosting)

Telefon pozwala zainstalować stronę jak aplikację tylko wtedy, gdy jest otwarta przez HTTPS, więc pliki muszą gdzieś leżeć w internecie. To nie robi z niej publicznej aplikacji: wszystko, co wpisujesz (wydatki, cele, limity), zapisuje się wyłącznie w telefonie. Publicznie widać tylko kod strony, a ten nie zawiera żadnych Twoich danych. Możesz też dać repozytorium trudną do odgadnięcia nazwę (np. `budzet-x7k2q`).

### Opcja A: GitHub Pages (darmowe, stały adres)

1. Załóż konto na github.com.
2. Kliknij New repository, nadaj nazwę (np. `budzet-x7k2q`) i zaznacz Public (w darmowym planie Pages wymaga publicznego repozytorium).
3. Wybierz „uploading an existing file” i przeciągnij **same pliki** z rozpakowanego folderu (nie cały folder). Zatwierdź przyciskiem Commit changes.
4. Wejdź w Settings, potem Pages. W polu Branch wybierz `main` i `/ (root)`, kliknij Save.
5. Po minucie lub dwóch adres to `https://TWOJ-LOGIN.github.io/NAZWA-REPOZYTORIUM/`. Otwórz go w Chrome na telefonie.

### Opcja B: Netlify

Wejdź na app.netlify.com/drop i przeciągnij rozpakowany folder. Załóż konto, żeby strona nie zniknęła po krótkim czasie.

### Opcja C: Cloudflare Pages

W panelu Cloudflare: Workers & Pages, potem Create, Pages, Upload assets. Wgraj pliki. Nazwy opcji w panelu czasem się zmieniają.

Nie zadziała: pliki otwierane bezpośrednio z telefonu (`file://`) ani przez `http://` w sieci domowej, bo bez HTTPS przeglądarka nie zainstaluje aplikacji.

## 2. Instalacja na telefonie

**Android (Chrome):** otwórz adres, wejdź w menu ⋮ i wybierz **„Zainstaluj aplikację”**. Aplikacja pojawi się na liście aplikacji telefonu, więc zobaczysz ją też w Olauncherze.

Uwaga do Olauncher: opcja **„Dodaj do ekranu głównego”** tworzy tylko skrót, którego Olauncher nie pokaże. Potrzebujesz opcji „Zainstaluj aplikację”. Jeśli Chrome jej nie oferuje, odśwież stronę, odczekaj chwilę i zajrzyj do menu jeszcze raz. W aplikacji, w zakładce Więcej, jest też przycisk instalacji, gdy przeglądarka na to pozwala.

**iPhone (Safari):** Udostępnij, potem „Do ekranu początkowego”. Opcja udostępniania powiadomień (niżej) tam nie działa.

## 3. Przeniesienie danych ze starej strony

1. Na starej stronie kliknij „Eksportuj CSV” (pobierze plik `budzet.csv`).
2. W nowej aplikacji: Więcej, Kopia zapasowa, „Wczytaj plik” i wskaż ten plik.

Powtórzony import niczego nie dubluje. CSV zawiera same wpisy, więc limity i cele wpisz od nowa (Więcej).

## 4. Wykresy

W zakładce **Wykresy** jest wykres liniowy wydatków dzień po dniu:

- czarna linia to wszystkie wydatki danego dnia, kolorowe linie to wybrane kategorie (kafelki nad wykresem włączają i wyłączają kategorie),
- przełącznik „Narastająco” pokazuje sumę od początku miesiąca razem z limitem, a kafelek „Poprzedni miesiąc” nakłada na wykres linię z poprzedniego miesiąca,
- dotknięcie wykresu pokazuje, ile wydałeś tego dnia i na co,
- pod wykresem aplikacja podaje najdroższy dzień, średnią dzienną i kategorię, na którą idzie najwięcej,
- osobny wykres słupkowy pokazuje, które dni tygodnia są średnio najdroższe.

Pozycja „Odkładane” nie liczy się do wykresów, bo to przelew na oszczędności, a nie wydatek.

## 5. Płatności z powiadomień

### Co działa już teraz

- **Wklejanie:** zakładka Auto, wklej treść powiadomienia i kliknij „Sprawdź” (pokazuje, co aplikacja z niego odczytała, nic nie zapisując) albo „Dodaj”.
- **Udostępnianie:** po zainstalowaniu aplikacji możesz udostępnić tekst powiadomienia do aplikacji „Budżet”, jeśli aplikacja banku na to pozwala.
- **Link:** otwarcie adresu `https://TWOJ-ADRES/?t=TREŚĆ-POWIADOMIENIA` od razu przetwarza tekst. To pozwala na półautomat (niżej).

### Jak aplikacja decyduje

- Wyciąga kwotę (ignoruje saldo, „Dostępne środki” itp.) i nazwę miejsca.
- Znane sklepy (wbudowana lista: Żabka, Biedronka, Lidl, Rossmann, McDonald's, apteki, sklepy z ubraniami itd. oraz te, które sama się nauczyła) dopisuje od razu z odpowiednią kategorią i etykietą „auto”.
- Nowe miejsca trafiają do „Do zatwierdzenia”. Wybierasz kategorię raz, a aplikacja zapamiętuje sklep i kolejne płatności tam dopisuje sama. Podobnie uczy się, gdy zmienisz kategorię wpisu „auto”.
- Wpływy (przelew przychodzący, zwrot) są pomijane. Te same powiadomienia w ciągu 90 sekund liczą się raz. Płatności w obcej walucie czekają na wpisanie kwoty w zł.
- Zapamiętane sklepy można przeglądać i usuwać w zakładce Auto.

### Czego aplikacja jeszcze nie robi

Strona internetowa nie może sama, w tle, czytać powiadomień z innych aplikacji, bo Android daje taki dostęp tylko natywnym aplikacjom. Są dwa sposoby:

1. **Półautomat bez programowania:** w MacroDroid albo Tasker ustaw regułę „odebrano powiadomienie z aplikacji banku” z akcją „otwórz adres URL” ustawioną na adres z `?t=` i doklejonym tekstem powiadomienia. Przy każdej płatności otworzy się aplikacja i wpis doda się sam. To trzeba skonfigurować na telefonie i sprawdzić na prawdziwych powiadomieniach.
2. **Pełna automatyzacja w tle:** wymaga małej natywnej aplikacji na Androida, która czyta powiadomienia i przekazuje je do tej aplikacji. To osobny krok, którego jeszcze nie ma.

Parser był testowany na przykładowych tekstach w kilku formatach. Każdy bank pisze trochę inaczej, więc na początek wklej kilka prawdziwych powiadomień w „Sprawdź”. Jeśli coś odczyta źle, da się to poprawić (podeślij treść bez danych osobowych).

## 6. Kopie zapasowe i prywatność

- Dane leżą w pamięci przeglądarki na tym telefonie. Wyczyszczenie danych Chrome (a czasem odinstalowanie aplikacji) je usunie.
- Robiąc kopię (Więcej, „Pobierz kopię (JSON)”) raz na jakiś czas, możesz ją odtworzyć na nowym telefonie przyciskiem „Wczytaj plik”. Aplikacja przypomina o kopii, gdy minął miesiąc.
- Aplikacja prosi przeglądarkę, żeby nie kasowała jej danych samoczynnie przy braku miejsca, ale decyzję podejmuje telefon.

## 7. Aktualizacje

Po podmianie plików na hostingu zmień numer w `sw.js` (linia `const VERSION = 'budzet-v1'`, np. na `budzet-v2`). Nowa wersja pojawi się przy kolejnym uruchomieniu aplikacji (zamknij ją i otwórz drugi raz).

## 8. Co zostało sprawdzone, a co nie

Sprawdzone automatycznie w przeglądarce Chrome (strefa Europe/Warsaw, ekran telefonu, jasny i ciemny motyw): dodawanie, edycja, usuwanie z cofnięciem, zmiana miesięcy (w tym przełom roku), wszystkie wykresy, kalendarz jedzenia, limity, cele, pełny cykl powiadomień (odczyt, uczenie się, duplikaty, wpływy, waluty obce), udostępnianie i link `?t=`, import i eksport CSV oraz JSON, uszkodzone dane, instalowalność i **działanie offline po całkowitym wyłączeniu serwera**.

Niesprawdzone, bo wymaga Twojego telefonu: sama instalacja z Chrome na Androidzie, pojawianie się aplikacji w Olauncherze, udostępnianie tekstu z innych aplikacji oraz prawdziwe powiadomienia Twojego banku.
