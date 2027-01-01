// Privacy and terms. Placeholders only: a lawyer writes the real text before the app is published. Nothing here is a
// promise. Open to everyone, so it sits outside every role guard.
import { Stack } from 'expo-router';

import { Body, Meta, Notice, Screen, Section, Title } from '@/components/ui';

const PARTS: { title: string; sections: [heading: string, toWrite: string][] }[] = [
  {
    title: 'Privatësia',
    sections: [
      ['Cilat të dhëna ruhen', 'lista e të dhënave për pacientin, barnatoren dhe mjekun, përfshirë vendndodhjen, skedarin e licencës dhe fotografinë e mjekut, me pëlqimin e tij.'],
      ['Pse ruhen', 'qëllimi dhe baza ligjore për secilën.'],
      ['Kush i sheh', 'çfarë sheh barnatorja, mjeku dhe administratori, dhe cilat shërbime të jashtme përdoren.'],
      ['Sa gjatë ruhen', 'afatet, dhe çfarë mbetet pas fshirjes së llogarisë.'],
      ['Të drejtat e tua', 'si kërkohet kopja, ndreqja ose fshirja, sipas ligjit në Kosovë.'],
    ],
  },
  {
    title: 'Kushtet',
    sections: [
      ['Çfarë është aplikacioni', 'përshkrimi i shërbimit dhe kufijtë e tij (nuk jep këshillë mjekësore).'],
      ['Rezervimet dhe terminet', 'rregullat e anulimit dhe të mosardhjes.'],
      ['Barnatoret dhe mjekët', 'kushtet e verifikimit, të pezullimit dhe përgjegjësitë.'],
      ['Kontakti', 'kush e mban aplikacionin dhe si kontaktohet.'],
    ],
  },
];

export default function Legal() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: '' }} />
      <Screen>
        <Title>Privatësia dhe kushtet</Title>
        <Notice tone="warn" text="Draft. Teksti nuk është i vlefshëm ende dhe pret një avokat." />
        {PARTS.map((part) => (
          <Section key={part.title} title={part.title}>
            {part.sections.map(([heading, toWrite]) => (
              <Section key={heading}>
                <Body>{heading}</Body>
                <Meta>[Për avokatin: {toWrite}]</Meta>
              </Section>
            ))}
          </Section>
        ))}
      </Screen>
    </>
  );
}
