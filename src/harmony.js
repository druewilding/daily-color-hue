import { getPalette } from "daily-color";

// The ways of choosing colors that go with the day's color, from daily-color's palette
export const HARMONIES = [
  { key: "splitComplementary", name: "split complementary" },
  { key: "analogous", name: "analogous" },
  { key: "triadic", name: "triadic" },
  { key: "tetradic", name: "tetradic" },
];

// Picks a harmony from the color itself, so it looks random from day to day,
// but the same day always gets the same scene
export function chooseHarmony(hex) {
  let hash = 0x811c9dc5;
  for (const char of hex.toLowerCase()) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  }
  return HARMONIES[hash % HARMONIES.length];
}

// Spreads a harmony's colors over `count` lights. With more lights than
// colors they take turns; with fewer, they're picked evenly, so two lights on
// a tetradic day get the two colors either side, and one gets the opposite.
export function spread(colors, count) {
  if (count >= colors.length) return Array.from({ length: count }, (_, i) => colors[i % colors.length]);
  if (count === 1) return [colors[Math.floor(colors.length / 2)]];
  return Array.from({ length: count }, (_, i) => colors[Math.round((i * (colors.length - 1)) / (count - 1))]);
}

// The day's harmony, and a color from it for each of `count` lights
export function harmonyColors(hex, count) {
  const harmony = chooseHarmony(hex);
  return { name: harmony.name, colors: spread(getPalette(hex)[harmony.key], count) };
}
