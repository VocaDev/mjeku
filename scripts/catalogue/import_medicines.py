#!/usr/bin/env python3
"""Turn the Ministry of Health's official price list (.xlsx) into the app's medicine catalogue.

    python -I -X utf8 scripts/catalogue/import_medicines.py <list.xlsx> \\
        [--register register.json] [--source-url URL] [--sample 15]

Writes supabase/catalogue/medicines.sql (the full catalogue, for the database) and
src/data/catalogue.ts (about 300 common medicines, for the demo), and prints a report.
--register is the output of fetch_register.py; without it every prescription status is unknown and
suspended medicines are not left out.

Only facts are read: the price columns are never looked at. Standard library only.
"""
import argparse
import collections
import json
import os
import random
import re
import sys
import unicodedata
import zipfile
from xml.etree import ElementTree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SQL_PATH = os.path.join(ROOT, 'supabase', 'catalogue', 'medicines.sql')
DEMO_PATH = os.path.join(ROOT, 'src', 'data', 'catalogue.ts')
DEFAULT_SOURCE = ('https://msh.rks-gov.net/wp-content/uploads/2026/12/'
                  'Lista-zyrtare-e-cmimeve-te-produkteve-medicinale-Versioni-1.5.xlsx')
DEMO_SIZE = 300

# ---------- reading the spreadsheet ----------

XL = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'

# Field -> the start of its column title (folded). No price column is listed, so none is ever read.
COLUMNS = {
    'name': 'emri tregtar', 'substance': 'substanca aktive', 'atc': 'atc', 'strength': 'fortesia',
    'form': 'forma farmaceutike', 'manufacturer': 'prodhuesi', 'ma': 'ma certifikata', 'kind': 'statusi',
}


def read_rows(path):
    with zipfile.ZipFile(path) as book:
        shared = []
        if 'xl/sharedStrings.xml' in book.namelist():
            tree = ElementTree.fromstring(book.read('xl/sharedStrings.xml'))
            shared = [''.join(t.text or '' for t in item.iter(XL + 't')) for item in tree.findall(XL + 'si')]
        sheet = ElementTree.fromstring(book.read('xl/worksheets/sheet1.xml'))
    rows = []
    for row in sheet.iter(XL + 'row'):
        cells = {}
        for cell in row.findall(XL + 'c'):
            value = cell.find(XL + 'v')
            if value is None:
                text = ''.join(t.text or '' for t in cell.iter(XL + 't'))
            elif cell.get('t') == 's':
                text = shared[int(value.text)]
            else:
                text = value.text or ''
            cells[re.sub(r'\d', '', cell.get('r'))] = text
        rows.append(cells)
    for index, row in enumerate(rows):
        titles = {column: fold(text).strip() for column, text in row.items()}
        if any(title.startswith(COLUMNS['name']) for title in titles.values()):
            found = {field: next((c for c, t in titles.items() if t.startswith(start)), None)
                     for field, start in COLUMNS.items()}
            missing = [field for field, column in found.items() if column is None]
            if missing:
                raise SystemExit(f'The file has no column for: {", ".join(missing)}.')
            return [{field: space(r.get(column, '')) for field, column in found.items()} for r in rows[index + 1:]]
    raise SystemExit('This is not the price list: no "Emri tregtar" column.')


# ---------- the database's own rules ----------

def fold(value):
    """app_private.fold in the database."""
    return re.sub('[\u0300-\u036f]', '', unicodedata.normalize('NFD', value).lower())


def medicine_key(name, strength):
    """app_private.medicine_key in the database: the unique key of public.medicines."""
    return re.sub(r'[.\s\ufeff]', '', fold(name + strength))


# Characters the published file has lost (they show as "?").
LOST = {'dru?ba': 'družba', 'Vr?ac': 'Vršac', 'A.?.': 'A.Ş.', ' ? ': ' - '}


def space(value):
    value = value or ''
    for broken, right in LOST.items():
        value = value.replace(broken, right)
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', value)).strip()


# ---------- strength ----------

def clean_strength(value):
    s = space(value)
    # "100.000 IU" is a hundred thousand; "1.375 g" is one and a bit.
    s = re.sub(r'\b([1-9]\d{0,2})\.(\d{3})(?=\s*(?:IU|I\.U|PFU|U\b))', r'\1\2', s, flags=re.I)
    # Decimals get a comma, as written in Albanian. It also keeps "2,5 mg" apart from "25 mg":
    # the database's unique key drops dots, but not commas.
    s = re.sub(r'(?<=\d)\.(?=\d)', ',', s)
    s = re.sub(r'\bI\.\s?U\.?|\bUI\b', 'IU', s, flags=re.I)
    s = re.sub(r'(?<![A-Za-z])(?:mlL|ML|mL|Ml)(?![A-Za-z])', 'ml', s)
    s = re.sub(r'(?<![A-Za-z])(?:MG|Mg)(?![A-Za-z])', 'mg', s)
    s = re.sub(r'(?<![A-Za-z])G(?![A-Za-z])', 'g', s)
    s = re.sub(r'\b(?:micrograms?|micrograme|mikrogram[eë]?|µg|μg)\b', 'mcg', s, flags=re.I)
    s = re.sub(r'(\d)\s*(mg|mcg|g|ml|IU|mmol)(?![a-z])', r'\1 \2', s)
    s = re.sub(r'(\d)\s+%', r'\1%', s)
    s = re.sub(r'\s*\+\s*', ' + ', s)
    s = re.sub(r'\s*/\s*', '/', s)
    s = re.sub(r'/1\s?(ml|g|l)\b', r'/\1', s)
    s = space(s).strip(' ,;.')
    # A lost character ("0,5 ?") could be any unit, and "/" is no dose: rather none than a guess.
    if '?' in s or not re.search(r'\w', s):
        return ''
    if len(s) > 80:
        s = s[:79].rstrip(' ,+(') + '…'
    return s


# ---------- trade name ----------

NUMBER = r'\d+(?:[.,]\d+)*'
UNIT = (r'(?:mg|mcg|µg|μg|micrograms?|micrograme|mikrogramm?|g|ml|l|%|IU|I\.U\.|I\.E\.|IE|UI|U|mmol|molar|MBq)'
        r'(?![A-Za-z])')
AMOUNT = rf'{NUMBER}\s*{UNIT}'
# "20 mg", "10 mg/5 mg/4 mg/g", "(60 mg)/0,6 ml", "1000 mg / 880 I.E.", "200mg/5ml"
STRENGTH_IN_NAME = re.compile(
    rf'(?<![A-Za-z0-9])\(?\s*{AMOUNT}\)?(?:\s*[/+]\s*(?:\(?\s*(?:{NUMBER}\s*)?{UNIT}\)?|{NUMBER}))*', re.I)
# Where the name stops and the description of the form starts (the list mixes several languages).
FORM_WORDS = re.compile(
    r'(?<![\w-])(?:film[- ]?coated|film[- ]?tabletten|filmtabletten|filmom|tablets?|tablete|tabletten|brausetabletten'
    r'|capsules?|kapsule?|hartkapseln|kapseln|magensaftresistente|injektion\w*|infusion\w*|injection|l[oö]sung'
    r'|solution|concentrate|concentrado|powder|oral(?:na)?|suspension|suspenzija|suspensie|comprimate|comprimidos'
    r'|granulado|granules|cream|cr[eè]me|ointment|pomade|syrup|sirup|drops|pessary|shampoo|lozenges?'
    r'|retardkapseln|retardtabletten|pulver|konzentrat|tropfen|suppositor\w*|suppos|vaginal|inhalation|medicinal gas|gel pour|pour application'
    r'|for (?:injection|infusion)|intravenous|I\.M\.?|I\.V\.?|x\s?\d+)(?![\w-])', re.I)
KEEP_AS_WRITTEN = {'ben-u-ron'}


def clean_name(raw, strength):
    name = space(re.sub(r'[®™©?]', ' ', raw))
    # A registration number pasted into the name.
    name = re.sub(r',?\s*\bR?P?MA-[\d/]+', '', name)
    name = re.sub(r'(?i)\b[wv]\s?/\s?[wv]\b', ' ', name)
    cut = FORM_WORDS.search(name)
    if cut and len(re.sub(r'[^A-Za-zÀ-ž]', '', name[:cut.start()])) >= 2:
        name = name[:cut.start()]
    stripped = STRENGTH_IN_NAME.sub(' ', name)
    # A bare number that repeats the strength ("Aspirem 75", "Brucee-500").
    for number in set(re.findall(NUMBER, strength.replace(',', '.'))):
        pattern = number.replace('.', '[.,]')
        # Never a part of a ratio such as "1:100.000".
        stripped = re.sub(rf'(?:(?<![\w.,:])|-(?=\d)){pattern}(?![\w.,%-]|\s*:)', ' ', stripped)
    stripped = re.sub(r'\(\s*[/+,.]*\s*\)', ' ', stripped)
    stripped = space(stripped).strip(' -,/+.;:(')
    if stripped.count('(') > stripped.count(')'):
        stripped = stripped[:stripped.rindex('(')].strip(' -,/+.;:')
    if len(re.sub(r'[^A-Za-zÀ-ž]', '', stripped)) >= 2:
        name = stripped
    return sentence_case(space(name).strip(' -,/+;:'))[:160]


def sentence_case(name):
    """Shouted words become normal ones; a brand's own mixed spelling ("GoNo", "ben-u-ron") stays."""
    if fold(name) in KEEP_AS_WRITTEN:
        return name.lower()

    def calm(match):
        word = match.group(0)
        return word[0] + word[1:].lower() if len(word) >= 4 and word.isupper() else word

    if name.isupper():
        name = re.sub(r'(?<= )(AND|FOR|WITH)(?= )', lambda m: m.group(0).lower(), name)
    name = re.sub(r'[^\W\d_]+', calm, name)
    if name.islower():
        name = name[0].upper() + name[1:]
    return name


# ---------- form ----------

# Order matters: when one name and strength exist in several forms, the form listed first keeps the plain name.
FORMS = [
    ('tableta', ['tablet', 'film coated tablet', 'film-coated tablet', 'coated tablet']),
    ('kapsula', ['capsule', 'capsule, hard', 'capsule, soft']),
    ('tableta me çlirim të zgjatur', ['prolonged-release tablet', 'modified-release tablet',
                                      'modified-release film-coated tablet']),
    ('tableta gastrorezistente', ['gastro-resistant tablet', 'gastro-resistant coated tablet']),
    ('kapsula me çlirim të zgjatur', ['prolonged release capsule, hard', 'prolonged-release capsule',
                                      'modified release capsule, hard']),
    ('kapsula gastrorezistente', ['gastro-resistant capsule', 'gastro-resistant capsule, hard']),
    ('tableta që tretet në gojë', ['orodispersible tablet']),
    ('tableta që tretet në ujë', ['dispersible tablet', 'soluble tablet']),
    ('tableta shkumëzuese', ['effervescent tablet']),
    ('tableta për përtypje', ['chewable tablet']),
    ('tableta nën gjuhë', ['sublingual tablet']),
    ('shurup', ['syrup']),
    ('suspension oral', ['oral suspension', 'oral emulsion']),
    ('tretësirë orale', ['oral solution', 'oral solution/concentrate for nebuliser solution']),
    ('pika orale', ['oral drops', 'oral drops, solution', 'oral drops, suspension']),
    ('pluhur për suspension oral', ['powder for oral suspension', 'granules for oral suspension']),
    ('pluhur për tretësirë orale', ['powder for oral solution', 'granules for oral solution', 'oral powder',
                                    'granules for syrup']),
    ('granula', ['granules', 'effervescent granules', 'effervescent powder']),
    ('film oral', ['orodispersible film', 'oral lyophilisate']),
    ('xhel oral', ['oral gel', 'oral jelly']),
    ('pastila', ['lozenge', 'compressed lozenge', 'pastille']),
    ('çamçakëz mjekësor', ['medicated chewing-gum']),
    ('supozitorë', ['suppository']),
    ('krem', ['cream']),
    ('pomadë', ['ointment']),
    ('xhel', ['gel']),
    ('tretësirë për lëkurë', ['cutaneous solution', 'cutaneous liquid', 'cutaneous emulsion']),
    ('sprej për lëkurë', ['cutaneous spray', 'cutaneous spray, solution', 'cutaneous spray, suspension']),
    ('pluhur për lëkurë', ['cutaneous powder']),
    ('pastë për lëkurë', ['cutaneous paste']),
    ('shampon', ['shampoo']),
    ('llak për thonj', ['medicated nail laquer']),
    ('flaster transdermal', ['transdermal patch']),
    ('garzë e ngopur', ['impregnated dressing']),
    ('pika për sy', ['eye drops', 'eye drops, solution', 'eye drops, suspension']),
    ('pomadë për sy', ['eye ointment']),
    ('xhel për sy', ['eye gel']),
    ('pika për veshë', ['ear drops, solution', 'ear drops, suspension', 'ear drops, emulsion']),
    ('pika për sy dhe veshë', ['ear/eye drops, solution']),
    ('pika për hundë', ['nasal drops, solution']),
    ('sprej për hundë', ['nasal spray', 'nasal spray, solution', 'nasal spray, suspension']),
    ('pomadë për hundë', ['nasal ointment']),
    ('sprej për gojë', ['oromucosal spray', 'sublingual spray']),
    ('tretësirë për gojë', ['oromucosal solution', 'mouth wash', 'gargle', 'gargle/mouth wash', 'dental solution']),
    ('xhel për gojë', ['oromucosal gel']),
    ('inhalator', ['pressurised inhalation, suspension', 'pressurised inhalation, solution']),
    ('pluhur për inhalim', ['inhalation powder', 'inhalation powder, hard capsule']),
    ('tretësirë për inhalim', ['nebuliser solution', 'nebuliser suspension', 'powder for nebuliser solution']),
    ('avull për inhalim', ['inhalation vapour, liquid', 'inhalation vapour, solution']),
    ('injeksion', ['solution for injection', 'suspension for injection', 'injection', 'ampoule',
                   'intraarticular use']),
    ('injeksion ose infuzion', ['solution for injection/infusion', 'emulsion for injection/infusion',
                                'concentrate for solution for injection/infusion']),
    ('pluhur për injeksion', ['powder for solution for injection', 'powder and solvent for solution for injection',
                              'powder for injection', 'lyophilisate for solution for injection',
                              'powder for suspension for injection', 'powder and solvent for suspension for injection',
                              'lyophilisate for suspension for injection', 'concentrate for solution for injection']),
    ('pluhur për injeksion ose infuzion', ['powder for solution for injection or infusion',
                                           'powder and solvent for solution for injection/infusion',
                                           'powder for concentrate for solution for injection/infusion']),
    ('infuzion', ['solution for infusion', 'emulsion for infusion']),
    ('koncentrat për infuzion', ['concentrate for solution for infusion',
                                 'concentrate and solvent for solution for infusion']),
    ('pluhur për infuzion', ['powder for solution for infusion', 'powder for concentrate for solution for infusion',
                             'lyophilisate for solution for infusion',
                             'powder and solvent for solution for infusion']),
    ('krem vaginal', ['vaginal cream']),
    ('xhel vaginal', ['vaginal gel', 'endocervical gel']),
    ('tableta vaginale', ['vaginal tablet']),
    ('kapsula vaginale', ['vaginal capsule', 'vaginal capsule, soft']),
    ('supozitorë vaginalë', ['pessary']),
    ('tretësirë vaginale', ['vaginal solution']),
    ('krem rektal', ['rectal cream']),
    ('pomadë rektale', ['rectal ointment']),
    ('tretësirë rektale', ['rectal solution', 'rectal suspension']),
    ('gaz medicinal', ['medicinal gas, liquefied', 'medicinal gas, compressed']),
    ('implant', ['implant']),
    ('tretës', ['solvent for parenteral use']),
    ('tretësirë për dializë', ['solution for peritonel dialysis']),
    ('tretësirë për shpëlarjen e fshikëzës', ['bladder irrigation']),
    ('tretësirë për infuzion dhe gojë', ['solution for infusion and oral solution']),
    ('aplikator', ['applicator']),
]
FORM_OF = {english: albanian for albanian, names in FORMS for english in names}
FORM_RANK = {albanian: index for index, (albanian, _) in enumerate(FORMS)}

# ---------- substances, manufacturer, country ----------

# Albanian spellings of the most common substances, so that typing them finds the medicine.
ALBANIAN = {
    'amoxicillin': 'amoksicilinë', 'clavulan': 'acid klavulanik', 'acetylsalicylic': 'acid acetilsalicilik',
    'azithromycin': 'azitromicinë', 'clarithromycin': 'klaritromicinë', 'ciprofloxacin': 'ciprofloksacinë',
    'levofloxacin': 'levofloksacinë', 'ceftriaxone': 'ceftriakson', 'cefixime': 'cefiksim',
    'cefalexin': 'cefaleksinë', 'doxycycline': 'doksiciklinë', 'metronidazole': 'metronidazol',
    'fluconazole': 'flukonazol', 'omeprazole': 'omeprazol', 'pantoprazole': 'pantoprazol',
    'esomeprazole': 'esomeprazol', 'amlodipine': 'amlodipinë', 'metformin': 'metforminë',
    'levothyroxine': 'levotiroksinë', 'diclofenac': 'diklofenak', 'cetirizine': 'cetirizinë',
    'loratadine': 'loratadinë', 'furosemide': 'furosemid', 'simvastatin': 'simvastatinë',
    'atorvastatin': 'atorvastatinë', 'rosuvastatin': 'rosuvastatinë', 'prednisolone': 'prednizolon',
    'dexamethasone': 'deksametazon', 'insulin': 'insulinë', 'folic acid': 'acid folik', 'heparin': 'heparinë',
    'warfarin': 'warfarinë', 'xylometazoline': 'ksilometazolinë', 'ambroxol': 'ambroksol',
    'bromhexine': 'bromheksinë', 'loperamide': 'loperamid', 'ondansetron': 'ondansetron',
}

COUNTRIES = {
    'Albania': 'Shqipëri', 'Argentina': 'Argjentinë', 'Austria': 'Austri', 'Bangladesh': 'Bangladesh',
    'Belarus': 'Bjellorusi', 'Belgium': 'Belgjikë', 'Bosnia and Herzegovina': 'Bosnjë e Hercegovinë',
    'Brazil': 'Brazil', 'Bulgaria': 'Bullgari', 'Canada': 'Kanada', 'China': 'Kinë', 'Croatia': 'Kroaci',
    'Cyprus': 'Qipro', 'Czech Republic': 'Çeki', 'Denmark': 'Danimarkë', 'Egypt': 'Egjipt', 'Estonia': 'Estoni',
    'Finland': 'Finlandë', 'France': 'Francë', 'Germany': 'Gjermani', 'Greece': 'Greqi', 'Hungary': 'Hungari',
    'Iceland': 'Islandë', 'India': 'Indi', 'Iran': 'Iran', 'Ireland': 'Irlandë', 'Israel': 'Izrael', 'Italy': 'Itali',
    'Japan': 'Japoni', 'Jordan': 'Jordani', 'Kosovo': 'Kosovë', 'Latvia': 'Letoni', 'Lithuania': 'Lituani',
    'Luxembourg': 'Luksemburg', 'Malta': 'Maltë', 'Mexico': 'Meksikë', 'Montenegro': 'Mal i Zi',
    'Netherlands': 'Holandë', 'The Netherlands': 'Holandë', 'North Macedonia': 'Maqedoni e Veriut',
    'Norway': 'Norvegji', 'Pakistan': 'Pakistan', 'Poland': 'Poloni', 'Portugal': 'Portugali', 'Romania': 'Rumani',
    'Russia': 'Rusi', 'Serbia': 'Serbi', 'Singapore': 'Singapor', 'Slovakia': 'Sllovaki', 'Slovenia': 'Slloveni',
    'South Korea': 'Kore e Jugut', 'Spain': 'Spanjë', 'Sweden': 'Suedi', 'Switzerland': 'Zvicër',
    'Turkey': 'Turqi', 'Ukraine': 'Ukrainë', 'United Arab Emirates': 'Emiratet e Bashkuara Arabe',
    'United Kingdom': 'Mbretëria e Bashkuar', 'United States': 'SHBA', 'USA': 'SHBA',
}
COUNTRY_END = re.compile(
    r'\s*[-,]\s*(' + '|'.join(sorted(map(re.escape, COUNTRIES), key=len, reverse=True)) + r')\s*(?=$|[,;])', re.I)
COUNTRY_BY_LOWER = {name.lower(): albanian for name, albanian in COUNTRIES.items()}


# "amlodipine as amlodipine besilate", "equivalent to cefixime": the name before these words is enough.
SALT_NOTE = re.compile(
    r'(?<![\w-])(?:used as|as|in (?:the )?form of|equivalent to|eqv|eq\.? to|equ to|equto|corresponding to'
    r'|corespodents to|ciorresponding to|correspond to|calc\.? as|expressed as|opadry|equiv\.? ?(?:to|with)'
    r'|equivalnte? to|equal to|with (?:as|at) least|with syloid|with sodium carbonate|in mannitol|generated in situ)'
    r'(?![\w-]).*|\s=\s.*', re.I)

# Mistakes of the list, corrected before it is split. Only what the row itself makes certain.
CORRECTIONS = [(re.compile(wrong, re.I), right) for wrong, right in [
    (r'(?<=[a-z])(?=equivalent to)', ' '),
    (r'thia,ime', 'thiamine'),
    (r'\btrihydrats\b', 'trihydrate'),
    (r',\s*anhydrous\b|,\s*synthetic,\s*oily form', ''),
    # From here on the row lists what the tablet is made of.
    (r';\s*lactose monohydrate;\s*microcrystalline cellulose;.*', ''),
    (r'human protein; thereof immunoglobulin; with antibodies to tetanus toxin', 'human tetanus immunoglobulin'),
    (r'\bclav(?:unate|ulante|ulate)\b', 'clavulanate'),
    (r'\bamox[iy]cill?ine?\b', 'amoxicillin'),
    (r'mixture of potassium clavulanate\s*\+\s*silicon dioxide', 'potassium clavulanate'),
    (r'enteric coated lansoprazole micropellet act.*', 'lansoprazole'),
    (r'\bcoated (?=clarithromycin)', ''),
    (r'\bsterile (?=cef)', ''),
    (r'\b(factor (?:VII|VIII|IX) human) 250\b', r'\1'),
    (r'total protein of which = 95% is human IgG', 'human IgG'),
    (r'human plasma proteins containing at least 90% of human immunoglobulins with antibodies agains.*',
     'human anti-D immunoglobulin'),
]]
# Not substances: notes on the making of the powder, and excipients when the row also names what works.
NOTE = re.compile(r'(?:with|syloid|avicel|overdose|stability overage|total protein|corresponding|equiv)\b', re.I)
EXCIPIENTS = {'microcrystalline cellulose', 'magnesium stearate', 'pregelatinized starch', 'macrogol 400'}


def substances_of(value):
    for wrong, right in CORRECTIONS:
        value = wrong.sub(right, value)
    text = re.sub(r'\([^()]*\)', ' ', value)
    parts = re.split(r'\s*(?:[,;+&]|\s/\s|\band\b)\s*', text)
    found = []
    for part in parts:
        # What is left of a bracket inside a bracket.
        part = part.split('(')[0].replace(')', ' ')
        part = STRENGTH_IN_NAME.sub(' ', SALT_NOTE.sub(' ', part))
        part = space(part).strip(' .-:*')
        if NOTE.match(part) or len(re.sub(r'[^A-Za-zÀ-ž]', '', part)) < 2:
            continue
        # Lower the words, keep codes such as "B12", "D3" or "IgG".
        part = ' '.join(w.lower() if w[1:].islower() or (w.isupper() and len(w) > 3) else w for w in part.split())
        part = (part[0].lower() + part[1:] if part[1:2].islower() else part)[:100]
        if not any(part.lower() == f.lower() or part.lower().startswith(f.lower() + ' ') and ' ' not in f
                   and f.lower() not in ('sodium', 'potassium', 'calcium', 'magnesium', 'ferric', 'ferrous', 'zinc')
                   for f in found):
            found.append(part)
    return ([part for part in found if part.lower() not in EXCIPIENTS] or found)[:10]


def maker_of(value):
    """The first manufacturer named in the cell, and its country."""
    text = space(value)
    match = COUNTRY_END.search(text)
    if match:
        name, country = text[:match.start()], COUNTRY_BY_LOWER[match.group(1).lower()]
    else:
        name, country = text.split(';')[0], None
    name = space(re.sub(r'\s*[-,]\s*(?:' + '|'.join(map(re.escape, COUNTRIES)) + r')\s*$', '', name)).strip(' ,;-')
    return (name[:200] or None), country


# ---------- prescription status ----------

def legal_status(value):
    """True: a prescription is needed. False: sold without one. None: the register does not say."""
    text = fold(value)
    if 'not subject' in text or 'without prescription' in text or 'non-prescription' in text:
        return False
    if 'prescription' in text or 'prescirption' in text or 'in-patient' in text:
        return True
    return None


def for_public(value):
    """May be advertised to everybody. That is no "pa recetë", but it contradicts "a prescription is needed"."""
    return 'promotion to the general public' in fold(value)


def ma_key(value):
    return re.sub(r'[^A-Z0-9/-]', '', value.upper())


def read_register(path):
    by_ma, by_product = collections.defaultdict(list), collections.defaultdict(list)
    if not path:
        return by_ma, by_product, None
    with open(path, encoding='utf-8') as handle:
        data = json.load(handle)
    for row in data['products']:
        status = legal_status(row['legal'])
        strength = clean_strength(row['strength'])
        entry = (status, row['status'].strip().lower() == 'suspended', for_public(row['legal']))
        if ma_key(row['ma']):
            by_ma[ma_key(row['ma'])].append(entry)
        form = FORM_OF.get(space(row['form']).lower())
        by_product[(medicine_key(clean_name(row['name'], strength), strength), form)].append(entry)
    return by_ma, by_product, data


# ---------- the catalogue ----------

def most_common(values):
    counted = collections.Counter(v for v in values if v)
    return sorted(counted.items(), key=lambda item: (-item[1], item[0]))[0][0] if counted else None


def only(values):
    """The single value shared by every row, else None: a generic made by several companies names none."""
    distinct = {fold(v) if v else None for v in values}
    return most_common(values) if len(distinct) == 1 else None


def build(rows, register_by_ma, register_by_product):
    skipped = collections.Counter()
    suspended, mixed = [], []
    unknown_forms = collections.Counter()
    matched = collections.Counter()
    groups = collections.OrderedDict()
    for row in rows:
        if not row['name']:
            skipped['rresht bosh (pa emër tregtar)'] += 1
            continue
        strength = clean_strength(row['strength'])
        name = clean_name(row['name'], strength)
        if not medicine_key(name, strength):
            skipped['emri mbetet bosh pas pastrimit'] += 1
            continue
        form = FORM_OF.get(row['form'].lower())
        if not form:
            unknown_forms[row['form']] += 1
            form = row['form'].lower()[:100]
        register = register_by_ma.get(ma_key(row['ma'])) if ma_key(row['ma']) else None
        if register:
            matched['me numër MA'] += 1
        else:
            register = register_by_product.get((medicine_key(name, strength), form))
            matched['me emër, dozë dhe formë' if register else 'pa përputhje në regjistër'] += 1
        if register and all(stopped for _, stopped, _ in register):
            skipped['i pezulluar në regjistër'] += 1
            suspended.append(f'{name} {strength} ({form})')
            continue
        valid = [entry for entry in register or [] if not entry[1]]
        statuses = [status for status, _, _ in valid] or [None]
        maker, country = maker_of(row['manufacturer'])
        groups.setdefault((medicine_key(name, strength), form), []).append({
            'name': name, 'strength': strength, 'form': form, 'statuses': statuses,
            # The list often has one registration of several, so all of them in the register count.
            'public': any(public and not stopped for _, stopped, public in
                          [*(register or []), *register_by_product.get((medicine_key(name, strength), form), [])]),
            'substances': substances_of(row['substance']), 'maker': maker, 'country': country,
            'original': row['kind'].lower().startswith('orig'), 'atc': row['atc'].upper(),
        })

    medicines = []
    for (key, form), members in groups.items():
        statuses = [s for m in members for s in m['statuses']]
        # A prescription wins; "without" only when every registration says so.
        rx = True if True in statuses else False if all(s is False for s in statuses) else None
        # Registrations of one medicine that contradict each other (Paracetamol 500 mg): the pharmacist decides.
        if rx and any(m['public'] for m in members):
            rx = None
            mixed.append(f'{members[0]["name"]} {members[0]["strength"]} ({form})')
        substances = max((m['substances'] for m in members),
                         key=lambda s: (sum(1 for m in members if m['substances'] == s), len(s)))
        aliases = []
        for substance in substances:
            aliases.append(substance.lower())
            aliases += [albanian for english, albanian in ALBANIAN.items() if english in substance.lower()]
        medicines.append({
            'key': key, 'name': most_common([m['name'] for m in members]),
            'strength': most_common([m['strength'] for m in members]) or '', 'form': form, 'rx': rx,
            'substances': substances, 'manufacturer': only([m['maker'] for m in members]),
            'country': only([m['country'] for m in members]),
            'aliases': list(dict.fromkeys(a[:100] for a in aliases))[:30],
            'rows': len(members), 'original': any(m['original'] for m in members), 'atc': members[0]['atc'],
        })

    # public.medicines allows one row per name and strength. Where several forms share them, the most
    # usual form keeps the plain name and each other one says its form: "Name (shurup)". Nothing is lost.
    by_key = collections.defaultdict(list)
    for medicine in medicines:
        by_key[medicine['key']].append(medicine)
    suffixed = 0
    for same in by_key.values():
        same.sort(key=lambda m: (FORM_RANK.get(m['form'], len(FORMS)), m['form']))
        for index, medicine in enumerate(same):
            medicine['base'], medicine['suffixed'] = medicine['name'], index > 0
            if index:
                suffix = f' ({medicine["form"]})'
                medicine['base'] = medicine['name'][:160 - len(suffix)]
                medicine['name'] = medicine['base'] + suffix
                suffixed += 1
    medicines.sort(key=lambda m: (fold(m['name']), m['strength']))
    keys = collections.Counter(medicine_key(m['name'], m['strength']) for m in medicines)
    clashes = [k for k, count in keys.items() if count > 1]
    if clashes:
        raise SystemExit(f'Two medicines still share one database key: {clashes[:5]}')
    return medicines, skipped, unknown_forms, matched, suffixed, suspended, mixed


# ---------- the demo's subset ----------

# Common in primary care and pharmacies, roughly the most asked first. "+" is a combination of exactly those.
COMMON = [
    'paracetamol', 'ibuprofen', 'amoxicillin+clavulan', 'amoxicillin', 'azithromycin', 'pantoprazole', 'omeprazole',
    'diclofenac', 'acetylsalicylic', 'metformin', 'amlodipine', 'bisoprolol', 'losartan', 'enalapril', 'ramipril',
    'atorvastatin', 'rosuvastatin', 'levothyroxine', 'salbutamol', 'cetirizine', 'loratadine', 'desloratadine',
    'ceftriaxone', 'cefixime', 'cefalexin', 'clarithromycin', 'ciprofloxacin', 'doxycycline', 'metronidazole',
    'fluconazole', 'nystatin', 'clotrimazole', 'aciclovir', 'ambroxol', 'acetylcysteine', 'bromhexine',
    'xylometazoline', 'oxymetazoline', 'ketoprofen', 'naproxen', 'celecoxib', 'meloxicam', 'tramadol',
    'metamizole', 'drotaverine', 'butylscopolamine', 'loperamide', 'domperidone', 'metoclopramide', 'ondansetron',
    'esomeprazole', 'famotidine', 'lactulose', 'bisacodyl', 'furosemide', 'hydrochlorothiazide', 'indapamide',
    'spironolactone', 'valsartan', 'telmisartan', 'lisinopril', 'perindopril', 'nebivolol', 'metoprolol',
    'carvedilol', 'nifedipine', 'clopidogrel', 'warfarin', 'rivaroxaban', 'enoxaparin', 'simvastatin',
    'gliclazide', 'glimepiride', 'insulin', 'dapagliflozin', 'sitagliptin', 'prednisolone', 'prednisone',
    'dexamethasone', 'methylprednisolone', 'hydrocortisone', 'betamethasone', 'mupirocin', 'gentamicin',
    'tobramycin', 'sertraline', 'escitalopram', 'fluoxetine', 'alprazolam', 'diazepam', 'bromazepam',
    'carbamazepine', 'valpro', 'pregabalin', 'gabapentin', 'allopurinol', 'colchicine', 'tamsulosin',
    'finasteride', 'sildenafil', 'tadalafil', 'ferr', 'folic acid', 'cholecalciferol', 'calcium', 'magnesium',
    'montelukast', 'budesonide', 'fluticasone', 'ipratropium', 'nitrofurantoin', 'trimethoprim', 'cefuroxime',
    'levofloxacin', 'moxifloxacin', 'fluconazole', 'terbinafine', 'ketoconazole', 'povidone', 'timolol',
    'latanoprost', 'dexpanthenol', 'simeticone', 'mebeverine', 'trimebutine', 'betahistine', 'cinnarizine',
]
EVERYDAY = {'tableta', 'kapsula', 'shurup', 'suspension oral', 'krem', 'xhel', 'pomadë', 'pika për sy',
            'sprej për hundë', 'inhalator', 'pluhur për suspension oral', 'tableta gastrorezistente',
            'tableta shkumëzuese', 'supozitorë'}


def choose_demo(medicines, size):
    pools = []
    for wanted in dict.fromkeys(COMMON):
        parts = wanted.split('+')
        pool = [m for m in medicines
                if len(m['substances']) == len(parts)
                and all(any(s.lower().startswith(p) for s in m['substances']) for p in parts)]
        pool.sort(key=lambda m: (m['form'] not in EVERYDAY, m['suffixed'], not m['original'], -m['rows'],
                                 fold(m['name']), m['strength']))
        # One per brand first, so that the demo shows several names for one substance.
        brands, first, rest = set(), [], []
        for m in pool:
            (rest if fold(m['base']) in brands else first).append(m)
            brands.add(fold(m['base']))
        pools.append(first + rest)
    chosen = []
    turn = 0
    while len(chosen) < size and any(turn < len(pool) for pool in pools):
        for pool in pools:
            if turn < len(pool) and len(chosen) < size and pool[turn] not in chosen:
                chosen.append(pool[turn])
        turn += 1
    return sorted(chosen, key=lambda m: (fold(m['name']), m['strength']))


# ---------- output ----------

def write_sql(medicines, source_url):
    lines = [json.dumps([m['base'], m['strength'], m['form'], m['rx'], m['substances'], m['manufacturer'],
                         m['country'], m['aliases'], m['suffixed']], ensure_ascii=False, separators=(',', ':'))
             for m in medicines]
    body = '[\n' + ',\n'.join(lines) + '\n]'
    if '$katalogu$' in body:
        raise SystemExit('The data contains the SQL quote tag.')
    os.makedirs(os.path.dirname(SQL_PATH), exist_ok=True)
    with open(SQL_PATH, 'w', encoding='utf-8', newline='\n') as out:
        out.write(f"""-- Generated by scripts/catalogue/import_medicines.py. Do not edit by hand (see docs/KATALOGU.md).
-- Source: {source_url}
-- {len(medicines)} medicines: facts only, no prices.
-- Safe to run again: existing rows keep their id, and nothing is ever deleted.
-- Needs the migration 20261225000100_catalogue.sql.
-- Row: [name, strength, form, rx (null = unknown), substances, manufacturer, country, aliases, form in name]
select app_private.import_catalogue($katalogu$
{body}
$katalogu$::jsonb, '{source_url}');
""")


def write_demo(medicines, source_url):
    lines = [json.dumps([f'k{i + 1}', m['name'], m['strength'], m['form'],
                         None if m['rx'] is None else int(m['rx']), m['substances'], m['manufacturer'],
                         m['country'], m['aliases']], ensure_ascii=False, separators=(', ', ': '))
             for i, m in enumerate(medicines)]
    with open(DEMO_PATH, 'w', encoding='utf-8', newline='\n') as out:
        out.write(f"""// Generated by scripts/catalogue/import_medicines.py. Do not edit by hand (see docs/KATALOGU.md).
// About 300 common medicines of the official list, for the demo. Facts only, no prices.
import type {{ Medicine }} from './data-contract';

const SOURCE_URL = '{source_url}';

/** id, name, strength, form, prescription (1 yes, 0 no, null unknown), substances, manufacturer, country, aliases */
type Row = [string, string, string, string, 0 | 1 | null, string[], string | null, string | null, string[]];

const ROWS: Row[] = [
""" + ''.join(f'  {line},\n' for line in lines) + """];

export const CATALOGUE: Medicine[] = ROWS.map(
  ([id, name, strength, form, rx, substances, manufacturer, country, aliases]) => ({
    id, name, strength, form, aliases, substances,
    // Unknown is kept as "needs one" with rxKnown false, so that it can never read as "pa recetë".
    rx: rx !== 0,
    ...(rx === null ? { rxKnown: false } : {}),
    ...(manufacturer ? { manufacturer } : {}),
    ...(country ? { country } : {}),
    sourceUrl: SOURCE_URL,
  }),
);
""")


def report(rows, medicines, skipped, unknown_forms, matched, suffixed, suspended, mixed, demo, register, sample):
    kept = len(medicines)
    used = len(rows) - sum(skipped.values())
    print('=== Raporti i importit ===')
    print(f'Rreshta të lexuar:            {len(rows)}')
    print(f'Të anashkaluar:               {sum(skipped.values())}')
    for reason, count in skipped.most_common():
        print(f'    {count:5}  {reason}')
    print(f'Të bashkuar me një tjetër:    {used - kept}  (i njëjti emër, dozë dhe formë: paketime ose regjistrime tjera)')
    print(f'Barna në katalog:             {kept}')
    print(f'    me formën në emër:        {suffixed}  (i njëjti emër dhe dozë në disa forma)')
    print(f'    me recetë:                {sum(1 for m in medicines if m["rx"] is True)}')
    print(f'    pa recetë:                {sum(1 for m in medicines if m["rx"] is False)}')
    print(f'    receta e panjohur:        {sum(1 for m in medicines if m["rx"] is None)}')
    print(f'    me lëndë vepruese:        {sum(1 for m in medicines if m["substances"])}')
    print(f'    me një prodhues:          {sum(1 for m in medicines if m["manufacturer"])}')
    print(f'    me vend të prodhimit:     {sum(1 for m in medicines if m["country"])}')
    print(f'    me dozë të shkurtuar:     {sum(1 for m in medicines if m["strength"].endswith("…"))}')
    print(f'    pa dozë:                  {sum(1 for m in medicines if not m["strength"])}')
    print(f'Barna në demo:                {len(demo)}')
    if register:
        print(f'Regjistri publik ({register["read"]}): {len(register["products"])} produkte; rreshtat e listës:')
        for how, count in matched.most_common():
            print(f'    {count:5}  {how}')
        legal = collections.Counter(row['legal'] for row in register['products'])
        for value, count in legal.most_common():
            status = {True: 'me recetë', False: 'pa recetë', None: 'e panjohur'}[legal_status(value)]
            print(f'    {count:5}  "{value}" -> {status}')
    if mixed:
        print(f'Regjistrime që nuk pajtohen, prandaj receta e panjohur: {", ".join(mixed)}')
    if suspended:
        print('Të pezulluara, jashtë katalogut (kontrollo nëse ndonjë është tashmë në databazë):')
        for name in sorted(set(suspended)):
            print(f'    {name}')
    if unknown_forms:
        print(f'Forma pa përkthim:            {dict(unknown_forms)}')
    if sample:
        print(f'\n=== {sample} rreshta të rastit për kontroll ===')
        for m in random.Random(1).sample(medicines, min(sample, kept)):
            rx = {True: 'me recetë', False: 'pa recetë', None: 'receta e panjohur'}[m['rx']]
            print(f'- {m["name"]} | {m["strength"]} | {m["form"]} | {rx} | {" + ".join(m["substances"])} | '
                  f'{m["manufacturer"] or "-"} ({m["country"] or "-"})')


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('list', help='the official price list (.xlsx)')
    parser.add_argument('--register', help='output of fetch_register.py, for the prescription status')
    parser.add_argument('--source-url', default=DEFAULT_SOURCE, help='where the list was published')
    parser.add_argument('--sample', type=int, default=15, help='random rows to print for checking')
    args = parser.parse_args()
    if not re.fullmatch(r"https://msh\.rks-gov\.net/[A-Za-z0-9/._-]+", args.source_url):
        raise SystemExit('--source-url must be the list\'s address on msh.rks-gov.net.')
    rows = read_rows(args.list)
    by_ma, by_product, register = read_register(args.register)
    medicines, skipped, unknown_forms, matched, suffixed, suspended, mixed = build(rows, by_ma, by_product)
    demo = choose_demo(medicines, DEMO_SIZE)
    write_sql(medicines, args.source_url)
    write_demo(demo, args.source_url)
    report(rows, medicines, skipped, unknown_forms, matched, suffixed, suspended, mixed, demo, register, args.sample)


if __name__ == '__main__':
    sys.exit(main())
