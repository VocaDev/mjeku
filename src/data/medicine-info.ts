// Facts about the demo catalogue's medicines, checked against official documents (see `sourceUrl` of each).
// Rules: a field is filled only when an official document says it for that product; otherwise it stays empty.
// No dosing advice. The Albanian text paraphrases the official indication and storage text.
//
// Official sources used: EMA (Lantus), HALMED, the Croatian medicines agency (Euthyrox, Concor, Aspirin Protect),
// HPRA, the Irish medicines agency (Augmentin, Paracetamol), and the UK leaflets on medicines.org.uk (Ventolin, Ibuprofen,
// Amoxicillin, Omeprazole). No AKPPM (Kosovo) or AKBPM (Albania) page was found online for these.
// Generic entries (Paracetamol, Ibuprofen, Amoksicilinë, Omeprazol) name no manufacturer, storage or leaflet: that
// differs from product to product and the catalogue does not say which one a pharmacy has.
import type { MedicineInfo } from './data-contract';

export const MEDICINE_INFO: Record<string, MedicineInfo> = {
  m1: {
    substances: ['paracetamol 500 mg'],
    purpose:
      'Paracetamoli lehtëson dhimbjen dhe ul temperaturën e lartë. Përdoret për dhimbje të lehta deri në mesatare, si dhimbja e kokës, e dhëmbëve dhe e menstruacioneve, dhe për ethe, ftohje e grip.',
    sourceUrl: 'https://assets.hpra.ie/products/Human/22017/7871bfd4-8dbb-41a3-aa04-117483654ca6.pdf',
  },
  m2: {
    substances: ['ibuprofen 400 mg'],
    purpose:
      'Ibuprofeni lehtëson dhimbjen e lehtë deri mesatare, si dhimbja e kokës, migrena dhe dhimbjet e menstruacioneve, dhe ul ethen. Përdoret edhe për dhimbjen dhe inflamacionin në artrit dhe në lëndimet e indeve të buta.',
    sourceUrl: 'https://www.medicines.org.uk/emc/product/7020/pil',
  },
  m3: {
    substances: ['amoksicilinë 500 mg'],
    purpose:
      'Amoksicilina është antibiotik nga grupi i penicilinave. Përdoret për infeksione të shkaktuara nga bakteret në pjesë të ndryshme të trupit.',
    sourceUrl: 'https://www.medicines.org.uk/emc/product/526/pil',
  },
  m4: {
    substances: ['amoksicilinë', 'acid klavulanik'],
    purpose:
      'Augmentin është antibiotik që vret bakteret që shkaktojnë infeksione, p.sh. të veshit të mesëm dhe të sinuseve, të rrugëve të frymëmarrjes, të rrugëve urinare, të lëkurës dhe të kockave. Nuk vepron kundër infeksioneve nga viruset.',
    sourceUrl: 'https://assets.hpra.ie/products/Human/24446/49501c5b-1143-4944-9662-d82bd5bb883c.pdf',
  },
  m5: {
    substances: ['salbutamol 100 mikrogramë për dozë'],
    manufacturer: 'Glaxo Wellcome UK Limited (GlaxoSmithKline)',
    country: 'Mbretëria e Bashkuar',
    purpose:
      'Ventolin përmban salbutamol, që i mban hapur rrugët e frymëmarrjes. Përdoret për të lehtësuar dhe parandaluar vështirësitë e frymëmarrjes te astma dhe gjendjet e ngjashme.',
    storage:
      'Ruaje nën 30 °C dhe mbroje nga ngrica dhe nga dielli i drejtpërdrejtë. Kanistra është nën presion: mos e ekspozo mbi 50 °C dhe mos e shpo e mos e djeg.',
    leafletUrl: 'https://www.medicines.org.uk/emc/files/pil.850.pdf',
    sourceUrl: 'https://www.medicines.org.uk/emc/files/pil.850.pdf',
  },
  m6: {
    substances: ['levotiroksinë natrium 50 mikrogramë'],
    manufacturer: 'Merck Healthcare KGaA',
    country: 'Gjermani',
    purpose:
      'Euthyrox zëvendëson hormonin e gjëndrës tiroide kur ajo nuk e prodhon mjaftueshëm. Përdoret edhe për gushën beninje dhe për ta parandaluar rikthimin e saj pas operacionit.',
    storage: 'Ruaje jo mbi 25 °C. Mbaji blisterat në kutinë e jashtme, larg dritës.',
    leafletUrl: 'https://www.halmed.hr/upl/lijekovi/PIL/Euthyrox-PIL_6.pdf',
    sourceUrl: 'https://www.halmed.hr/upl/lijekovi/PIL/Euthyrox-PIL_6.pdf',
  },
  m7: {
    substances: ['bisoprolol fumarat 5 mg'],
    manufacturer: 'Merck Healthcare KGaA',
    country: 'Gjermani',
    purpose:
      'Concor përmban bisoprolol, një beta-bllokues që e ndihmon zemrën të punojë më lehtë. Përdoret për trajtimin e tensionit të lartë të gjakut dhe të anginës pektoris.',
    storage: 'Ruaje nën 30 °C.',
    leafletUrl: 'https://www.halmed.hr/upl/lijekovi/PIL/Concor-filmom-oblozene-tablete-PIL.pdf',
    sourceUrl: 'https://www.halmed.hr/upl/lijekovi/PIL/Concor-filmom-oblozene-tablete-PIL.pdf',
  },
  m8: {
    substances: ['acid acetilsalicilik 100 mg'],
    manufacturer: 'Bayer Bitterfeld GmbH',
    country: 'Gjermani',
    purpose:
      'Aspirin 100 mg përmban acid acetilsalicilik në dozë të ulët. Përdoret për të parandaluar infarktin e zemrës dhe goditjen në tru te ata që i kanë pasur tashmë, dhe mpiksjen e gjakut pas disa operacioneve në enët e gjakut. Nuk është për dhimbje apo ethe.',
    storage: 'Ruaje nën 25 °C.',
    leafletUrl: 'https://www.halmed.hr/upl/lijekovi/PIL/Aspirin-protect-100-mg-PIL.pdf',
    sourceUrl: 'https://www.halmed.hr/upl/lijekovi/PIL/Aspirin-protect-100-mg-PIL.pdf',
  },
  m9: {
    substances: ['omeprazol 20 mg'],
    purpose:
      'Omeprazoli ul prodhimin e acidit në stomak. Përdoret për refluksin gastroezofagal, për ulcerat e stomakut dhe të pjesës së sipërme të zorrëve, dhe për gjendje me tepricë acidi.',
    sourceUrl: 'https://www.medicines.org.uk/emc/product/15127/pil',
  },
  m10: {
    substances: ['insulinë glargine 100 njësi/ml'],
    manufacturer: 'Sanofi-Aventis Deutschland GmbH',
    country: 'Gjermani',
    purpose:
      'Lantus është insulinë me veprim të gjatë. Përdoret për trajtimin e diabetit mellitus te të rriturit, adoleshentët dhe fëmijët nga mosha 2 vjeç e lart.',
    storage:
      'Para hapjes: ruaje në frigorifer (2–8 °C), mos e ngri dhe mbaje në kutinë e jashtme, larg dritës. Pasi të fillosh ta përdorësh: mos e vër në frigorifer, ruaje jo mbi 30 °C dhe larg nxehtësisë e dritës, deri në 4 javë.',
    leafletUrl: 'https://www.ema.europa.eu/en/documents/product-information/lantus-epar-product-information_en.pdf',
    sourceUrl: 'https://www.ema.europa.eu/en/documents/product-information/lantus-epar-product-information_en.pdf',
  },
};
