// ScndHand letters, rebuilt from the wordmark (scndhand-wordmark-black.png):
// strokes ~44 units, 45-degree corner cuts ~40, x-height 170, ascender 255, cap 240.
// Coordinates are y-up from the baseline. Each glyph: { w, polys: [{ outer, holes }] }.
const T = 44, C = 40, X = 170, A = 255, CAP = 240;

// The logo S, traced from scndhand-s-black.png (900 px, y down) and scaled to `h`.
function logoS(h) {
  const k = h / 855, P = pts => pts.map(([x, y]) => [(x - 10) * k, (915 - y) * k]);
  return {
    w: 885 * k,
    polys: [
      { outer: P([[175, 60], [750, 60], [895, 215], [895, 400], [720, 400], [720, 235], [175, 235]]) },
      { outer: P([[10, 225], [175, 225], [175, 400], [10, 400]]) },
      { outer: P([[185, 385], [580, 385], [720, 553], [345, 560]]) },
      { outer: P([[720, 555], [895, 555], [895, 740], [720, 740]]) },
      { outer: P([[10, 565], [178, 565], [178, 735], [725, 735], [725, 915], [170, 915], [10, 750]]) },
    ],
  };
}

const box = (w) => [[T, T], [w - T, T], [w - T, X - T], [T, X - T]];

export const GLYPHS = {
  S: logoS(CAP),
  s: logoS(X),
  c: { w: 165, polys: [{ outer: [[C, X], [165, X], [165, X - T], [T, X - T], [T, T], [165, T], [165, 0], [C, 0], [0, C], [0, X - C]] }] },
  n: { w: 178, polys: [{ outer: [[0, 0], [0, X], [178 - C, X], [178, X - C], [178, 0], [178 - T, 0], [178 - T, X - T], [T, X - T], [T, 0]] }] },
  u: { w: 178, polys: [{ outer: [[0, X], [0, C], [C, 0], [178, 0], [178, X], [178 - T, X], [178 - T, T], [T, T], [T, X]] }] },
  d: { w: 208, polys: [{ outer: [[C, X], [208 - T, X], [208 - T, A], [208, A - T], [208, C], [208 - C, 0], [C, 0], [0, C], [0, X - C]], holes: [box(208)] }] },
  o: { w: 170, polys: [{ outer: [[C, X], [170 - C, X], [170, X - C], [170, C], [170 - C, 0], [C, 0], [0, C], [0, X - C]], holes: [box(170)] }] },
  H: { w: 217, polys: [{ outer: [[0, 0], [0, CAP], [46, CAP], [46, 142], [171, 142], [171, CAP], [217, CAP], [217, 0], [171, 0], [171, 98], [46, 98], [46, 0]] }] },
  l: { w: T, polys: [{ outer: [[0, 0], [0, A], [T, A - T], [T, 0]] }] },
  t: { w: 120, polys: [{ outer: [[C, 0], [0, C], [0, 215], [T, 215 - T], [T, X], [120, X], [120, X - T], [T, X - T], [T, T], [120, T], [120, 0]] }] },
  r: { w: 130, polys: [{ outer: [[0, 0], [0, X], [130 - C, X], [130, X - C], [130, X - 82], [130 - T, X - 82], [130 - T, X - T], [T, X - T], [T, 0]] }] },
  e: { w: 170, polys: [{ outer: [[C, X], [170 - C, X], [170, X - C], [170, 63], [T, 63], [T, T], [170, T], [170, 0], [C, 0], [0, C], [0, X - C]], holes: [[[T, 107], [170 - T, 107], [170 - T, X - T], [T, X - T]]] }] },
  a: { w: 170, polys: [{ outer: [[0, X], [170 - C, X], [170, X - C], [170, 0], [C, 0], [0, C], [0, 107], [170 - T, 107], [170 - T, X - T], [0, X - T]], holes: [[[T, T], [170 - T, T], [170 - T, 63], [T, 63]]] }] },
  y: { w: 178, polys: [{ outer: [[0, X], [0, C], [C, 0], [178 - T, 0], [178 - T, -26], [0, -26], [0, -40], [30, -70], [178 - C, -70], [178, -70 + C], [178, X], [178 - T, X], [178 - T, T], [T, T], [T, X]] }] },
  ",": { w: T, polys: [{ outer: [[0, 8], [0, T + 8], [T, T + 8], [T, -24], [8, -48], [8, 8]] }] },
  ".": { w: T, polys: [{ outer: [[0, 0], [0, T], [T, T], [T, 0]] }] },
};

export const ADVANCE = 34;   // gap between letters
export const SPACE = 90;     // word space

// ---------------------------------------------------------------- v2: letters as separate printed pieces
// Each wordmark letter split into its straight pieces (bars, uprights, cut corners), as they'd be printed.
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const PIECES = {
  S: logoS(CAP).polys.map(p => p.outer),
  c: [
    [[0, X - T], [T, X - T], [T, X], [C, X], [0, X - C]],        // top corner
    rect(T, X - T, 165, X),                                       // top bar
    rect(0, T, T, X - T),                                         // upright
    [[0, C], [C, 0], [T, 0], [T, T], [0, T]],                     // bottom corner
    rect(T, 0, 165, T),                                           // bottom bar
  ],
  n: [
    rect(0, 0, T, X - T),
    rect(0, X - T, 178 - T, X),
    [[178 - T, X - T], [178, X - T], [178, X - C], [178 - C, X], [178 - T, X]],
    rect(178 - T, 0, 178, X - T),
  ],
  d: [
    [[0, X - T], [T, X - T], [T, X], [C, X], [0, X - C]],
    rect(T, X - T, 208 - T, X),
    rect(0, T, T, X - T),
    [[0, C], [C, 0], [T, 0], [T, T], [0, T]],
    rect(T, 0, 208 - T, T),
    [[208 - T, 0], [208 - C, 0], [208, C], [208, A - T], [208 - T, A]],   // tall upright with its cut top and corner
  ],
  H: [rect(0, 0, 46, CAP), rect(46, 98, 171, 142), rect(171, 0, 217, CAP)],
};
export const PIECE_W = { S: logoS(CAP).w, c: 165, n: 178, d: 208, H: 217 };

GLYPHS.i = { w: T, polys: [{ outer: rect(0, 0, T, X) }, { outer: rect(0, X + 24, T, X + 24 + T) }] };
GLYPHS.g = { w: 178, polys: [{ outer: [[C, X], [178, X], [178, -70 + C], [178 - C, -70], [30, -70], [0, -40], [0, -26], [178 - T, -26], [178 - T, 0], [C, 0], [0, C], [0, X - C]], holes: [box(178)] }] };
