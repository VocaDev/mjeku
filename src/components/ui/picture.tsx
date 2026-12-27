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
 * The person's own photo in a circle, or neutral initials until there is one (or when it doesn't load). Hidden from screen
 * readers: the name is beside it.
 */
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

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
