import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { sys, useColors } from '@/theme';

/** "Dr. Arta Krasniqi" → "AK" */
export function initials(name: string) {
  const words = name.replace(/^(Dr\.|Farm\.|Prof\.)\s*/i, '').trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked.map((word) => word[0].toUpperCase()).join('');
}

/**
 * The person's own photo in a circle, or neutral initials: while there is none, while it loads and when it doesn't load.
 * In a row it is hidden from screen readers, because the name is beside it. `described`, for a photo that stands alone,
 * reads "Fotografia e Dr. Arta Krasniqi". Initials are never read.
 */
export function Avatar({ name, photo, size = 52, described }: {
  name: string;
  /** `id` keeps the photo on the phone while its short-lived link changes. */
  photo?: { url: string; id?: string };
  size?: 40 | 52 | 72 | 96;
  described?: boolean;
}) {
  const c = useColors();
  const [failed, setFailed] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  const circle = { width: size, height: size, borderRadius: size / 2 };
  const url = photo?.url;
  const shown = !!url && url === loaded && url !== failed;
  const speech = described && shown
    ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: `Fotografia e ${name}` }
    : { 'aria-hidden': true, importantForAccessibility: 'no-hide-descendants' as const };
  return (
    <View {...speech} style={[styles.center, circle, { backgroundColor: c.raised }]}>
      {shown ? null : (
        <Text allowFontScaling={false} style={{ ...sys.bold, fontSize: Math.round(size * 0.34), color: c.secondary }}>{initials(name)}</Text>
      )}
      {url && url !== failed ? (
        <Image source={{ uri: url, cacheKey: photo.id }} style={[styles.over, circle]} contentFit="cover" transition={120}
          onLoad={() => setLoaded(url)} onError={() => setFailed(url)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  over: { position: 'absolute', top: 0, start: 0 },
});
