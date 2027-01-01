import { Image } from 'expo-image';

import { useColors } from '@/theme';
import { formKey, formUri } from './forms';

/**
 * The drawing of a medicine's form: tablet, syrup, pen and ten more, chosen from the official form name. It takes its
 * colours from the ground it lies on, and has no tile behind it. Screen readers skip it, so the form is always written
 * beside it too (`formLabel`).
 */
export function FormIcon({ form, size = 44 }: {
  /** `medicine.form`: "20 tableta", "pluhur për injeksion". */
  form: string;
  /** 44 in rows, 64 to 84 in a block, 92 on the medicine page. */
  size?: number;
}) {
  const c = useColors();
  const uri = formUri(formKey(form), { line: c.formLine, body: c.formBody, accent: c.formAccent });
  return (
    <Image source={{ uri }} style={{ width: size, height: size, flexShrink: 0 }} contentFit="contain" cachePolicy="memory" alt=""
      accessible={false} aria-hidden importantForAccessibility="no-hide-descendants" />
  );
}
