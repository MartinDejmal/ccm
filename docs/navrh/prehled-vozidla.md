# CCM · Redesign přehledu vozidla

**Návrh pro implementátora · 12. 12. 2026**
Výchozí stav [fb0e731](https://github.com/MartinDejmal/ccm/tree/fb0e731). Tento dokument popisuje cílové chování. Vizuální předloha má rozměr 1536 × 1024 px. Fotografie, osobní údaje, částky a průběh křivky jsou ilustrativní.

## Účel a rozsah

Po otevření vozidla řidič pozná vybrané auto, vidí poslední odečet, spotřebu a nejbližší závazek. Tankování i výdaj začne zadávat přímo z přehledu. Jediný deník ukazuje pořadí obou druhů událostí. Důraz má kompaktní zobrazení bez ztráty čitelnosti.

Změna zahrnuje společnou navigaci, detail auta a propojení na existující editory. Garáž, Analytika, Plány a import převezmou společnou hlavičku, typografii, tlačítka a stavové zprávy. Zachovat jejich dosavadní funkce. Samostatnou Spotřebu zpřístupnit přes „Detail spotřeby“ v záhlaví grafu. Export CSV, nový účetní model, notifikace a veřejné profily jsou mimo tento návrh.

## Rozložení na počítači

```text
 CCM     Moje garáž     Přehled     Analytika     Plány                Účet ▾
 Moje garáž  /  Vybrané vozidlo
 ┌─────────────────────────────────────────────────┐  ┌─────────────────────┐
 │ Foto   Název auta ▾   Výbava, rok   Tachometr   │  │ Nový záznam         │
 │        SPZ                           a datum    │  │ + podle média       │
 ├─────────────────────────────────────────────────┤  │ + Přidat výdaj      │
 │ Médium    Na 100 km   Vzdálenost   Množství  Kč │  └─────────────────────┘
 │ Nafta                                           │  ┌─────────────────────┐
 │ AdBlue                                          │  │ Filtry deníku       │
 ├─────────────────────────────────────────────────┤  │ Hledání, od – do    │
 │ Vývoj spotřeby      Médium ▾       Období ▾     │  │ Kategorie, měna     │
 │ Spojnicový graf a průměr                        │  │ Použít / Zrušit     │
 ├─────────────────────────────────────────────────┤  ├─────────────────────┤
 │ Deník vozidla         Vše | Tankování | Výdaje  │  │ Nejbližší platba    │
 │ Datum  Stav  Typ  Množství  Na 100  Částka  ✎ × │  │ Všechny plány       │
 │ …                                               │  ├─────────────────────┤
 │ Rozsah a stránkování                            │  │ Správa vozidla      │
 └─────────────────────────────────────────────────┘  └─────────────────────┘
```

- Při šířce 1536 px použít vnější okraje 24 px, mezeru 16 px a sloupce přibližně 1058 a 414 px. Obsah vycentrovat a omezit na 1488 px. Od 1100 px držet pravý sloupec v rozmezí 300–414 px. Sloupce plynou nezávisle, horní hrany zarovnat. Výška bloků se přizpůsobí obsahu.
- Hlavička přes celou šířku, výška přibližně 56 px. Vlevo značka CCM s jednoduchým tachometrem, uprostřed hlavní navigace, vpravo iniciály a jméno s nabídkou odhlášení. Aktivní sekci podtrhnout. Pod hlavičkou drobečková navigace vysoká asi 48 px s odkazem do garáže.
- Karta auta má na referenční šířce fotografii přibližně 272 × 144 px s ořezem na střed, uprostřed název s přepínačem a volitelné údaje. Vpravo svislý oddělovač a výrazný odečet. Zemi na SPZ zobrazit pouze při známém údaji. Nepřebírat soukromá data z předlohy do výchozích hodnot.
- Souhrn médií tvoří jedna světle žlutá tabulka. Oddělit hlavičku a řádky jemnými linkami. Ikona pumpy a kapky doplňuje text. Zvýraznit hodnotu na 100 jednotek a náklady. Jednotku uvést i při kombinaci různých médií.
- Graf na bílé ploše, přibližně 250 px včetně záhlaví. Zelená linka 2 px, body s bílým středem, světlá průhledná výplň, vodorovná mřížka a přerušovaný průměr s hodnotou a jednotkou. Při mezeře přerušit i výplň. Zachovat skutečné body bez vyhlazení tvořícího falešné extrémy.
- Deník má vpravo u titulku přepínač druhu. Hlavičky sloupců a čísla zarovnat podle obsahu, částky doprava. Použít stejně široké číslice. Řádky kolem 40 px s jemným oddělením. Zachovat čtvercovou modrou tužku a červený křížek vedle sebe. Při referenční velikosti a dvou médiích má být vidět alespoň pět řádků bez rolování.
- Vpravo řadit nový záznam, filtry, nejbližší platbu a správu. Hlavní tankování tmavě zeleně, AdBlue světle modře, běžný výdaj bíle se zeleným obrysem. Tlačítka jsou přes šířku panelu, vysoká 44 px. Rozlišit další média názvem. Při větším počtu řádků neomezovat obsah pevnou výškou.

## Vizuální pravidla

Navržené hodnoty vycházejí z mockupu. Při kolizi rozhoduje čitelnost a ovladatelnost.

| Prvek | Hodnota |
|---|---|
| Pozadí stránky, karty, okraj | #F0F6F1, #FFFFFF, #CCDCD2 |
| Hlavička, primární akce, aktivní podtržení | #063F2C, #005438, #93EBC2 |
| Text, vedlejší text | #14251D, #506259 |
| Souhrn médií, oddělovače | #FFF0B8, #E6CF83 |
| Graf a podklad výplně | #087948, stejná barva s krytím 10 % |
| Písmo | Inter nebo systémové bezpatkové, základ 16 px, deník 14–16 px, nadpisy 20–22 px, název auta 28 px |
| Rozestupy | Násobky 4 px, mezi bloky 12–16 px, uvnitř 16–20 px, rádius 10–12 px |

Formátovat podle češtiny, např. 12. 12. 2026, 8,89 l/100 km, 1 234,50 Kč. Zachovat přesnost uložených dat. Při zkrácení umožnit zobrazit plnou hodnotu. Neznámou hodnotu označit pomlčkou a vysvětlit, nulu zobrazit jako nulu.

## Tablet a mobil

Mobilní varianta doplňuje desktopový mockup. Mezi 768 a 1099 px přejít na jeden sloupec, akce vedle sebe pod kartou, filtry nad deníkem v rozbalovacím panelu. Správu a nejbližší platbu umístit do dvou bloků vedle sebe pod deníkem.

Pod 768 px použít pořadí hlavička s nabídkou → kompaktní karta s náhledem vozidla → rychlé akce → souhrn médií → graf → nejbližší platba → filtry a deník → správa. Souhrn převést na řádky podle médií s dvojicemi popisek a hodnota. Deník použije kompaktní rozbalovací řádky. Zachovat přepínač druhů, stav filtrů a přístup k oběma akcím. Na 320 px musí být možné zadat tankování i výdaj bez vodorovného posunu. Dotykové cíle minimálně 44 × 44 px, vstupy alespoň 16 px. Ověřit i dlouhý název, částky a více měn.

## Chování napříč obrazovkami

- Po přihlášení zachovat garáž. „Otevřít historii“ vede na Přehled vybraného auta. Bez auta nabídnout jeho založení. Při změně auta vyčistit předchozí hodnoty, filtry a výběr média. Rozpracovanou změnu nepřepsat bez upozornění.
- Filtry deníku patří pouze deníku a jeho součtům. Označit souhrn médií „Celá historie“ a u grafu uvést jeho období. Částka plánu je vždy odhad. Nevydávat dodávku AdBlue za měřenou spotřebu.
- Po úspěšném zápisu, opravě, vyřazení, importu či vrácení dávky obnovit dotčené panely. Neztrácet pozici a filtry při návratu ke stejnému autu. Zabraňovat dvojímu zápisu i zobrazení opožděné odpovědi jiného auta.
- Načítání zachová prostor pro obsah. Chyba konkrétního panelu má vlastní vysvětlení a možnost opakovat načtení. Rozlišit prázdnou historii, filtr bez shod a nedostatek podkladů pro spotřebu. Archiv označit viditelně a povolit jen čtení s odkazem do garáže.
- Zachovat kontrolu vlastnictví na serveru, soukromí snímků, audit a revize. Použít stávající výpočty a pravidla [Spotřeby](../program/spotreba.md), [Analytiky](../program/analytika.md) a [Plánů](../program/opakovane-vydaje.md).
- Navigace a ovládání musí fungovat klávesnicí, mít viditelný fokus a čitelné názvy včetně ikon. Stav nesdělovat jen barvou. Po zavření editoru vrátit fokus na spouštěč nebo nejbližší řádek. Graf doplnit dostupnou tabulkou. Dodržet kontrast WCAG AA.

## Funkční zadání a pořadí práce

- [#1 Přehled vozidla – karta s technickými údaji a posledním stavem tachometru](https://github.com/MartinDejmal/ccm/issues/1)
- [#2 Moje garáž – více nádrží a médií pro jedno vozidlo](https://github.com/MartinDejmal/ccm/issues/2)
- [#3 Rychlé zadání tankování podle média a samostatné tlačítko výdaje](https://github.com/MartinDejmal/ccm/issues/3)
- [#4 Deník vozidla – společná časová osa tankování a výdajů](https://github.com/MartinDejmal/ccm/issues/4)
- [#5 Filtry deníku – hledání v poznámkách a kategoriích, období a reset](https://github.com/MartinDejmal/ccm/issues/5)
- [#6 Souhrn médií – spotřeba, doložená vzdálenost, množství a náklady](https://github.com/MartinDejmal/ccm/issues/6)
- [#7 Vývoj spotřeby na přehledu – volba období, média a vážený průměr](https://github.com/MartinDejmal/ccm/issues/7)
- [#8 Nejbližší platba a přímé odkazy na správu vybraného vozidla](https://github.com/MartinDejmal/ccm/issues/8)

Začít kartou, správou médií a společným deníkem. Rychlé akce a souhrn závisí na médiích, filtrování na deníku. Graf a kartu platby lze připravovat nezávisle. Nakonec sjednotit navigaci, propojit panely a ověřit celý průchod.

## Přejímka celku

1. Na 1536 × 1024 a 1280 × 800 ověřit dvousloupcový přehled pro auto s naftou, AdBlue, platbou a smíšenou historií. Zkontrolovat hierarchii, zarovnání, hustotu a nezávislé rozsahy dat.
2. Na šířkách 1024, 768, 390 a 320 px ověřit ovládání bez překryvů. Zadat tankování i výdaj, otevřít detail, upravit záznam, zrušit a potvrdit vyřazení. Zkontrolovat návrat do filtrovaného deníku.
3. Porovnat údaje jednoho vozidla s existující Spotřebou, Analytikou a Plány. Ověřit dvě měny, vratku, chybějící měsíc, pouze počáteční odečet a samostatné nabíjení v kWh.
4. Přepnout mezi vozidly během načítání. Ověřit prázdnou garáž, archiv, chybu načtení a zákaz přístupu k cizímu autu.
5. K přejímce implementace přiložit desktopový a mobilní snímek se syntetickými daty a výsledky funkčních kontrol. Odchylky od návrhu popsat.
