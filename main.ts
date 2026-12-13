// One Image: The Cat Is Innocent
// Keep the clue colour loud so the quiet culprit reads at a glance.
// A tiny self-contained rasterizer that paints a single poster-style
// scene and writes it as a 1024x1024 PNG. No randomness anywhere:
// every shape sits at a fixed coordinate, so each run is identical.

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ---------- canvas ----------

const SIZE = 1024; // final image edge, in pixels
const SS = 2; // supersampling factor, averaged down at the end
const W = SIZE * SS;
const H = SIZE * SS;
const pixels = new Uint8Array(W * H * 3);

type RGB = [number, number, number];

function hex(code: string): RGB {
  const n = parseInt(code.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Palette: warm room, orange tabby, one loud red.
const WALL_TOP = hex("#f9ecd2");
const WALL_LOW = hex("#f3dcb2");
const FLOOR = hex("#e9cb9d");
const FLOOR_LINE = hex("#cda873");
const SKIRT = hex("#fff6e3");
const OUTLINE = hex("#63351c");
const FUR = hex("#f2992e");
const FUR_DARK = hex("#d97a16");
const FUR_SHADE = hex("#e8891f");
const CREAM = hex("#fff1d6");
const PINK = hex("#f6a7b8");
const NOSE = hex("#e56b7f");
const CHEEK = hex("#f49a8a");
const PAINT = hex("#d92323");
const PAINT_DARK = hex("#b01616");
const PAINT_LIGHT = hex("#ef4b3a");
const CAN = hex("#3d7e8c");
const CAN_DARK = hex("#2c5f6b");
const CAN_RIM = hex("#cfd8da");
const FRAME = hex("#8a5a33");
const PICTURE_BG = hex("#cfe4e2");
const FISH = hex("#4d8f96");
const SHADOW = hex("#9a6b3d");
const WHITE = hex("#ffffff");

// Blend one supersampled pixel toward a colour.
function blend(px: number, py: number, col: RGB, alpha: number): void {
  if (px < 0 || py < 0 || px >= W || py >= H) return;
  const i = (py * W + px) * 3;
  pixels[i] = Math.round(pixels[i] + (col[0] - pixels[i]) * alpha);
  pixels[i + 1] = Math.round(pixels[i + 1] + (col[1] - pixels[i + 1]) * alpha);
  pixels[i + 2] = Math.round(pixels[i + 2] + (col[2] - pixels[i + 2]) * alpha);
}

// Run a shape test over its bounding box (coordinates in final pixels).
function paint(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  inside: (x: number, y: number) => boolean,
  col: RGB,
  alpha = 1,
): void {
  const x0 = Math.max(0, Math.floor(minX * SS));
  const x1 = Math.min(W - 1, Math.ceil(maxX * SS));
  const y0 = Math.max(0, Math.floor(minY * SS));
  const y1 = Math.min(H - 1, Math.ceil(maxY * SS));
  for (let py = y0; py <= y1; py++) {
    const y = (py + 0.5) / SS;
    for (let px = x0; px <= x1; px++) {
      const x = (px + 0.5) / SS;
      if (inside(x, y)) blend(px, py, col, alpha);
    }
  }
}

function ellipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: RGB,
  alpha = 1,
  rot = 0,
): void {
  const r = Math.max(rx, ry) + 2;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  paint(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const u = (dx * cos + dy * sin) / rx;
    const v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  }, col, alpha);
}

function polygon(points: Array<[number, number]>, col: RGB, alpha = 1): void {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  paint(minX, minY, maxX, maxY, (x, y) => {
    let hit = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        hit = !hit;
      }
    }
    return hit;
  }, col, alpha);
}

function rect(x: number, y: number, w: number, h: number, col: RGB, alpha = 1): void {
  polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], col, alpha);
}

// Thick line with round caps: the workhorse for limbs, tails, whiskers.
function capsule(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  col: RGB,
  alpha = 1,
): void {
  const half = width / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  paint(
    Math.min(x1, x2) - half - 2,
    Math.min(y1, y2) - half - 2,
    Math.max(x1, x2) + half + 2,
    Math.max(y1, y2) + half + 2,
    (x, y) => {
      let t = ((x - x1) * dx + (y - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const ex = x - (x1 + t * dx);
      const ey = y - (y1 + t * dy);
      return ex * ex + ey * ey <= half * half;
    },
    col,
    alpha,
  );
}

// Stroke through a list of points, segment by segment.
function strokePath(
  points: Array<[number, number]>,
  width: number,
  col: RGB,
  alpha = 1,
): void {
  for (let i = 0; i + 1 < points.length; i++) {
    capsule(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], width, col, alpha);
  }
}

// Points along an elliptical arc, angles in degrees.
function arcPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fromDeg: number,
  toDeg: number,
  steps = 28,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const a = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return pts;
}

// An ellipse with a dark rim: draw the rim first, then the fill inside.
function outlinedEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: RGB,
  rim = 7,
): void {
  ellipse(cx, cy, rx + rim, ry + rim, OUTLINE);
  ellipse(cx, cy, rx, ry, col);
}

// ---------- room ----------

function paintRoom(): void {
  // Wall: gentle vertical gradient.
  for (let py = 0; py < H; py++) {
    const t = py / H;
    const col: RGB = [
      Math.round(WALL_TOP[0] + (WALL_LOW[0] - WALL_TOP[0]) * t),
      Math.round(WALL_TOP[1] + (WALL_LOW[1] - WALL_TOP[1]) * t),
      Math.round(WALL_TOP[2] + (WALL_LOW[2] - WALL_TOP[2]) * t),
    ];
    for (let px = 0; px < W; px++) blend(px, py, col, 1);
  }

  // Floorboards below the skirting line.
  rect(0, 706, SIZE, SIZE - 706, FLOOR);
  for (const y of [756, 818, 888, 964]) {
    capsule(-10, y, SIZE + 10, y, 5, FLOOR_LINE, 0.65);
  }
  // Short staggered seams between boards.
  const seams: Array<[number, number, number]> = [
    [180, 706, 756], [640, 706, 756], [420, 756, 818], [880, 756, 818],
    [140, 818, 888], [700, 818, 888], [520, 888, 964], [920, 888, 964],
    [300, 964, 1024], [780, 964, 1024],
  ];
  for (const [x, y1, y2] of seams) capsule(x, y1, x, y2, 5, FLOOR_LINE, 0.55);

  // Skirting board where wall meets floor.
  rect(0, 668, SIZE, 40, SKIRT);
  capsule(-10, 668, SIZE + 10, 668, 6, FLOOR_LINE, 0.8);
  capsule(-10, 706, SIZE + 10, 706, 6, FLOOR_LINE, 0.8);

  // One quiet framed fish, high on the wall, out of the joke's way.
  rect(742, 104, 196, 152, FRAME);
  rect(758, 120, 164, 120, PICTURE_BG);
  ellipse(832, 180, 52, 30, FISH);
  polygon([[876, 180], [908, 152], [908, 208]], FISH);
  ellipse(806, 170, 6, 6, WHITE);
  ellipse(807, 171, 3, 3, OUTLINE);
  strokePath(arcPoints(852, 180, 14, 22, -70, 70), 5, CAN_DARK, 0.7);
}

// ---------- the evidence ----------

function paintPuddleAndCan(): void {
  // Soft contact shadows first.
  ellipse(820, 858, 175, 38, SHADOW, 0.28);
  ellipse(756, 874, 168, 40, SHADOW, 0.22);

  // The spill: overlapping red blobs make one glossy puddle.
  ellipse(762, 862, 150, 42, PAINT);
  ellipse(678, 880, 76, 29, PAINT);
  ellipse(846, 880, 92, 32, PAINT);
  ellipse(732, 846, 86, 27, PAINT);
  ellipse(894, 850, 36, 14, PAINT);
  // Wet highlights so it reads as liquid, not a rug.
  ellipse(716, 854, 52, 10, PAINT_LIGHT, 0.85, -0.06);
  ellipse(806, 876, 38, 8, PAINT_LIGHT, 0.7, 0.05);
  ellipse(668, 874, 22, 6, WHITE, 0.35, -0.1);
  // Splatter droplets around the main pool.
  const drops: Array<[number, number, number]> = [
    [884, 902, 8], [922, 846, 6], [770, 820, 7], [606, 852, 6],
  ];
  for (const [x, y, r] of drops) ellipse(x, y, r, r * 0.72, PAINT);

  // Paint can knocked onto its side, mouth tipped toward the puddle.
  // Body: a slightly tapered cylinder lying horizontally.
  polygon([[724, 688], [902, 706], [902, 822], [724, 842]], OUTLINE);
  polygon([[730, 696], [896, 713], [896, 815], [730, 834]], CAN);
  // Cream label band wrapped around the middle.
  polygon([[786, 702], [852, 709], [852, 820], [786, 827]], CREAM);
  // A paint droplet printed on the label.
  polygon([[819, 730], [838, 766], [800, 766]], PAINT);
  ellipse(819, 772, 19, 20, PAINT);
  ellipse(812, 766, 6, 9, PAINT_LIGHT);
  // Closed end of the can, on the right.
  ellipse(898, 764, 26, 58, OUTLINE);
  ellipse(898, 764, 20, 52, CAN_DARK);
  ellipse(898, 764, 11, 38, CAN);
  // Open mouth on the left: metal rim, dark inside, red paint surface.
  ellipse(728, 765, 40, 82, OUTLINE);
  ellipse(728, 765, 34, 76, CAN_RIM);
  ellipse(726, 765, 27, 68, PAINT_DARK);
  ellipse(722, 772, 20, 56, PAINT);
  ellipse(716, 742, 8, 26, PAINT_LIGHT, 0.9);
  // A glossy stream running from the mouth down into the puddle.
  strokePath([[716, 818], [700, 842], [688, 858]], 30, PAINT);
  strokePath([[710, 820], [696, 842]], 9, PAINT_LIGHT, 0.8);
  // Red drips crawling over the can's side.
  strokePath([[756, 700], [752, 742], [754, 772]], 13, PAINT);
  ellipse(754, 782, 9, 12, PAINT);
  strokePath([[872, 716], [876, 748]], 10, PAINT);
  ellipse(877, 756, 7, 10, PAINT);
}

// One pawprint: a main pad with four toe beans fanned ahead of it.
// `angle` points the toes along the direction of travel.
function pawprint(cx: number, cy: number, angle: number, scale: number): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const place = (forward: number, side: number): [number, number] => [
    cx + (forward * cos - side * sin) * scale,
    cy + (forward * sin + side * cos) * scale,
  ];
  const [padX, padY] = place(0, 0);
  ellipse(padX, padY, 22 * scale, 19 * scale, PAINT, 1, angle);
  // Beans tucked close so the print merges into one paw silhouette
  // with four bumps, instead of five separate blobs.
  const toes: Array<[number, number]> = [
    [22, -24], [30, -9], [30, 9], [22, 24],
  ];
  for (const [f, s] of toes) {
    const [tx, ty] = place(f, s);
    ellipse(tx, ty, 11 * scale, 13 * scale, PAINT, 1, angle);
  }
}

// The trail: five bold prints arc through the clear foreground from
// the puddle's edge to just below the guilty paw. Toes point the way
// the cat travelled: out of the paint, toward its sitting spot.
function paintTrail(): void {
  const prints: Array<[number, number, number, number]> = [
    // x, y, heading in radians, scale
    [686, 934, -2.45, 0.88],
    [622, 950, -2.2, 0.98],
    [558, 960, -2.05, 1.06],
    [492, 956, -1.95, 1.04],
    [436, 938, -1.82, 0.96],
  ];
  for (const [x, y, angle, scale] of prints) pawprint(x, y, angle, scale);
}

// ---------- the accused ----------

function paintCat(): void {
  const cx = 345; // cat centre line; the can owns the right side

  ellipse(cx + 8, 866, 258, 40, SHADOW, 0.3);

  // Tail curled neatly around the feet, drawn before the body. The
  // curl sits high enough to leave the foreground clear for prints.
  const tailPath = arcPoints(cx + 6, 792, 238, 82, 24, 168, 40);
  strokePath(tailPath, 66, OUTLINE);
  strokePath(tailPath, 52, FUR);
  // Tail stripes: short strokes across the curl.
  for (const deg of [48, 74, 100, 126, 150]) {
    const a = (deg * Math.PI) / 180;
    const x = cx + 6 + 238 * Math.cos(a);
    const y = 792 + 82 * Math.sin(a);
    capsule(x - 4, y - 20, x + 4, y + 20, 15, FUR_DARK, 0.85);
  }

  // Haunches: two plump thighs the body sits between.
  outlinedEllipse(cx - 148, 726, 104, 128, FUR_SHADE);
  outlinedEllipse(cx + 148, 726, 104, 128, FUR_SHADE);
  // Haunch stripes.
  for (const s of [-1, 1]) {
    capsule(cx + s * 196, 664, cx + s * 168, 706, 15, FUR_DARK, 0.8);
    capsule(cx + s * 208, 724, cx + s * 178, 758, 15, FUR_DARK, 0.8);
  }

  // Body, upright and prim, with a cream belly.
  outlinedEllipse(cx, 618, 182, 228, FUR);
  ellipse(cx, 668, 112, 158, CREAM);
  // Shoulder shading so the chest feels round.
  ellipse(cx - 128, 560, 44, 110, FUR_SHADE, 0.55, 0.18);
  ellipse(cx + 128, 560, 44, 110, FUR_SHADE, 0.55, -0.18);

  // Hind foot peeking out on the left, toes politely together.
  outlinedEllipse(cx - 172, 852, 76, 36, FUR, 6);
  for (const dx of [-34, 0, 34]) {
    capsule(cx - 172 + dx, 832, cx - 172 + dx, 852, 6, OUTLINE, 0.75);
  }

  // Planted front leg on the right, ending in the guilty red paw.
  capsule(cx + 104, 624, cx + 118, 800, 82, OUTLINE);
  capsule(cx + 104, 624, cx + 118, 800, 68, FUR);
  capsule(cx + 96, 690, cx + 130, 690, 13, FUR_DARK, 0.8);
  // The paw itself: dipped solid red, planted squarely in front.
  outlinedEllipse(cx + 122, 838, 60, 40, PAINT, 6);
  ellipse(cx + 104, 826, 24, 12, PAINT_LIGHT, 0.85, -0.15);
  for (const dx of [-30, 2, 34]) {
    capsule(cx + 122 + dx, 814, cx + 122 + dx, 840, 7, PAINT_DARK, 0.9);
  }
  // One drip escaping the paw onto the floorboards.
  ellipse(cx + 168, 872, 12, 7, PAINT);
  ellipse(cx + 84, 880, 8, 5, PAINT);

  // Ears up, alert and blameless.
  const earL: Array<[number, number]> = [[cx - 178, 268], [cx - 156, 92], [cx - 28, 176]];
  const earR: Array<[number, number]> = [[cx + 178, 268], [cx + 156, 92], [cx + 28, 176]];
  for (const ear of [earL, earR]) {
    const gx = (ear[0][0] + ear[1][0] + ear[2][0]) / 3;
    const gy = (ear[0][1] + ear[1][1] + ear[2][1]) / 3;
    polygon(ear.map(([x, y]): [number, number] => [gx + (x - gx) * 1.07, gy + (y - gy) * 1.07]), OUTLINE);
    polygon(ear, FUR);
    polygon(
      ear.map(([x, y]): [number, number] => [gx + (x - gx) * 0.55, gy + (y - gy) * 0.55 + 16]),
      PINK,
    );
  }

  // Head: big, round, serenely composed.
  outlinedEllipse(cx, 338, 208, 176, FUR);
  // Forehead tabby stripes.
  capsule(cx - 52, 188, cx - 46, 240, 17, FUR_DARK, 0.9);
  capsule(cx, 180, cx, 236, 17, FUR_DARK, 0.9);
  capsule(cx + 52, 188, cx + 46, 240, 17, FUR_DARK, 0.9);
  // Cheek stripes.
  capsule(cx - 196, 372, cx - 150, 384, 14, FUR_DARK, 0.75);
  capsule(cx - 190, 414, cx - 148, 418, 14, FUR_DARK, 0.75);
  capsule(cx + 196, 372, cx + 150, 384, 14, FUR_DARK, 0.75);
  capsule(cx + 190, 414, cx + 148, 418, 14, FUR_DARK, 0.75);

  // Cream muzzle.
  ellipse(cx - 46, 434, 72, 50, CREAM);
  ellipse(cx + 46, 434, 72, 50, CREAM);

  // Rosy cheeks: the picture of innocence.
  ellipse(cx - 140, 424, 40, 23, CHEEK, 0.55);
  ellipse(cx + 140, 424, 40, 23, CHEEK, 0.55);

  // Eyes serenely closed: two calm arcs, tiny lash flicks outside.
  strokePath(arcPoints(cx - 88, 356, 44, 30, 195, 345), 12, OUTLINE);
  strokePath(arcPoints(cx + 88, 356, 44, 30, 195, 345), 12, OUTLINE);
  capsule(cx - 132, 338, cx - 150, 326, 9, OUTLINE);
  capsule(cx + 132, 338, cx + 150, 326, 9, OUTLINE);
  // Raised, blameless brows.
  strokePath(arcPoints(cx - 88, 318, 40, 22, 205, 335), 8, FUR_DARK, 0.85);
  strokePath(arcPoints(cx + 88, 318, 40, 22, 205, 335), 8, FUR_DARK, 0.85);

  // Pink nose and a tiny, slightly smug smile.
  polygon([[cx - 19, 406], [cx + 19, 406], [cx, 430]], NOSE);
  capsule(cx, 430, cx, 442, 7, OUTLINE);
  strokePath(arcPoints(cx - 24, 436, 26, 18, 15, 130), 8, OUTLINE);
  strokePath(arcPoints(cx + 28, 434, 30, 20, 40, 165), 8, OUTLINE);

  // Whiskers, fanned and unbothered.
  const whiskers: Array<[number, number, number, number]> = [
    [cx - 78, 420, cx - 212, 396],
    [cx - 82, 438, cx - 218, 438],
    [cx - 78, 456, cx - 206, 480],
    [cx + 78, 420, cx + 212, 396],
    [cx + 82, 438, cx + 218, 438],
    [cx + 78, 456, cx + 206, 480],
  ];
  for (const [x1, y1, x2, y2] of whiskers) capsule(x1, y1, x2, y2, 5, OUTLINE, 0.55);

  // The other front paw pressed to the chest: "who, me?"
  capsule(cx - 122, 656, cx - 46, 576, 80, OUTLINE);
  capsule(cx - 122, 656, cx - 46, 576, 66, FUR);
  outlinedEllipse(cx - 36, 562, 44, 38, CREAM, 6);
  for (const dx of [-18, 4, 26]) {
    capsule(cx - 36 + dx, 538, cx - 36 + dx, 560, 6, OUTLINE, 0.7);
  }
}

// ---------- finish: vignette, downsample, PNG ----------

function render(): Buffer {
  paintRoom();
  paintPuddleAndCan();
  paintCat();
  // Prints last: they sit on the foreground floorboards, in front of
  // everything, so the trail stays bold and unbroken.
  paintTrail();

  const raw = Buffer.alloc(SIZE * (1 + SIZE * 3));
  for (let y = 0; y < SIZE; y++) {
    const rowStart = y * (1 + SIZE * 3);
    raw[rowStart] = 0; // filter type: none
    for (let x = 0; x < SIZE; x++) {
      // Soft vignette pulls the eye to the middle of the scene.
      const dx = (x - SIZE / 2) / (SIZE / 2);
      const dy = (y - SIZE / 2) / (SIZE / 2);
      const shade = 1 - 0.13 * Math.max(0, dx * dx + dy * dy - 0.35);
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let sy = 0; sy < SS; sy++) {
          for (let sx = 0; sx < SS; sx++) {
            sum += pixels[((y * SS + sy) * W + x * SS + sx) * 3 + c];
          }
        }
        raw[rowStart + 1 + x * 3 + c] = Math.round((sum / (SS * SS)) * shade);
      }
    }
  }
  return encodePng(raw);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

function encodePng(raw: Buffer): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", render());
