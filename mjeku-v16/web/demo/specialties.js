// HospitalFlow One / Mjeku · katalog ilustrues 1.0.0
const specialtiesSQ=[
 {
  "code": "FAM",
  "name": "Mjekësi familjare",
  "h": "Ankesat kryesore dhe ecuria",
  "who": "Mjeku familjar",
  "group": "Kujdesi parësor",
  "dx": [
   "Hipertension",
   "Diabet",
   "Infeksione respiratore",
   "Infeksione urinare",
   "Astmë",
   "Dhimbje muskuloskeletore"
  ],
  "models": [
   "Raport vizite",
   "Recetë",
   "Fletudhëzim",
   "Plan kontrolli",
   "Certifikatë kur autorizohet"
  ],
  "measures": [
   "Tension arterial (mmHg)",
   "Puls (bpm)",
   "Temperaturë (°C)",
   "SpO₂ (%)",
   "Frymëmarrje (/min)",
   "Peshë (kg)",
   "Gjatësi (cm)",
   "BMI (kg/m²)",
   "Glukozë (mmol/L)"
  ]
 },
 {
  "code": "CARD",
  "name": "Kardiologji",
  "h": "Simptomat në pushim dhe gjatë aktivitetit",
  "who": "Kardiologu",
  "group": "Mjekësi interne",
  "dx": [
   "Sëmundje koronare",
   "Hipertension",
   "Fibrilacion atrial",
   "Insuficiencë kardiake",
   "Valvulopati",
   "Kardiomiopati"
  ],
  "models": [
   "Raport EKG",
   "Raport eko",
   "Raport Holter",
   "Raport intervenimi",
   "Plan rehabilitimi"
  ],
  "measures": [
   "Tension (mmHg)",
   "Puls (bpm)",
   "SpO₂ (%)",
   "EF (%)",
   "PR/QRS/QTc (ms)",
   "METs",
   "Peshë (kg)"
  ]
 },
 {
  "code": "NEUR",
  "name": "Neurologji",
  "h": "Fillimi, kohëzgjatja dhe përsëritja e episodeve",
  "who": "Neurologu",
  "group": "Mjekësi interne",
  "dx": [
   "Epilepsi",
   "Insult cerebral",
   "Migrenë",
   "Parkinson",
   "Neuropati",
   "Mielopati",
   "Demencë",
   "Sëmundje neuromuskulare"
  ],
  "models": [
   "Raport neurologjik",
   "Raport EEG",
   "Raport EMG",
   "Raport stroke",
   "Ditar krizash",
   "Plan rehabilitimi"
  ],
  "measures": [
   "GCS",
   "NIHSS",
   "MRC",
   "Reflekset",
   "mRS",
   "EDSS",
   "MoCA/MMSE (kur licencohet)",
   "Pupila (mm)"
  ]
 },
 {
  "code": "PED",
  "name": "Pediatri",
  "h": "Zhvillimi, ushqyerja dhe historia e vaksinimit",
  "who": "Pediatri",
  "group": "Kujdes i fëmijëve",
  "dx": [
   "Infeksione respiratore",
   "Gastroenterit",
   "Alergji",
   "Astmë",
   "Anemi",
   "Çrregullime të rritjes",
   "Sëmundje të lindura"
  ],
  "models": [
   "Kartelë zhvillimore",
   "Raport pediatrik",
   "Kartelë vaksinimi",
   "Recetë pediatrike",
   "Plan kontrolli"
  ],
  "measures": [
   "Peshë (kg)",
   "Gjatësi (cm)",
   "Perimetër koke (cm)",
   "BMI për moshë",
   "Percentile/Z-score sipas moshës dhe seksit",
   "Temperaturë (°C)",
   "Puls (bpm)",
   "SpO₂ (%)",
   "Frymëmarrje (/min)",
   "Gjendje hidrimi"
  ]
 },
 {
  "code": "OBG",
  "name": "Gjinekologji dhe obstetrikë",
  "h": "Historia e ciklit dhe e shtatzënive",
  "who": "Gjinekologu dhe obstetri",
  "group": "Obstetrikë dhe gjinekologji",
  "dx": [
   "Çrregullime menstruale",
   "Endometriozë",
   "Mioma",
   "Infeksione gjinekologjike",
   "Shtatzëni me rrezik",
   "Infertilitet"
  ],
  "models": [
   "Kartelë shtatzënie",
   "Raport ekografie",
   "Raport lindjeje",
   "Raport operativ",
   "Plan pas lindjes"
  ],
  "measures": [
   "Java gestacionale",
   "Data e pritshme e lindjes",
   "Rrahje zemre fetale (bpm)",
   "Biometri fetale (mm)",
   "Tension (mmHg)",
   "Peshë (kg)",
   "CTG",
   "Kontraksione të dokumentuara"
  ]
 },
 {
  "code": "ORTH",
  "name": "Ortopedi dhe traumatologji",
  "h": "Mekanizmi i lëndimit dhe lëvizshmëria",
  "who": "Ortopedi dhe traumatologu",
  "group": "Kirurgji",
  "dx": [
   "Fraktura",
   "Dislokime",
   "Artrozë",
   "Lëndime ligamentare",
   "Deformime",
   "Tendinopati"
  ],
  "models": [
   "Raport frakture",
   "Raport operativ",
   "Plan rehabilitimi",
   "Kontroll i implantit"
  ],
  "measures": [
   "ROM (°)",
   "Dhimbje NRS",
   "Forcë MRC",
   "Gjendje neurovaskulare",
   "Gjatësi gjymtyre (cm)",
   "Stabilitet i nyjës"
  ]
 },
 {
  "code": "DERM",
  "name": "Dermatologji",
  "h": "Ecuria e ndryshimeve të lëkurës dhe ekspozimet",
  "who": "Dermatologu",
  "group": "Mjekësi klinike",
  "dx": [
   "Akne",
   "Dermatit",
   "Psoriazë",
   "Infeksione kutane",
   "Alopeci",
   "Lezione pigmentare",
   "Neoplazi kutane"
  ],
  "models": [
   "Raport dermatologjik",
   "Hartë lezionesh",
   "Raport procedure",
   "Plan fotografik kontrolli"
  ],
  "measures": [
   "Madhësi lezioni (mm)",
   "Lokalizim dhe anësi",
   "BSA (%)",
   "PASI/EASI kur indikohet",
   "Dhimbje/kruarje NRS"
  ]
 },
 {
  "code": "OPH",
  "name": "Oftalmologji",
  "h": "Ndryshimet në shikim për secilin sy",
  "who": "Oftalmologu",
  "group": "Kirurgji dhe diagnostikë",
  "dx": [
   "Glaukomë",
   "Katarakt",
   "Retinopati",
   "Degjenerim makular",
   "Infeksion okular",
   "Çrregullime refraktive"
  ],
  "models": [
   "Raport për secilin sy",
   "Recetë optike",
   "Raport OCT",
   "Raport operativ"
  ],
  "measures": [
   "Mprehtësi vizuale (OD/OS)",
   "Dioptri",
   "IOP (mmHg)",
   "Trashësi korneale (µm)",
   "Trashësi retinale (µm)",
   "Fushë vizuale"
  ]
 },
 {
  "code": "ENT",
  "name": "Otorinolaringologji (ORL)",
  "h": "Ndryshimet e dëgjimit, frymëmarrjes dhe zërit",
  "who": "Otorinolaringologu (ORL)",
  "group": "Kirurgji dhe diagnostikë",
  "dx": [
   "Otit",
   "Sinusit",
   "Rinit",
   "Tonsilit",
   "Humbje dëgjimi",
   "Vertigo",
   "Çrregullime të zërit"
  ],
  "models": [
   "Raport ORL",
   "Audiogram",
   "Raport endoskopie",
   "Raport operativ"
  ],
  "measures": [
   "Prag dëgjimi (dB HL)",
   "Frekuencë (Hz)",
   "Parametra timpanometrikë",
   "Anësi",
   "Shkallë simptomash"
  ]
 },
 {
  "code": "PULM",
  "name": "Pulmologji",
  "h": "Simptomat respiratore dhe ekspozimet",
  "who": "Pulmologu",
  "group": "Mjekësi interne",
  "dx": [
   "Astmë",
   "COPD",
   "Pneumoni",
   "Sëmundje intersticiale",
   "Apne gjumi",
   "Efuzion pleural"
  ],
  "models": [
   "Raport funksioni pulmonar",
   "Raport bronkoskopie",
   "Plan oksigjenoterapie",
   "Plan rehabilitimi"
  ],
  "measures": [
   "SpO₂ (%)",
   "Frymëmarrje (/min)",
   "FEV1 (L)",
   "FVC (L)",
   "FEV1/FVC",
   "PEF (L/min)",
   "DLCO",
   "Gazra arteriale"
  ]
 },
 {
  "code": "GI",
  "name": "Gastroenterologji",
  "h": "Shqetësimet e tretjes dhe lidhja me ushqimin",
  "who": "Gastroenterologu",
  "group": "Mjekësi interne",
  "dx": [
   "GERD",
   "Gastrit",
   "Ulçerë",
   "IBD",
   "Celiaki",
   "Hepatopati",
   "Pankreatit"
  ],
  "models": [
   "Raport endoskopie",
   "Raport hepatologjik",
   "Raport biopsie",
   "Plan ndjekjeje"
  ],
  "measures": [
   "Peshë (kg)",
   "Dhimbje NRS",
   "Stad i fibrozës",
   "Shenja klinike",
   "Madhësi lezioni (mm)"
  ]
 },
 {
  "code": "ENDO",
  "name": "Endokrinologji",
  "h": "Ndryshimet metabolike dhe matjet e mëparshme",
  "who": "Endokrinologu",
  "group": "Mjekësi interne",
  "dx": [
   "Diabet",
   "Hipotiroidizëm",
   "Hipertiroidizëm",
   "Osteoporozë",
   "Çrregullime adrenale",
   "Çrregullime hipofizare"
  ],
  "models": [
   "Raport endokrinologjik",
   "Raport CGM",
   "Plan diabeti",
   "Plan monitorimi"
  ],
  "measures": [
   "Glukozë (mmol/L)",
   "HbA1c (%/mmol/mol)",
   "Peshë (kg)",
   "BMI",
   "CGM time-in-range (%)",
   "T-score kur indikohet"
  ]
 },
 {
  "code": "NEPH",
  "name": "Nefrologji",
  "h": "Historia renale dhe ndryshimet urinare",
  "who": "Nefrologu",
  "group": "Mjekësi interne",
  "dx": [
   "Sëmundje renale kronike",
   "AKI",
   "Glomerulonefrit",
   "Çrregullime elektrolitike",
   "Hipertension renal"
  ],
  "models": [
   "Raport nefrologjik",
   "Regjistër dialize",
   "Plan monitorimi",
   "Raport biopsie"
  ],
  "measures": [
   "Kreatininë (µmol/L)",
   "eGFR (mL/min/1.73m²)",
   "Diurezë (mL)",
   "Peshë para/pas dializës (kg)",
   "Bilanc lëngjesh (mL)",
   "ACR"
  ]
 },
 {
  "code": "UROL",
  "name": "Urologji",
  "h": "Simptomat urinare dhe ndërhyrjet e mëparshme",
  "who": "Urologu",
  "group": "Kirurgji",
  "dx": [
   "Gurë urinarë",
   "BPH",
   "Infeksione urinare komplekse",
   "Inkontinencë",
   "Tumore urologjike",
   "Çrregullime andrologjike"
  ],
  "models": [
   "Raport urologjik",
   "Raport endoskopie",
   "Plan procedure",
   "Raport operativ"
  ],
  "measures": [
   "IPSS kur licencohet",
   "Volum prostate (mL)",
   "Urinë reziduale (mL)",
   "Fluks urinar (mL/s)",
   "PSA (ng/mL)"
  ]
 },
 {
  "code": "RHEUM",
  "name": "Reumatologji",
  "h": "Artikulacionet e prekura dhe ngurtësia",
  "who": "Reumatologu",
  "group": "Mjekësi interne",
  "dx": [
   "Artrit reumatoid",
   "Lupus",
   "Spondiloartrit",
   "Përdhes",
   "Vaskulit",
   "Sklerodermi"
  ],
  "models": [
   "Raport reumatologjik",
   "Raport aktiviteti",
   "Plan terapie",
   "Raport procedure"
  ],
  "measures": [
   "Nyje të dhimbshme",
   "Nyje të ënjtura",
   "DAS28",
   "Dhimbje NRS",
   "ROM (°)",
   "Shkallë funksionale"
  ]
 },
 {
  "code": "HEM",
  "name": "Hematologji",
  "h": "Gjakderdhjet dhe historia e transfuzioneve",
  "who": "Hematologu",
  "group": "Mjekësi interne",
  "dx": [
   "Anemi",
   "Trombocitopeni",
   "Trombozë",
   "Hemofili",
   "Leukemi",
   "Limfomë",
   "Mielomë"
  ],
  "models": [
   "Raport hematologjik",
   "Raport palce",
   "Plan trajtimi",
   "Raport transfuzioni"
  ],
  "measures": [
   "Hb (g/L)",
   "Leukocite (10⁹/L)",
   "Trombocite (10⁹/L)",
   "INR",
   "Ferritinë",
   "Retikulocite"
  ]
 },
 {
  "code": "ONC",
  "name": "Onkologji",
  "h": "Historia e sëmundjes dhe trajtimet e mëparshme",
  "who": "Onkologu",
  "group": "Mjekësi interne",
  "dx": [
   "Tumore solide",
   "Sëmundje metastatike",
   "Komplikime të trajtimit",
   "Rikthime tumorale"
  ],
  "models": [
   "Raport stadifikimi",
   "Plan konsiliumi",
   "Raport cikli",
   "Raport përgjigjeje"
  ],
  "measures": [
   "TNM sipas tumorit",
   "ECOG",
   "Peshë (kg)",
   "BSA (m²)",
   "Toksiciteti CTCAE",
   "Madhësi lezioni (mm)"
  ]
 },
 {
  "code": "ID",
  "name": "Infektologji",
  "h": "Ecuria e simptomave, kontaktet dhe udhëtimet",
  "who": "Infektologu",
  "group": "Mjekësi interne",
  "dx": [
   "Infeksione bakteriale",
   "Infeksione virale",
   "Hepatit viral",
   "HIV",
   "Infeksione fungale",
   "Sepsë"
  ],
  "models": [
   "Raport infektologjik",
   "Raport antibiogrami i shqyrtuar",
   "Plan izolimi",
   "Plan monitorimi"
  ],
  "measures": [
   "Temperaturë (°C)",
   "CRP",
   "Leukocite",
   "Prokalcitoninë",
   "Ngarkesë virale",
   "Shenja vitale"
  ]
 },
 {
  "code": "PSY",
  "name": "Psikiatri",
  "h": "Gjendja emocionale, gjumi dhe funksionimi",
  "who": "Psikiatri",
  "group": "Shëndet mendor",
  "dx": [
   "Depresion",
   "Ankth",
   "Çrregullim bipolar",
   "Psikozë",
   "Çrregullime të varësisë",
   "Çrregullime të gjumit"
  ],
  "models": [
   "Raport psikiatrik",
   "Plan sigurie klinik",
   "Plan terapie",
   "Raport krize"
  ],
  "measures": [
   "PHQ-9",
   "GAD-7",
   "Shkallë të tjera të validuara",
   "Peshë (kg)",
   "Parametra metabolikë",
   "Status mendor"
  ]
 },
 {
  "code": "GSURG",
  "name": "Kirurgji e përgjithshme",
  "h": "Historia kirurgjikale dhe indikacioni",
  "who": "Kirurgu i përgjithshëm",
  "group": "Kirurgji",
  "dx": [
   "Hernie",
   "Apendicit",
   "Sëmundje biliare",
   "Abscese",
   "Patologji abdominale"
  ],
  "models": [
   "Checklist kirurgjikal",
   "Raport operativ",
   "Raport plage",
   "Plan postoperativ"
  ],
  "measures": [
   "Dhimbje NRS",
   "Temperaturë (°C)",
   "Gjendje plage",
   "Drenazh (mL)",
   "Bilanc lëngjesh"
  ]
 },
 {
  "code": "NSURG",
  "name": "Neurokirurgji",
  "h": "Ecuria neurologjike dhe operacionet e kaluara",
  "who": "Neurokirurgu",
  "group": "Kirurgji",
  "dx": [
   "Tumore të SNQ",
   "Hemoragji intrakraniale",
   "Hidrocefali",
   "Hernie diskale",
   "Trauma kraniale/spinale"
  ],
  "models": [
   "Raport neurokirurgjikal",
   "Raport operativ",
   "Plan monitorimi neurologjik"
  ],
  "measures": [
   "GCS",
   "MRC",
   "Pupila (mm)",
   "ICP (mmHg kur monitorohet)",
   "Dhimbje NRS",
   "Deficit neurologjik"
  ]
 },
 {
  "code": "CSURG",
  "name": "Kardiokirurgji",
  "h": "Historia kardiake dhe ndërhyrjet e mëparshme",
  "who": "Kardiokirurgu",
  "group": "Kirurgji",
  "dx": [
   "Sëmundje koronare",
   "Sëmundje valvulare",
   "Patologji aorte",
   "Defekte strukturore"
  ],
  "models": [
   "Raport operativ",
   "Raport implantimi",
   "Plan intensiv",
   "Plan rehabilitimi"
  ],
  "measures": [
   "EF (%)",
   "Presion (mmHg)",
   "Puls (bpm)",
   "Drenazh (mL)",
   "Parametra hemodinamikë"
  ]
 },
 {
  "code": "VSURG",
  "name": "Kirurgji vaskulare",
  "h": "Simptomat gjatë ecjes dhe historia vaskulare",
  "who": "Kirurgu vaskular",
  "group": "Kirurgji",
  "dx": [
   "Sëmundje arteriale periferike",
   "Aneurizëm",
   "Insuficiencë venoze",
   "Ishemi gjymtyrësh",
   "Variçe"
  ],
  "models": [
   "Raport vaskular",
   "Raport Doppler",
   "Raport intervenimi",
   "Plan plage"
  ],
  "measures": [
   "ABI",
   "Diametër ene (mm)",
   "Shpejtësi Doppler (cm/s)",
   "Perfuzion",
   "Madhësi plage (cm)"
  ]
 },
 {
  "code": "TSURG",
  "name": "Kirurgji torakale",
  "h": "Historia torakale dhe respiratore",
  "who": "Kirurgu torakal",
  "group": "Kirurgji",
  "dx": [
   "Tumore pulmonare",
   "Pneumotoraks",
   "Sëmundje pleurale",
   "Patologji mediastinale"
  ],
  "models": [
   "Raport torakal",
   "Raport operativ",
   "Raport drenazhi",
   "Plan kontrolli"
  ],
  "measures": [
   "SpO₂ (%)",
   "FEV1",
   "FVC",
   "Drenazh torakal (mL)",
   "Dhimbje NRS"
  ]
 },
 {
  "code": "PSURG",
  "name": "Kirurgji plastike dhe rekonstruktive",
  "h": "Dëmtimi fillestar dhe rindërtimet e mëparshme",
  "who": "Kirurgu plastik dhe rekonstruktiv",
  "group": "Kirurgji",
  "dx": [
   "Djegie",
   "Defekte të indeve",
   "Cikatrice",
   "Deformime",
   "Dëmtime traumatike"
  ],
  "models": [
   "Raport rekonstruksioni",
   "Raport djegieje",
   "Raport operativ",
   "Plan kontrolli plage"
  ],
  "measures": [
   "Sipërfaqe djegieje TBSA (%)",
   "Madhësi plage (cm)",
   "Thellësi plage",
   "Perfuzion",
   "Dhimbje NRS"
  ]
 },
 {
  "code": "ANES",
  "name": "Anesteziologji",
  "h": "Anestezitë e mëparshme dhe reagimet e raportuara",
  "who": "Anesteziologu",
  "group": "Shërbime perioperative",
  "dx": [
   "Rrezik perioperator",
   "Dhimbje akute",
   "Komplikime anestetike"
  ],
  "models": [
   "Raport paraanestetik",
   "Grafik anestezie",
   "Raport zgjimi",
   "Plan analgjezie"
  ],
  "measures": [
   "ASA",
   "Mallampati",
   "EKG",
   "Tension (mmHg)",
   "SpO₂ (%)",
   "EtCO₂ (mmHg)",
   "Temperaturë (°C)",
   "Aldrete"
  ]
 },
 {
  "code": "ICU",
  "name": "Mjekësi intensive",
  "h": "Gjendja para pranimit dhe ecuria",
  "who": "Mjeku intensivist",
  "group": "Kujdes intensiv",
  "dx": [
   "Insuficiencë respiratore",
   "Shok",
   "Sepsë",
   "Dështim multiorganik",
   "Komplikime postoperatore"
  ],
  "models": [
   "Raport ICU",
   "Grafik parametrash",
   "Plan ditor",
   "Raport transferimi"
  ],
  "measures": [
   "SOFA",
   "GCS",
   "RASS",
   "MAP (mmHg)",
   "Laktat",
   "Diurezë (mL/h)",
   "SpO₂",
   "Parametra ventilatori"
  ]
 },
 {
  "code": "EMERG",
  "name": "Mjekësi emergjente",
  "h": "Ngjarja, koha e fillimit dhe ndihma paraprake",
  "who": "Mjeku i emergjencës",
  "group": "Emergjencë",
  "dx": [
   "Trauma",
   "Dhimbje gjoksi",
   "Dispne akute",
   "Çrregullim vetëdijeje",
   "Hemorragji",
   "Infeksione të rënda"
  ],
  "models": [
   "Raport emergjence",
   "Raport reanimimi",
   "Raport trauma",
   "Fletë transferimi"
  ],
  "measures": [
   "Parametra vitalë",
   "GCS",
   "Dhimbje NRS",
   "Koha e simptomave",
   "Niveli i triazhit sipas sistemit"
  ]
 },
 {
  "code": "RAD",
  "name": "Radiologji",
  "h": "Indikacioni dhe ekzaminimet krahasuese",
  "who": "Radiologu",
  "group": "Diagnostikë",
  "dx": [
   "Patologji sipas organit",
   "Trauma",
   "Tumore",
   "Sëmundje inflamatore"
  ],
  "models": [
   "Raport i strukturuar",
   "Raport krahasues",
   "Raport incidenti",
   "Njoftim kritik me konfirmim"
  ],
  "measures": [
   "Madhësi lezioni (mm)",
   "Densitet CT (HU)",
   "ADC sipas MRI",
   "Anësi",
   "Klasifikim i validuar sipas modalitetit"
  ]
 },
 {
  "code": "PATH",
  "name": "Patologji",
  "h": "Të dhënat klinike dhe origjina e mostrës",
  "who": "Patologu",
  "group": "Diagnostikë laboratorike",
  "dx": [
   "Neoplazi",
   "Lezione inflamatore",
   "Patologji të organeve"
  ],
  "models": [
   "Raport histopatologjik",
   "Raport citologjik",
   "Raport biomarkerësh",
   "Addendum"
  ],
  "measures": [
   "Madhësi tumori (mm)",
   "Margjina (mm)",
   "Gradë",
   "pTNM",
   "Biomarker i dokumentuar"
  ]
 },
 {
  "code": "MICRO",
  "name": "Mikrobiologji",
  "h": "Burimi i mostrës dhe historia e trajtimit",
  "who": "Mjeku mikrobiolog",
  "group": "Diagnostikë laboratorike",
  "dx": [
   "Infeksione bakteriale",
   "Virale",
   "Fungale",
   "Parazitare"
  ],
  "models": [
   "Raport mikrobiologjik",
   "Raport antibiogrami",
   "Raport kritik",
   "Raport QC"
  ],
  "measures": [
   "Identifikim mikroorganizmi",
   "MIC (njësi sipas metodës)",
   "Kategoria S/I/R sipas standardit",
   "Kontroll cilësie"
  ]
 },
 {
  "code": "BIOCHEM",
  "name": "Biokimi klinike",
  "h": "Indikacioni dhe rrethanat e marrjes së mostrës",
  "who": "Mjeku specialist i biokimisë klinike",
  "group": "Diagnostikë laboratorike",
  "dx": [
   "Çrregullime metabolike",
   "Elektrolitike",
   "Renale",
   "Hepatike",
   "Hormonale"
  ],
  "models": [
   "Raport laboratorik",
   "Raport QC",
   "Njoftim kritik",
   "Raport korrigjimi"
  ],
  "measures": [
   "Rezultat me njësi",
   "Interval referent i metodës",
   "Flamur kritik",
   "Kontroll QC",
   "Indekse të mostrës"
  ]
 },
 {
  "code": "PMR",
  "name": "Fiziatri dhe rehabilitim",
  "h": "Funksionimi para dëmtimit dhe kufizimet aktuale",
  "who": "Fiziatri",
  "group": "Rehabilitim",
  "dx": [
   "Pasoja insulti",
   "Trauma",
   "Sëmundje muskuloskeletore",
   "Dhimbje kronike",
   "Dëmtime nervore"
  ],
  "models": [
   "Plan rehabilitimi",
   "Raport funksional",
   "Raport progresi",
   "Raport kontrolli"
  ],
  "measures": [
   "ROM (°)",
   "Forcë MRC",
   "NRS",
   "Barthel",
   "Test ecjeje",
   "Ekuilibër",
   "Shkallë spasticiteti"
  ]
 },
 {
  "code": "NEO",
  "name": "Neonatologji",
  "h": "Historia e shtatzënisë dhe e lindjes",
  "who": "Neonatologu",
  "group": "Kujdes neonatal",
  "dx": [
   "Prematuritet",
   "Ikter",
   "Çrregullime respiratore",
   "Hipoglikemi",
   "Infeksione neonatale"
  ],
  "models": [
   "Kartelë neonatale",
   "Grafik NICU",
   "Raport daljeje",
   "Plan zhvillimor"
  ],
  "measures": [
   "APGAR",
   "Moshë gestacionale",
   "Peshë (g)",
   "Temperaturë (°C)",
   "Glukozë",
   "Bilirubinë",
   "SpO₂ (%)",
   "Diurezë"
  ]
 },
 {
  "code": "ALLERG",
  "name": "Alergologji dhe imunologji",
  "h": "Ekspozimi, reagimi dhe koha e shfaqjes",
  "who": "Alergologu dhe imunologu",
  "group": "Mjekësi interne",
  "dx": [
   "Rinit alergjik",
   "Astmë alergjike",
   "Urtikarie",
   "Anafilaksi",
   "Alergji ushqimore",
   "Imunodeficiencë"
  ],
  "models": [
   "Raport alergjie",
   "Raport testesh",
   "Plan parandalimi",
   "Raport imunoterapie"
  ],
  "measures": [
   "Madhësi reaksioni kutan (mm)",
   "IgE (njësi laboratorike)",
   "SpO₂",
   "FEV1",
   "Shkallë simptomash"
  ]
 },
 {
  "code": "GERI",
  "name": "Geriatri",
  "h": "Pavarësia, kujtesa dhe historia e rrëzimeve",
  "who": "Geriatri",
  "group": "Kujdes i të moshuarve",
  "dx": [
   "Sëmundje kronike të shumëfishta",
   "Demencë",
   "Frailty",
   "Çrregullime mobiliteti",
   "Delir"
  ],
  "models": [
   "Raport geriatrik",
   "Plan funksional",
   "Plan kujdesi",
   "Raport barnash"
  ],
  "measures": [
   "Barthel",
   "ADL/IADL",
   "Shkallë frailty",
   "Test ecjeje",
   "Peshë (kg)",
   "Tension ortostatik"
  ]
 },
 {
  "code": "EPI",
  "name": "Epidemiologji dhe shëndet publik",
  "h": "Ekspozimi, kontaktet dhe periudha e vrojtimit",
  "who": "Epidemiologu dhe mjeku i shëndetit publik",
  "group": "Shëndet publik",
  "dx": [
   "Sëmundje ngjitëse",
   "Shpërthime",
   "Rreziqe shëndeti publik"
  ],
  "models": [
   "Raport survejance",
   "Raport shpërthimi",
   "Raport vaksinimi",
   "Plan parandalimi"
  ],
  "measures": [
   "Incidencë",
   "Prevalencë",
   "Mbulim vaksinimi (%)",
   "Numër rastesh të agreguara",
   "Periudhë/territor"
  ]
 },
 {
  "code": "OCC",
  "name": "Mjekësi e punës",
  "h": "Profesioni dhe ekspozimet në punë",
  "who": "Mjeku i mjekësisë së punës",
  "group": "Kujdes profesional",
  "dx": [
   "Sëmundje profesionale",
   "Humbje dëgjimi",
   "Ekspozim respirator",
   "Lëndime muskuloskeletore"
  ],
  "models": [
   "Raport aftësie",
   "Raport ekspozimi",
   "Rekomandime konfidenciale"
  ],
  "measures": [
   "Tension",
   "Spirometri",
   "Prag dëgjimi",
   "Mprehtësi vizuale",
   "Vlerësim funksional"
  ]
 },
 {
  "code": "SPORT",
  "name": "Mjekësi sportive",
  "h": "Ngarkesa stërvitore dhe lëndimet e kaluara",
  "who": "Mjeku i mjekësisë sportive",
  "group": "Kujdes sportiv",
  "dx": [
   "Lëndime sportive",
   "Tendinopati",
   "Tronditje cerebrale",
   "Çrregullime nga ngarkesa"
  ],
  "models": [
   "Raport sportiv",
   "Plan rikthimi",
   "Raport progresi"
  ],
  "measures": [
   "ROM",
   "Forcë",
   "Dhimbje NRS",
   "Puls",
   "Kapacitet funksional",
   "Shkallë funksionale"
  ]
 },
 {
  "code": "PALL",
  "name": "Kujdes paliativ",
  "h": "Simptomat, synimet dhe preferencat e pacientit",
  "who": "Mjeku i kujdesit paliativ",
  "group": "Kujdes mbështetës",
  "dx": [
   "Sëmundje të avancuara",
   "Dhimbje",
   "Dispne",
   "Nauze",
   "Simptoma të rënda kronike"
  ],
  "models": [
   "Plan paliativ",
   "Raport simptomash",
   "Plan i koordinimit",
   "Dokumentim i preferencave"
  ],
  "measures": [
   "NRS",
   "ESAS kur përdoret",
   "PPS/ECOG",
   "Simptoma sipas pacientit"
  ]
 },
 {
  "code": "NUC",
  "name": "Mjekësi nukleare",
  "h": "Indikacioni dhe ekzaminimet e mëparshme",
  "who": "Mjeku i mjekësisë nukleare",
  "group": "Diagnostikë dhe terapi",
  "dx": [
   "Tumore",
   "Patologji tiroide",
   "Sëmundje kockore",
   "Vlerësim funksional organesh"
  ],
  "models": [
   "Raport nuklear",
   "Raport terapie",
   "Dokumentim dozimetrie"
  ],
  "measures": [
   "Aktivitet radiofarmaceutik (MBq)",
   "SUV sipas protokollit",
   "Parametra të dozës",
   "Koha e ekzaminimit"
  ]
 },
 {
  "code": "RADONC",
  "name": "Radioonkologji",
  "h": "Historia onkologjike dhe rrezatimi i mëparshëm",
  "who": "Radioonkologu",
  "group": "Onkologji",
  "dx": [
   "Tumore malinje",
   "Metastaza",
   "Simptoma me indikacion paliativ"
  ],
  "models": [
   "Raport planifikimi",
   "Raport seance",
   "Raport ndërprerjeje",
   "Raport përfundimtar"
  ],
  "measures": [
   "Dozë (Gy)",
   "Fraksione",
   "Parametra të planit",
   "ECOG",
   "Toksicitet CTCAE"
  ]
 },
 {
  "code": "GEN",
  "name": "Gjenetikë klinike",
  "h": "Historia familjare dhe testet e kaluara",
  "who": "Gjenetisti klinik",
  "group": "Diagnostikë dhe këshillim",
  "dx": [
   "Sindroma gjenetike",
   "Sëmundje monogjenike",
   "Predispozita tumorale",
   "Çrregullime kongjenitale"
  ],
  "models": [
   "Raport gjenetik",
   "Pedigree",
   "Plan ndjekjeje",
   "Raport këshillimi"
  ],
  "measures": [
   "Gjetje fenotipike",
   "Variant dhe klasifikim",
   "Historik familjar",
   "Pëlqim i dokumentuar"
  ]
 },
 {
  "code": "FORENSIC",
  "name": "Mjekësi ligjore",
  "h": "Rrethanat e dokumentuara dhe burimet e informacionit",
  "who": "Mjeku i mjekësisë ligjore",
  "group": "Mjekësi ligjore",
  "dx": [
   "Dëmtime",
   "Vdekje për hetim",
   "Çështje mjekoligjore"
  ],
  "models": [
   "Raport ekspertize",
   "Raport autopsie",
   "Inventar prove",
   "Gjurmë auditimi"
  ],
  "measures": [
   "Madhësi dëmtimi (cm)",
   "Vendndodhje/anësi",
   "Koha e dokumentimit",
   "Identifikim i mostrës"
  ]
 },
 {
  "code": "DENT",
  "name": "Stomatologji e përgjithshme",
  "h": "Ankesat dentare, lokalizimi dhe trajtimet paraprake",
  "who": "Stomatologu i përgjithshëm",
  "group": "Stomatologji",
  "dx": [
   "Karies",
   "Gingivit",
   "Dhimbje dentare",
   "Infeksione odontogjene",
   "Fraktura dentare"
  ],
  "models": [
   "Odontogram",
   "Raport dentar",
   "Plan trajtimi",
   "Recetë",
   "Raport procedure"
  ],
  "measures": [
   "Numër dhëmbi FDI",
   "Sipërfaqe dentare",
   "DMFT",
   "Thellësi xhepi (mm)",
   "Dhimbje NRS"
  ]
 },
 {
  "code": "ENDO_DENT",
  "name": "Endodonci",
  "h": "Dhimbja, ndjeshmëria dhe historia e dhëmbit",
  "who": "Endodonti",
  "group": "Stomatologji",
  "dx": [
   "Pulpit",
   "Nekrozë pulpare",
   "Periodontit apikal",
   "Infeksion endodontik"
  ],
  "models": [
   "Raport endodontik",
   "Regjistër kanalesh",
   "Raport materialesh",
   "Plan kontrolli"
  ],
  "measures": [
   "Dhëmbi FDI",
   "Numër kanalesh",
   "Gjatësi pune (mm)",
   "Dhimbje NRS",
   "Gjetje periapikale"
  ]
 },
 {
  "code": "ORTHO_DENT",
  "name": "Ortodonci",
  "h": "Historia e kafshimit dhe aparatet e përdorura",
  "who": "Ortodonti",
  "group": "Stomatologji",
  "dx": [
   "Malokluzion",
   "Grumbullim dentar",
   "Hapësira dentare",
   "Anomali dentofaciale"
  ],
  "models": [
   "Plan ortodontik",
   "Raport progresi",
   "Raport skanimi",
   "Plan retencioni"
  ],
  "measures": [
   "Overjet (mm)",
   "Overbite (mm/%)",
   "Devijim i vijës së mesit (mm)",
   "Parametra cefalometrikë",
   "Dhëmbi FDI"
  ]
 },
 {
  "code": "PERIO",
  "name": "Periodontologji",
  "h": "Gjakderdhja gingivale dhe higjiena orale",
  "who": "Periodontologu",
  "group": "Stomatologji",
  "dx": [
   "Gingivit",
   "Periodontit",
   "Mucosit peri-implantar",
   "Peri-implantit"
  ],
  "models": [
   "Raport periodontal",
   "Hartë xhepash",
   "Plan mirëmbajtjeje",
   "Raport procedure"
  ],
  "measures": [
   "Thellësi xhepi (mm)",
   "CAL (mm)",
   "BOP (%)",
   "Recesion (mm)",
   "Mobilitet dentar",
   "Indeks pllake"
  ]
 },
 {
  "code": "PROSTH",
  "name": "Protetikë dentare",
  "h": "Historia e humbjes së dhëmbëve dhe protezat",
  "who": "Protetiku dentar",
  "group": "Stomatologji",
  "dx": [
   "Mungesë dhëmbësh",
   "Dhëmbë të dëmtuar",
   "Probleme okluzale",
   "Nevojë për rehabilitim"
  ],
  "models": [
   "Urdhër laboratori",
   "Plan protetik",
   "Raport prove",
   "Raport dorëzimi"
  ],
  "measures": [
   "Dhëmbi FDI",
   "Ngjyrë sipas sistemit",
   "Dimension vertikal (mm)",
   "Lloji i materialit",
   "Përshtatje"
  ]
 },
 {
  "code": "ORAL_SURG",
  "name": "Kirurgji orale",
  "h": "Historia e ndërhyrjeve orale dhe shërimi",
  "who": "Kirurgu oral",
  "group": "Stomatologji",
  "dx": [
   "Dhëmbë të impaktuar",
   "Abscese odontogjene",
   "Lezione orale",
   "Mungesë dhëmbësh"
  ],
  "models": [
   "Raport operativ oral",
   "Regjistër implanti",
   "Plan kontrolli",
   "Raport biopsie"
  ],
  "measures": [
   "Dhëmbi FDI",
   "Madhësi lezioni (mm)",
   "Kocka e vlerësuar (mm)",
   "Dhimbje NRS",
   "Gjendja e plagës"
  ]
 },
 {
  "code": "MAXFAC",
  "name": "Kirurgji maksilofaciale",
  "h": "Historia e traumës dhe funksioni i nofullës",
  "who": "Kirurgu maksilofacial",
  "group": "Kirurgji stomatologjike/mjekësore",
  "dx": [
   "Fraktura të fytyrës",
   "Deformime maksilofaciale",
   "Tumore dhe kiste",
   "Infeksione komplekse"
  ],
  "models": [
   "Raport maksilofacial",
   "Raport operativ",
   "Plan rekonstruksioni"
  ],
  "measures": [
   "Hapje goje (mm)",
   "Dhimbje NRS",
   "Okluzion",
   "Madhësi lezioni (mm)",
   "Simetri"
  ]
 },
 {
  "code": "PED_DENT",
  "name": "Pedodonci",
  "h": "Historia dentare e fëmijës dhe zakonet orale",
  "who": "Pedodonti",
  "group": "Stomatologji",
  "dx": [
   "Karies i hershëm",
   "Trauma dentare",
   "Çrregullime të eruptimit",
   "Probleme të higjienës"
  ],
  "models": [
   "Kartelë dentare e fëmijës",
   "Plan parandalimi",
   "Raport traume",
   "Plan kontrolli"
  ],
  "measures": [
   "Moshë",
   "Dhëmbi FDI",
   "dmft/DMFT",
   "Rrezik kariesi",
   "Dhimbje sipas moshës"
  ]
 },
 {
  "code": "ORAL_MED",
  "name": "Mjekësi orale",
  "h": "Ecuria e lezionit dhe irrituesit lokalë",
  "who": "Specialisti i mjekësisë orale",
  "group": "Stomatologji",
  "dx": [
   "Lezione mukoze",
   "Afte",
   "Kandidiazë",
   "Lichen planus oral",
   "Xerostomi",
   "Manifestime orale sistemike"
  ],
  "models": [
   "Raport i mukozës orale",
   "Raport lezioni",
   "Plan ndjekjeje",
   "Referim"
  ],
  "measures": [
   "Madhësi lezioni (mm)",
   "Vendndodhje",
   "Pamje",
   "Dhimbje NRS",
   "Vlerësim i pështymës"
  ]
 }
];
