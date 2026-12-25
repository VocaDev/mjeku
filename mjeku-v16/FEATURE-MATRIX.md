# Matrica e veçorive

Legjenda: **Punon** = në server, me test. **Demo** = vetëm në `web/demo/` me `localStorage`. **Mungon** = nuk ekziston. **Bllokuar** = kërkon kredenciale ose pajisje.

| Veçoria | Web i lidhur | Demo v16 | Testi |
|---|---|---|---|
| Regjistrim, kyçje, dalje (3 role) | Punon | Demo | `flow`, `ui` |
| Kodi i rikthimit dhe rikthimi me email | Punon (email-i kërkon SMTP) | – | `flow`, `account` |
| Verifikimi i email-it | Punon kur ka SMTP | – | `account` |
| Ndryshimi i fjalëkalimit | Punon | – | `account` |
| Lista dhe mbyllja e sesioneve | Punon | – | `account`, `ui` |
| Historiku i kyçjeve | Punon | – | `account`, `ui` |
| Verifikimi profesional nga operatori | Punon (`npm run verify`) | – | `account`, `flow` |
| Audit log | Punon | – | `account` |
| Migrimet me version | Punon | – | `account` |
| Kërkimi i mjekëve | Punon (listë) | Demo (filtra, hartë) | `flow` |
| Termini: rezervim, konfirmim, anulim | Punon | Demo | `flow` |
| Raporti i vizitës | Punon (tekst) | Demo (53 profile specializimi, PDF me printim) | `flow` |
| Receta me disa artikuj | Punon | Demo | `flow` |
| Oferta e barnatores më të afërt dhe rezervimi atomik | Punon | Demo | `flow` (konkurrencë) |
| Gati dhe dorëzimi | Punon (pa kod) | Demo | `flow` |
| Kodi QR i tërheqjes | Mungon | Demo | – |
| Stoku | Punon (pa seri dhe skadim) | Demo (seri, parashikim) | `flow` |
| Mesazhet | Punon | Demo | `flow` |
| Njoftimet brenda aplikacionit | Punon (rifreskim 15 s) | Demo | `flow` |
| Push në telefon | Mungon | – | Bllokuar: Firebase/APNs |
| Harta e Kosovës | Mungon | Demo (Leaflet, OSM) | – |
| GPS | Punon (koordinatat e profilit) | Demo | – |
| Dosja shëndetësore, alergji, vaksina, matje | Mungon | Demo (Mjeku Smart) | – |
| Kujtesat e terapisë | Mungon | Demo | – |
| Familjarët, kartela emergjente QR | Mungon | – | – |
| Skanimi i barkodit | Mungon | Demo (ZXing) | – |
| Diktimi | Mungon | Demo (SpeechRecognition) | – |
| Lajmet | Mungon | Demo (lidhje te burimet) | – |
| Mjeku Smart (AI) | Mungon | Demo (rregulla lokale) | Bllokuar: ofruesi AI |
| Pagesat, faturat | Mungon | Demo (faturë jofiskale) | – |
| APK debug | – | – | Bllokuar: Android SDK |
| iOS build | – | – | Bllokuar: Mac me Xcode |
