INSTRUKCJA TESTOWANIA PACZKI V2 (test-paczki-v2)

Wgraj pliki po kolei w zakładce Biuro -> "Wgraj dokumenty" (możesz przeciągnąć pliki .json albo wkleić ich treść w "Wklej JSON"):

SCENARIUSZ 1 — Ogrodnik (Aliasy z WZ + Eliminacja 9/10 + Diva 10x100 <-> Kołek Fischer + Mostek Embeddingów):
1. Wgraj `01_WZ_Ogrodnik_Stomil_Kolek_Fischer_10x100.json` i wybierz z listy dowolną swoją budowę (np. Dębica / Tuchów).
   -> System zachowa Twój wybór z listy ORAZ zapamięta alias "ściana na Stomilu" dla NIP Ogrodnika.
2. Wgraj `02_FV_Ogrodnik_Stomil_Diva_10x100_Rabat10.json` (bez wyboru budowy — faktura ma opis "STOMIL", brak nr WZ, 9 pozycji z rabatem -10% i 10. pozycję "Diva 10x100").
3. Wejdź w "Budowy i dopasowania" -> wybierz tę budowę -> kliknij "🧠 Rozlicz budowę (V2)":
   - W Kroku 0 zobaczysz pytanie o potwierdzenie aliasu "STOMIL" z gotową podpowiedzią z WZ!
   - Po zatwierdzeniu Warstwa 0 zł zepnie 9/10 pozycji (-10%), a Mózg + Google Search wytypują parę "Diva 10x100 <-> Kołek rozp. Fischer SX 10x100" do 1-kliku w Messengerze!

SCENARIUSZ 2 — CMB (CMR / Potwierdzenie 30 palet pustaków bez WZ + rabat -10%):
4. Wgraj `03_CMR_CMB_30_Palet_Pustakow.json` na tę samą budowę (ma dopisek "TC").
5. Wgraj `04_FV_CMB_Brak_WZ_Rabat_Pustaki.json` (ma wypisany nr WZ "WZT/999/12/2026", którego nie ma w bazie, oraz rabat -10%).
   -> W "Rozlicz budowę (V2)" Krytyk NIE wyrzuci CMR, tylko podepnie go pod 1-klik Moniki!

SCENARIUSZ 3 — Firma Ryszard (Pierścień Kontrahenta: Umowa bez kodu budowy + Faktura):
6. Wgraj `05_Umowa_Firma_Ryszard_Zbrojenie.json` (nie ma kodu budowy!).
7. Wgraj `06_FV_Firma_Ryszard_Zbrojenie_15000.json` na tę samą budowę.
   -> Zwiadowca wyciągnie Umowę po Pierścieniu Kontrahenta (NIP 6851234563) i sprawdzi limit 15 000,00 zł.
   -> (Opcjonalnie zmień w pliku 06 kwotę na 15000.01, aby zobaczyć twardą czerwoną blokadę Krytyka +0,01 zł!)
