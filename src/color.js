// Hue lights don't take hex codes. They take the color as a point (x, y) on
// the CIE 1931 chart, and the brightness separately. The bridge moves any
// point a light can't show to the nearest one it can.

// The white of sRGB (D65), for black, which has no color to point at
export const WHITE = { x: 0.3127, y: 0.329 };

// Undo sRGB's gamma, so the channels add up like light does
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

const round = (n) => Math.round(n * 10000) / 10000;

export function hexToXy(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Not a hex color: ${hex}`);

  const [r, g, b] = [0, 2, 4].map((i) => linear(parseInt(match[1].slice(i, i + 2), 16) / 255));

  // sRGB to CIE XYZ
  const X = r * 0.4124 + g * 0.3576 + b * 0.1805;
  const Y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const Z = r * 0.0193 + g * 0.1192 + b * 0.9505;

  const sum = X + Y + Z;
  if (sum === 0) return { ...WHITE };
  return { x: round(X / sum), y: round(Y / sum) };
}
