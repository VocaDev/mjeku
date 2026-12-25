// The two pictures of a row: a person and a medicine. Both are hidden from screen readers, because the name is beside them.
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { packColor, packShape } from '@/components/MedicinePack';
import { pack, radius, sys, useColors } from '@/theme';

/** "Dr. Arta Krasniqi" → "AK" */
export function initials(name: string) {
  const words = name.replace(/^(Dr\.|Farm\.|Prof\.)\s*/i, '').trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked.map((word) => word[0].toUpperCase()).join('');
}

/** The person's own photo in a circle, or neutral initials until there is one (or when it doesn't load). */
export function Avatar({ name, uri, size = 52 }: { name: string; uri?: string; size?: 40 | 52 | 72 }) {
  const c = useColors();
  const [failed, setFailed] = useState<string>();
  const circle = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={[styles.center, circle, { backgroundColor: c.raised }]}>
      {uri && uri !== failed ? (
        <Image source={{ uri }} style={circle} contentFit="cover" transition={120} onError={() => setFailed(uri)} />
      ) : (
        <Text allowFontScaling={false} style={{ ...sys.bold, fontSize: Math.round(size * 0.34), color: c.secondary }}>{initials(name)}</Text>
      )}
    </View>
  );
}

/**
 * The signature of Mjeku: a small drawn pack beside a medicine wherever one is listed. The colour comes from the name and
 * the shape from the form, the same as in the big `MedicinePack`, so a medicine always looks the same.
 */
export function PackThumb({ name, form, imageUrl, size = 40 }: {
  name: string;
  form: string;
  imageUrl?: string;
  /** 40 in normal rows, 32 in tight ones. */
  size?: 32 | 40;
}) {
  const c = useColors();
  const color = packColor(name);
  const shape = packShape(form);
  const u = size / 40;
  const face = { backgroundColor: pack.face, borderColor: color, borderWidth: 1.5 * u };
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants"
      style={[styles.center, styles.tile, { width: size, height: size, backgroundColor: c.raised }]}>
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={{ width: size, height: size }} contentFit="contain" />
      ) : shape === 'pen' ? (
        <View style={[styles.lying, { height: 13 * u }]}>
          <View style={[face, styles.window, { width: 23 * u, height: 13 * u, paddingLeft: 3 * u, borderTopLeftRadius: 4 * u, borderBottomLeftRadius: 4 * u }]}>
            <View style={{ width: 9 * u, height: 4 * u, borderRadius: 1, backgroundColor: color, opacity: 0.6 }} />
          </View>
          <View style={{ width: 9 * u, height: 11 * u, backgroundColor: color, borderTopRightRadius: 5 * u, borderBottomRightRadius: 5 * u }} />
        </View>
      ) : shape === 'inhaler' ? (
        <View style={styles.standing}>
          <View style={[face, { width: 18 * u, height: 22 * u, borderTopLeftRadius: 6 * u, borderTopRightRadius: 6 * u, overflow: 'hidden' }]}>
            <View style={{ height: 7 * u, backgroundColor: color }} />
          </View>
          <View style={{ width: 14 * u, height: 7 * u, backgroundColor: color, borderBottomLeftRadius: 4 * u, borderBottomRightRadius: 4 * u }} />
        </View>
      ) : (
        <View style={styles.lying}>
          <View style={[face, { width: 19 * u, height: 29 * u, borderRadius: 3 * u, overflow: 'hidden' }]}>
            <View style={{ height: 10 * u, backgroundColor: color }} />
            <View style={{ height: 3 * u, marginTop: 5 * u, marginHorizontal: 2.5 * u, borderRadius: 2, backgroundColor: color, opacity: 0.55 }} />
          </View>
          <View style={{ width: 4 * u, height: 26 * u, backgroundColor: color, opacity: 0.72, borderTopRightRadius: 3 * u, borderBottomRightRadius: 3 * u }} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tile: { borderRadius: radius.packThumb, borderCurve: 'continuous' },
  lying: { flexDirection: 'row', alignItems: 'center' },
  standing: { alignItems: 'center' },
  window: { justifyContent: 'center' },
});
