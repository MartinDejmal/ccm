# Přehled vozidla

V garáži zvolte **Otevřít historii**. Název v kartě přepíná auto a vyčistí filtry. Poslední tachometr vychází z nejnovějšího záznamu s odečtem, včetně výdajů. Při nejasném pořadí ve stejném dni ověřte pořadí tankování v editoru.

## Zápis a historie

Vyberte akci pro konkrétní nádrž nebo **Přidat výdaj**. Na telefonu vyberte **Tankovat** a případně médium, nebo **Výdaj**. Pokud je možných více paliv, zvolte konkrétní druh. Další nádrž přidáte v [garáži](moje-garaz.md).

Deník řadí oba druhy záznamů společně po 25 položkách. Datum v záhlaví obrátí pořadí, datum v řádku otevře podrobnosti. Tužka upravuje, křížek po potvrzení vyřadí záznam. Pozor na související plán uvedený v potvrzení.

Hledání prochází poznámky a české názvy výdajů. Lze přidat obě krajní data, měnu, druh a kategorii nebo palivo. Na mobilu rozbalte **Filtry deníku**. Zrušení filtrů obnoví první stránku se všemi druhy a nejnovějšími záznamy nahoře.

## Proč se hodnoty liší

- Součty deníku zahrnují všechny shody přes stránky, odděleně podle měn.
- Žlutý souhrn zahrnuje celou historii. Náklady obsahují i první nákup a vratky. Množství a vzdálenost pocházejí jen z úplných intervalů. Vzdálenosti souběžných médií se nesčítají.
- Graf má vlastní výběr média a období. Čárkovaná linka je vážený průměr. Pro elektřinu a aditiva jde o dodávky na vzdálenost. **Data a pravidla grafu** otevřou tabulku. [Analytika](analytika.md) převezme rozsah a médium přes odkaz u grafu. **Detail spotřeby** ukáže [intervaly a kvalitu dat](spotreba.md).
- Nejbližší platba ukazuje i starší neuhrazené termíny. Odhad se do nákladů nezapočítá. Úhradu zadejte v [plánech](opakovane-vydaje.md).

## Kontrola přehledu 13. 12. 2026

[Snímek 1536 × 1024](../navrh/prehled-desktop.png) · [Mobilní stránka 390 px](../navrh/prehled-mobil.png). Syntetické údaje, dvě média, smíšený deník a plán. Místo fotografie je výchozí ikona. Vysvětlení souhrnu je rozbalovací, aby na referenční ploše zůstalo vidět pět řádků.

Chromium na šířkách 320, 390, 768, 1024, 1280 a 1536 px prošlo zadáním AdBlue i výdaje, rozbalením řádku, editací, zrušením a potvrzením vyřazení. Stránka ani editor nevyžadovaly vodorovný posun. Ověřen návrat z Analytiky se zachovaným hledáním, otevření tabulky klávesnicí, přepnutí vozidla, odkazy správy a plánů. Simulované odpovědi pokryly prázdnou garáž, archiv, chybu odečtu s opakováním a opožděnou odpověď druhého vozidla.

PHP 8.4 a MariaDB 10.5.28 prošly 77 testy s 1 065 kontrolami. Dva volitelné testy vyžadují původní soukromé CSV a byly přeskočeny. Prošly také Laravel Pint, dva klientské testy a produkční sestavení TypeScript/Vite.
