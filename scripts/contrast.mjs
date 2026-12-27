// WCAG contrast of the colour roles in src/theme.ts, as a Markdown table. Run: node scripts/contrast.mjs
// Exits with 1 when a pair is under its minimum (4.5 for text, 3 for input borders, icons and disabled labels).
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/theme.ts', import.meta.url), 'utf8');

function palette(name) {
  const block = source.match(new RegExp(`const ${name}(?:: Palette)? = \\{([\\s\\S]*?)\\n\\};`))[1];
  return Object.fromEntries([...block.matchAll(/^ {2}(\w+): '(#[0-9A-Fa-f]{6})'/gm)].map((m) => [m[1], m[2]]));
}

const channel = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS = [
  ['ink', 'page'], ['ink', 'surface'], ['ink', 'raised'],
  ['secondary', 'page'], ['secondary', 'surface'], ['secondary', 'raised'],
  ['muted', 'page'], ['muted', 'surface'],
  ['field', 'page', 3], ['field', 'surface', 3],
  ['onGreen', 'green'], ['greenText', 'page'], ['greenText', 'surface'], ['greenText', 'greenSoft'],
  ['onBlue', 'blue'], ['blueText', 'page'], ['blueText', 'surface'], ['blueText', 'blueSoft'],
  ['amberText', 'page'], ['amberText', 'surface'],
  ['red', 'page'], ['red', 'surface'], ['onRed', 'red'],
  ['page', 'ink'], ['onDisabled', 'disabled', 3],
  // The dark block, and the button outline on it.
  ['onBlock', 'block'], ['onBlockSecondary', 'block'], ['blockField', 'block', 3],
  ['onBlock', 'blockLine'],
  ['onBlock', 'blockDoctor'], ['onBlockDoctorSecondary', 'blockDoctor'], ['blockDoctorField', 'blockDoctor', 3],
  ['onBlock', 'blockDoctorLine'],
  // The ticket.
  ['onWarnGround', 'warnGround'], ['onWarnSecondary', 'warnGround'], ['warnField', 'warnGround', 3], ['onWarnGround', 'warnLine'],
  ['ink', 'offGround'], ['secondary', 'offGround'], ['red', 'offGround'], ['greenText', 'offGround'], ['amberText', 'offGround'],
  ['ink', 'offRaised'], ['secondary', 'offRaised'], ['greenText', 'offRaised'], ['amberText', 'offRaised'],
  // The medicine drawings.
  ['formLine', 'page', 3], ['formLine', 'formAccent', 3],
];

const themes = [palette('light'), palette('dark')];
let failed = 0;
const cell = (theme, fg, bg, min) => {
  if (!theme[fg] || !theme[bg]) throw new Error(`No colour "${fg}" or "${bg}" in src/theme.ts`);
  const ratio = contrast(theme[fg], theme[bg]);
  if (ratio < min) failed++;
  return `${(Math.floor(ratio * 10) / 10).toFixed(1)}${ratio < min ? ' ✗' : ''}`;
};

console.log('| Text on background | Light | Dark | Minimum |\n|---|---|---|---|');
for (const [fg, bg, min = 4.5] of PAIRS) {
  console.log(`| \`${fg}\` on \`${bg}\` | ${themes.map((t) => cell(t, fg, bg, min)).join(' | ')} | ${min} |`);
}
if (failed) {
  console.error(`\n${failed} pair(s) under the minimum.`);
  process.exit(1);
}
