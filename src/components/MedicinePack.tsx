// A clean drawing of a medicine pack, made from the catalogue data (no product photos, which are copyrighted).
// The box colour comes from the name, so the same medicine always looks the same. If a pharmacy or the admin has
// uploaded a real photo (`imageUrl`), that is shown instead.
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { f } from '@/theme';

/** Flat, dark enough for white text (contrast 5:1 or more). Not the colours of any real brand. */
const BOX_COLORS = ['#0B7A4B', '#2450B0', '#A8442A', '#7A5A12', '#3F5560', '#8A2F5A'] as const;

export function packColor(name: string): string {
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return BOX_COLORS[hash % BOX_COLORS.length];
}

type Shape = 'box' | 'pen' | 'inhaler';

/** The silhouette follows the form: a pen for "stilolaps", an inhaler for "inhalator", a box for everything else. */
export function packShape(form: string): Shape {
  const text = form.toLowerCase();
  if (text.includes('stilolaps')) return 'pen';
  if (text.includes('inhalator')) return 'inhaler';
  return 'box';
}

export type PackProps = {
  name: string;
  strength: string;
  form: string;
  rx?: boolean;
  imageUrl?: string;
  /** Width of the drawing in points. */
  width?: number;
};

export function MedicinePack({ name, strength, form, rx, imageUrl, width = 168 }: PackProps) {
  const color = packColor(name);
  const shape = packShape(form);
  const label = `Paketimi i ${name} ${strength}`;
  // A pen lies down, so it is wide and short; the others stand.
  const height = shape === 'pen' ? width * 0.74 : width * 1.12;

  if (imageUrl) {
    return (
      <Image source={{ uri: imageUrl }} style={{ width, height, borderRadius: 14 }} contentFit="contain"
        accessibilityLabel={label} />
    );
  }

  const unit = width / 168;
  const nameSize = Math.max(11, Math.min(22, (width * 0.9) / Math.max(name.length, 8) * 1.9)) ;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}
      style={{ width: width + 14 * unit, height: height + 8 * unit, alignItems: 'center', justifyContent: 'center' }}>
      <View aria-hidden style={[st.shadow, { width: width * 0.9, height: 10 * unit, bottom: 0, borderRadius: 999 }]} />
      {shape === 'inhaler' ? (
        <View aria-hidden style={[st.mouthpiece, { width: width * 0.36, height: 20 * unit, backgroundColor: color, bottom: 4 * unit }]} />
      ) : null}
      <View style={[st.row, { height, marginBottom: shape === 'inhaler' ? 14 * unit : 0 }]} aria-hidden>
        <View style={[st.face, { width, height, borderColor: color }]}>
          <View style={[st.band, { backgroundColor: color, paddingHorizontal: 10 * unit, paddingVertical: 8 * unit }]}>
            <Text numberOfLines={2} style={[st.name, { fontSize: nameSize }]}>{name}</Text>
          </View>
          <View style={st.middle}>
            <Text style={[st.strength, { color, fontSize: 26 * unit }]} numberOfLines={1} adjustsFontSizeToFit>
              {strength}
            </Text>
            <Text style={[st.form, { fontSize: 13 * unit }]} numberOfLines={2}>{form}</Text>
          </View>
          {rx ? <Text style={[st.rx, { borderColor: color, color, fontSize: 12 * unit }]}>Rx</Text> : null}
          {shape === 'pen' ? <View style={[st.cap, { backgroundColor: color, width: 14 * unit }]} /> : null}
        </View>
        {shape === 'box' ? <View style={[st.side, { width: 14 * unit, height: height - 8 * unit, backgroundColor: color }]} /> : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  face: { backgroundColor: '#FFFFFF', borderWidth: 2, borderRadius: 10, borderCurve: 'continuous', overflow: 'hidden' },
  band: { justifyContent: 'center', minHeight: 44 },
  name: { fontFamily: f.display, color: '#FFFFFF', textTransform: 'uppercase', lineHeight: undefined },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, gap: 2 },
  strength: { fontFamily: f.display, fontWeight: '700' },
  form: { color: '#3A4640', textAlign: 'center' },
  rx: { position: 'absolute', right: 8, bottom: 8, borderWidth: 1.5, borderRadius: 4, paddingHorizontal: 5, fontWeight: '700' },
  cap: { position: 'absolute', right: 0, top: 0, bottom: 0 },
  side: { opacity: 0.78, borderTopRightRadius: 8, borderBottomRightRadius: 8, borderCurve: 'continuous' },
  shadow: { position: 'absolute', backgroundColor: 'rgba(22,36,30,0.12)' },
  mouthpiece: { position: 'absolute', borderBottomLeftRadius: 8, borderBottomRightRadius: 8, borderCurve: 'continuous' },
});
