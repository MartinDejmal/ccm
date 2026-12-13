# Dokumentace programu CCM

[Návrh nového přehledu vozidla](../navrh/prehled-vozidla.md) popisuje rozložení, funkční zadání a kritéria přejímky.

Tato složka obsahuje dokumentaci chování a datových formátů výsledného programu. Cílové případy použití a CSV specifikace zahrnují i plánované funkce; aktuální stav je v README a provozním návodu.

- [Spuštění prvního MVP](spusteni.md) — externí MariaDB, Docker, účet správce a současný rozsah.
- [Přehled vozidla](prehled.md) — deník, média, graf a nejbližší platba.
- [Moje garáž](moje-garaz.md) — správa vozidel, archivace a vlastní obrázky.
- [Případy použití](pripady-pouziti.md) — sedm hlavních uživatelských scénářů, průběh a očekávané výsledky.
- [Opakované výdaje](opakovane-vydaje.md) — založení, termíny, skutečné platby a ukončení plánů.
- [Analytika](analytika.md) — rozložení nákladů, měsíční spotřeba a histogram.
- [Spotřeba a kvalita historie](spotreba.md) — výpočty, pokrytí období, přerušení a zdrojové hodnoty.
- [CSV import a vrácení dávky](csv-import.md) — náhled, duplicity, potvrzení, konflikty a původ dat.
- [CSV soubory pro import a export](csv-import-export.md) — struktura tankování a ostatních nákladů podle příkladů SpritMonitor.de.

Návrh aplikace a organizace vývoje jsou vedeny odděleně v [cílovém konceptu](../cilovy-koncept.md) a [postupu implementace](../postup-implementace.md).
