// The names in the bottom menu on Android: always whole, also on a narrow phone with very large text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { tabLabelSize } = await import('../src/lib/tabLabel.ts');

// How wide each name is in Onest SemiBold at size 1, measured from the font file.
const WIDE = {
  Rezervimet: 5.3, Verifikimet: 5.1, 'Të miat': 3.45, 'Mjekët': 3.21, Barnat: 3.15, Profili: 2.73,
  Sot: 1.62, Stoku: 2.75, Dita: 1.9, Java: 2.25, Orari: 2.34, Paneli: 2.86,
};
const roles = ['patient', 'pharmacy', 'doctor', 'admin'].map((role) => {
  const source = readFileSync(new URL(`../src/app/${role}/(tabs)/_layout.tsx`, import.meta.url), 'utf8');
  return { role, source, names: [...source.matchAll(/name: '[^']+', (?:title|label): '([^']+)'/g)].map((m) => m[1]) };
});

test('every role shows the names of all four tabs on Android', () => {
  for (const { role, source, names } of roles) {
    assert.equal(names.length, 4, role);
    assert.match(source, /<NativeTabs[^>]*labelVisibilityMode="labeled"/s, role);
  }
});

test('the names fit their tab at every text size, and grow when there is room', () => {
  for (const { role, names } of roles) {
    for (const width of [300, 320, 360, 393, 412]) {
      for (const fontScale of [0.85, 1, 1.15, 1.3, 1.5, 1.8, 2]) {
        const shown = tabLabelSize(names, 12, width, fontScale) * fontScale;
        for (const name of names) {
          assert.ok(WIDE[name] * shown <= width / 4, `${role}: ${name} at ${width}, text ${fontScale}`);
        }
      }
    }
  }
  const size = (role, width, fontScale) => tabLabelSize(roles.find((r) => r.role === role).names, 12, width, fontScale) * fontScale;
  assert.equal(size('pharmacy', 360, 1), 12);
  assert.ok(size('pharmacy', 360, 2) > 15 && size('admin', 360, 2) > 14);
  assert.equal(size('patient', 360, 2), 18);
});
