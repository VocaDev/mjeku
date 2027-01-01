// The picture of a medicine on its own page. A real photo, when a pharmacy or the admin added one (`imageUrl`); otherwise the
// drawing of its form. Lists always use the drawing (`FormIcon`), so every row looks alike.
import { Image } from 'expo-image';

import { FormIcon } from '@/components/ui';
import { radius } from '@/theme';

export type PackProps = {
  name: string;
  strength: string;
  form: string;
  /** @deprecated Not drawn any more: write it beside the picture (`rxLabel`). */
  rx?: boolean;
  imageUrl?: string;
  /** Of the photo, in points. The drawing is never larger than 92. */
  width?: number;
};

export function MedicinePack({ name, strength, form, imageUrl, width = 168 }: PackProps) {
  if (!imageUrl) return <FormIcon form={form} size={Math.min(92, width)} />;
  return (
    <Image source={{ uri: imageUrl }} contentFit="contain" accessibilityLabel={`Fotografia e ${name} ${strength}`}
      style={{ width, height: width, borderRadius: radius.control }} />
  );
}
