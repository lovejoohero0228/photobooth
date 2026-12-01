// 현상: 컷 한 장을 흑백 은염 톤으로 만들고, 고른 컷들을 검정 프레임 스트립으로 합친다.
// SVG를 거치지 않고 canvas에 직접 그린다 (iOS Safari에서 가장 안정적).

import { CELL_PX, CUT_ASPECT } from "./config";
import { frameGeometry, getFrame, type Frame } from "./frames";
import { applyBeauty } from "./beauty";
import { getTone, type Tone } from "./tone";
import type { FxConfig } from "./fx";
import type { Theme } from "./themes";

type Source = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

function sourceSize(src: Source) {
  if (src instanceof HTMLVideoElement) return { w: src.videoWidth, h: src.videoHeight };
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight };
  return { w: src.width, h: src.height };
}

/** 소스 가운데를 칸 비율로 잘라(object-fit: cover와 같은 계산) 색 그대로 옮긴 컷 */
/** mirror: 전면 카메라처럼 좌우를 뒤집어 저장한다. 촬영 중 미리보기가 거울이라, 찍힌 사진도 보던 모습 그대로 나오게 한다 */
export function rawCut(src: Source, zoom = 1, mirror = false): HTMLCanvasElement {
  const { w: sw, h: sh } = sourceSize(src);
  let cw = sw;
  let ch = sw / CUT_ASPECT;
  if (ch > sh) {
    ch = sh;
    cw = sh * CUT_ASPECT;
  }
  // 디지털 확대: 가운데를 더 좁게 잘라 쓴다
  cw /= zoom;
  ch /= zoom;
  const out = document.createElement("canvas");
  out.width = CELL_PX;
  out.height = Math.round(CELL_PX / CUT_ASPECT);
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  if (mirror) {
    ctx.translate(out.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, out.width, out.height);
  return out;
}

/** 흑백으로 현상한 컷 (잘라낸 컷에 톤을 입힌다) */
export function developRaw(raw: HTMLCanvasElement, toneArg?: Tone): HTMLCanvasElement {
  const tone = toneArg ?? getTone();
  const out = document.createElement("canvas");
  out.width = raw.width;
  out.height = raw.height;
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(raw, 0, 0);
  silver(ctx, out.width, out.height, tone);
  vignette(ctx, out.width, out.height, tone.vignette);
  return out;
}

export function developCut(src: Source, zoom = 1, tone?: Tone): HTMLCanvasElement {
  return developRaw(rawCut(src, zoom), tone);
}

/** 뷰티 → 색(채도) → 노출/대비 → 필름 입자 → 색조. ctx.filter는 iOS에서 불안정해 픽셀을 직접 만진다 */
function silver(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tone) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  applyBeauty(d, w, h, t);
  let s = (Math.random() * 2 ** 31) | 1;
  const rand = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296 - 0.5;
  };
  const inv = 1 / t.gamma;
  // 노출(gain) → 감마(중간 톤) → 대비 → 밝기
  const curve = (v: number) => {
    v *= t.gain;
    if (t.gamma !== 1) v = 255 * Math.pow(v > 255 ? 1 : v < 0 ? 0 : v / 255, inv);
    return (v - 128) * t.contrast + 128 + t.offset;
  };
  const mono = t.saturation === 0;
  const wr = 4 * t.warmth;
  const wg = 1 * t.warmth;
  const wb = -5 * t.warmth;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let r: number;
    let g: number;
    let b: number;
    let mid: number;
    if (mono) {
      r = g = b = curve(lum);
      mid = 1 - Math.abs(r - 128) / 160;
    } else {
      r = curve(lum + (d[i] - lum) * t.saturation);
      g = curve(lum + (d[i + 1] - lum) * t.saturation);
      b = curve(lum + (d[i + 2] - lum) * t.saturation);
      mid = 1 - Math.abs(0.299 * r + 0.587 * g + 0.114 * b - 128) / 160;
    }
    const n = rand() * t.grain * (0.5 + mid);
    r += n + wr;
    g += n + wg;
    b += n + wb;
    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
  ctx.putImageData(img, 0, 0);
}

function vignette(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  const g = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("could not open the image"));
    };
    img.src = url;
  });
}

function toBlob(c: HTMLCanvasElement, quality: number, type = "image/jpeg"): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("could not convert the image"))), type, quality));
}

function cssFont(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v ? `${v}, ${fallback}` : fallback;
}

/** 자간을 넓힌 글자 (ctx.letterSpacing은 구형 Safari에 없다) */
function spaced(ctx: CanvasRenderingContext2D, text: string, ax: number, y: number, tracking: number, align: "center" | "right" = "center") {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  let x = align === "right" ? ax - total : ax - total / 2;
  ctx.textAlign = "left";
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, y);
    x += widths[i] + tracking;
  });
}

/** 인화지 결: 인화한 스트립 전체에 얹는 아주 옅은 잡음 (/tone 페이지의 "as printed"도 같은 걸 쓴다) */
export function paperGrain(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = ctx.createPattern(noiseTile(12), "repeat")!;
  ctx.fillRect(0, 0, w, h);
}

function noiseTile(alpha: number) {
  const n = document.createElement("canvas");
  n.width = n.height = 128;
  const nctx = n.getContext("2d")!;
  const nd = nctx.createImageData(128, 128);
  for (let i = 0; i < nd.data.length; i += 4) {
    nd.data[i] = nd.data[i + 1] = nd.data[i + 2] = Math.random() * 255;
    nd.data[i + 3] = alpha;
  }
  nctx.putImageData(nd, 0, 0);
  return n;
}

export interface Developed {
  full: Blob;
  thumb: Blob;
  w: number;
  h: number;
}

/** 고른 컷들을 검정 프레임 세로 스트립으로 */
export async function composeStrip(cuts: HTMLCanvasElement[], frame: Frame, date: Date): Promise<Developed> {
  const g = frameGeometry(frame);
  const u = CELL_PX;
  const c = document.createElement("canvas");
  c.width = Math.round(g.w * u);
  c.height = Math.round(g.h * u);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";

  ctx.fillStyle = "#0c0b0a";
  ctx.fillRect(0, 0, c.width, c.height);

  g.cells.forEach((cell, i) => {
    const cut = cuts[i];
    if (cut) ctx.drawImage(cut, Math.round(cell.x * u), Math.round(cell.y * u), Math.round(cell.w * u), Math.round(cell.h * u));
  });

  // 아래 여백에 작게 찍힌 날짜: 사진 오른쪽 끝에 맞춘다
  const font = cssFont("--font-en", "sans-serif");
  try {
    await document.fonts.load(`400 ${Math.round(CELL_PX * 0.03)}px ${font}`);
  } catch {}
  ctx.fillStyle = "rgba(233,226,210,0.62)";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${Math.round(CELL_PX * 0.03)}px ${font}`;
  const ymd = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
  spaced(ctx, ymd, (g.cells[0].x + g.cells[0].w) * u, (g.footY + g.footH * 0.52) * u, CELL_PX * 0.008, "right");

  paperGrain(ctx, c.width, c.height);

  const full = await toBlob(c, 0.92);
  const ts = Math.min(1, 480 / Math.max(c.width, c.height));
  const t = document.createElement("canvas");
  t.width = Math.round(c.width * ts);
  t.height = Math.round(c.height * ts);
  const tctx = t.getContext("2d")!;
  tctx.imageSmoothingQuality = "high";
  tctx.drawImage(c, 0, 0, t.width, t.height);
  const thumb = await toBlob(t, 0.82);
  return { full, thumb, w: c.width, h: c.height };
}

// ───────────────────────────── 스토리용 배경 (3:4)

/** public/bg 의 사진 배경 */
export interface BackdropDef {
  key: string;
  name: string;
  src: string;
}
const bg = (key: string, name: string): BackdropDef => ({ key, name, src: `/bg/${key}.jpeg` });
export const BACKDROPS: BackdropDef[] = [
  bg("blue-stars", "sky stars"),
  bg("cream-wrinkled-dots", "wrinkle"),
  bg("taupe-lace", "lace"),
  bg("fir-lights", "tree"),
  bg("purple-dots", "purple"),
  bg("pink-knit", "knit"),
  bg("orange-linen", "orange"),
  bg("green-cross", "cross"),
  bg("red-pink-stripes", "candy"),
  bg("black-cream-dots", "polka"),
  bg("dusty-blue", "dusty"),
  bg("indigo-paper", "indigo"),
  bg("red-glitter", "glitter"),
  bg("lilac-fabric", "lilac"),
  bg("red-gingham", "gingham"),
];
export type Backdrop = string;

/** 배경 선택 줄의 앞쪽 순서(배경 키). 그 배경을 쓰는 테마가 있으면 일반 배경 대신 테마가 그 자리에 놓인다 */
export const FRONT_ORDER = ["cream-wrinkled-dots", "red-glitter", "indigo-paper", "lilac-fabric", "fir-lights", "taupe-lace", "pink-knit"];

export type Choice = { kind: "theme"; t: Theme } | { kind: "bg"; b: BackdropDef };

/** 선택 줄에 보여 줄 항목들: FRONT_ORDER 순서로 먼저, 나머지 테마, 나머지 배경 순. 테마가 쓰는 배경은 일반 배경으로 다시 나오지 않는다 */
export function orderedChoices(themes: Theme[]): Choice[] {
  const out: Choice[] = [];
  const usedThemes = new Set<string>();
  const usedBg = new Set<string>();
  for (const key of FRONT_ORDER) {
    const ts = themes.filter((t) => t.bg === key);
    if (ts.length) {
      for (const t of ts) {
        out.push({ kind: "theme", t });
        usedThemes.add(t.id);
      }
      usedBg.add(key);
    } else {
      const b = BACKDROPS.find((x) => x.key === key);
      if (b) {
        out.push({ kind: "bg", b });
        usedBg.add(key);
      }
    }
  }
  for (const t of themes) if (!usedThemes.has(t.id)) (out.push({ kind: "theme", t }), usedBg.add(t.bg));
  for (const b of BACKDROPS) if (!usedBg.has(b.key)) out.push({ kind: "bg", b });
  return out;
}

/** 저장 이미지 비율: 인스타 피드용 3:4, 스토리용 9:16 */
export type Ratio = "3:4" | "9:16";
export const RATIOS: Ratio[] = ["3:4", "9:16"];
const SW = 1080;
const heightOf = (r: Ratio) => (r === "9:16" ? 1920 : 1440);
/** 사진 그림자 (저장 이미지 기준 px) */
export const SHADOW = { blur: 26, x: 8, y: 14 };

const bgImages = new Map<string, Promise<HTMLImageElement>>();
function loadBackdrop(key: string): Promise<HTMLImageElement> {
  let p = bgImages.get(key);
  if (!p) {
    const def = BACKDROPS.find((b) => b.key === key);
    p = new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error("could not open the background"));
      img.src = def?.src ?? "";
    });
    p.catch(() => bgImages.delete(key));
    bgImages.set(key, p);
  }
  return p;
}

/** 캔버스를 꽉 채운다(cover). 사진 가운데를 기준으로 위아래를 잘라 비율에 맞춘다 */
async function paintBackdrop(ctx: CanvasRenderingContext2D, backdrop: Backdrop, ratio: Ratio) {
  const SH = heightOf(ratio);
  const img = await loadBackdrop(backdrop);
  const k = Math.max(SW / img.naturalWidth, SH / img.naturalHeight);
  const w = img.naturalWidth * k;
  const h = img.naturalHeight * k;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (SW - w) / 2, (SH - h) / 2, w, h);
}

function grainOver(ctx: CanvasRenderingContext2D, SH: number) {
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = ctx.createPattern(noiseTile(26), "repeat")!;
  ctx.fillRect(0, 0, SW, SH);
  ctx.globalCompositeOperation = "source-over";
}

function storyCanvas(ratio: Ratio) {
  const SH = heightOf(ratio);
  const c = document.createElement("canvas");
  c.width = SW;
  c.height = SH;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  return { c, ctx };
}

/** 배경만 (화면에서 사진 뒤에 깔 때 쓴다) */
export async function composeBackdrop(backdrop: Backdrop, ratio: Ratio): Promise<Blob> {
  const { c, ctx } = storyCanvas(ratio);
  await paintBackdrop(ctx, backdrop, ratio);
  return toBlob(c, 0.88);
}

/** 프레임을 뺀 사진: 컷은 제자리에 두고 프레임 자리는 투명한 빈 공간으로 둔다 (날짜도 없다) */
export async function composeFlat(cuts: HTMLCanvasElement[], frameKey: string): Promise<{ blob: Blob; w: number; h: number }> {
  const fr = getFrame(frameKey);
  const g = frameGeometry(fr);
  const u = CELL_PX;
  const c = document.createElement("canvas");
  c.width = Math.round(g.w * u);
  c.height = Math.round(g.h * u);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  g.cells.forEach((cell, i) => {
    if (cuts[i]) ctx.drawImage(cuts[i], Math.round(cell.x * u), Math.round(cell.y * u), Math.round(cell.w * u), Math.round(cell.h * u));
  });
  return { blob: await toBlob(c, 1, "image/png"), w: c.width, h: c.height };
}

/** 레이아웃별 최대 크기. 높이는 캔버스가 길어진 만큼(9:16) 같이 늘어난다 */
function storyBox(frameKey: string, ratio: Ratio) {
  const b = getFrame(frameKey).story;
  // 9:16은 세로로 길어도 사진은 3:4보다 조금 작게 놓는다 (여백이 더 많이 보이도록)
  return ratio === "9:16" ? { w: b.w * 0.86, h: b.h * 0.92 } : { w: b.w, h: b.h };
}

/** 저장 이미지에서 사진이 차지하는 폭의 비율 — 화면 미리보기도 같은 식으로 맞춘다.
 *  레이아웃마다 허용 크기가 달라, 컷이 적을수록 사진이 작고 배경 여백이 넓다 */
export function storyPhotoFrac(nw: number, nh: number, frameKey: string, ratio: Ratio) {
  const { w, h } = storyBox(frameKey, ratio);
  return Math.min((h * nw) / nh, w) / SW;
}

// ───────────────────────────── 반짝이(스티커) 효과

/** 시드를 주면 늘 같은 순서의 난수를 내는 간단한 생성기 */
function rng(seed: number) {
  let s = seed | 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** 배경 위에 흩뿌리는 스티커 세트. 스프라이트는 public/fx/<key>/ (scripts/cut-sprites.mjs로 오린 투명 PNG) */
export const EFFECTS: { key: string; name: string; /** 스프라이트 기본 폭(px, 1080 기준) */ baseW: number; /** 사진에 붙이는 고정 세트(양 · 배치 설정을 쓰지 않는다): corners = 모서리 두 곳, center = 위 또는 아래 가운데 */ pins?: "corners" | "center" }[] = [
  { key: "gold", name: "gold", baseW: 46 },
  { key: "blue", name: "blue", baseW: 34 },
  { key: "foil", name: "foil", baseW: 30 },
  { key: "jewels", name: "jewels", baseW: 44 },
  { key: "pink", name: "pink", baseW: 46 },
  { key: "emb", name: "embroidered", baseW: 52 },
  { key: "dec2026", name: "dec 2026", baseW: 0, pins: "corners" },
  { key: "xmas", name: "merry christmas", baseW: 0, pins: "center" },
];

interface SpriteSet {
  scale: number;
  sprites: { img: HTMLImageElement; w: number; h: number; ow: number }[];
}
const spriteSets = new Map<string, Promise<SpriteSet>>();
function loadSprites(key: string): Promise<SpriteSet> {
  let p = spriteSets.get(key);
  if (!p) {
    p = (async () => {
      const idx = (await (await fetch(`/fx/${key}/index.json`)).json()) as { scale: number; sprites: { f: string; w: number; h: number; ow: number }[] };
      const sprites = await Promise.all(
        idx.sprites.map(
          (s) =>
            new Promise<SpriteSet["sprites"][number]>((res, rej) => {
              const img = new Image();
              img.onload = () => res({ img, w: s.w, h: s.h, ow: s.ow });
              img.onerror = () => rej(new Error("could not open the effect"));
              img.src = `/fx/${key}/${s.f}`;
            }),
        ),
      );
      return { scale: idx.scale, sprites };
    })();
    p.catch(() => spriteSets.delete(key));
    spriteSets.set(key, p);
  }
  return p;
}

interface Placed {
  i: number;
  x: number;
  y: number;
  rot: number;
  size: number;
  flip: boolean;
  /** 사진 위에 얹는가(사진 가장자리에 걸친 것) */
  over: boolean;
}

/** 사진 둘레에 스티커 자리를 정한다. 같은 입력(세트·설정·시드·사진 크기)이면 늘 같은 배치라서 미리보기와 저장본이 같다.
 *  cfg.spread: 0이면 사진에 바짝 붙은 ring, 1이면 화면 가장자리까지 골고루(edge). 일부(cfg.over)는 사진 가장자리에 걸쳐 사진 위에 얹는다 */
function placeEffects(key: string, set: SpriteSet, SH: number, photo: { w: number; h: number }, cfg: FxConfig, seedIn: number): Placed[] {
  // 시드에는 세트와 사용자 시드만 쓴다. 레이아웃(사진 크기)이 바뀌어도 배치가 새로 섞이지 않고, 같은 배치가 사진에 맞춰 따라간다
  let seed = 7 + seedIn * 131;
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  const r = rng(seed);
  const cx = SW / 2;
  const cy = SH / 2;
  const hw = photo.w / 2;
  const hh = photo.h / 2;
  const baseW = EFFECTS.find((e) => e.key === key)?.baseW ?? 46;
  // 어떤 스티커를 쓸지: 세트를 시드로 섞어 variety개만 (레이아웃과 무관)
  const order = set.sprites.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const pool = order.slice(0, Math.max(1, Math.min(order.length, Math.round(cfg.variety))));
  const target = Math.round(cfg.count * (SH / 1440));
  const minGap = baseW * cfg.size * 1.5;
  const spread = Math.min(1, Math.max(0, cfg.spread));
  // 기준 사진(4컷): 스티커가 서로 너무 가까운지는 늘 이 기준으로 판단해서, 사진이 바뀌어도 어떤 스티커가 남는지가 변하지 않는다
  const frameFour = frameGeometry(getFrame("four"));
  const ref = storyPhotoSize(1000, 1000 * (frameFour.h / frameFour.w), "four", SH > 1500 ? "9:16" : "3:4");
  const refPos = (c: { uniform: boolean; ux: number; uy: number; ang: number; off: number }): [number, number] => {
    if (c.uniform) return [24 + c.ux * (SW - 48), 24 + c.uy * (SH - 48)];
    const ex = Math.cos(c.ang);
    const ey = Math.sin(c.ang);
    const t = Math.min(ref.w / 2 / Math.max(0.001, Math.abs(ex)), ref.h / 2 / Math.max(0.001, Math.abs(ey)));
    return [cx + ex * (t + c.off), cy + ey * (t + c.off)];
  };
  const out: Placed[] = [];
  const accepted: [number, number][] = [];
  const K = 14;
  /** 가장 가까운 이웃까지의 거리 (이웃이 없으면 아주 멀다) */
  const nearest = (x: number, y: number) => {
    let m = 1e9;
    for (const o of accepted) m = Math.min(m, Math.hypot(o[0] - x, o[1] - y));
    return m;
  };
  // 최선 후보 방식(Mitchell): 후보를 K개 뽑아, 이미 놓인 스티커와 가장 멀리 떨어진 것을 고른다. 무작위이면서도 뭉치지 않는다.
  // 후보마다 쓰는 난수의 개수는 늘 같아서, 레이아웃이 바뀌어도 어떤 스티커가 놓이는지는 변하지 않는다
  for (let n = 0; n < target; n++) {
    let best: { c: { uniform: boolean; ux: number; uy: number; ang: number; off: number }; pos: [number, number]; d: number } | null = null;
    for (let k = 0; k < K; k++) {
      const c = { uniform: r() < spread ** 1.6, ux: r(), uy: r(), ang: r() * Math.PI * 2, off: 6 + r() * (36 + spread * 360) };
      const pos = refPos(c);
      if (pos[0] < 16 || pos[1] < 16 || pos[0] > SW - 16 || pos[1] > SH - 16) continue;
      const d = nearest(pos[0], pos[1]);
      if (!best || d > best.d) best = { c, pos, d };
    }
    const sprite = pool[Math.floor(r() * pool.length)];
    const rot = (r() - 0.5) * 1.6;
    // 크기 편차는 작게: 0.92 ~ 1.12배 (더 크게 하고 싶으면 size 슬라이더로)
    const size = 0.92 + r() * 0.2;
    const flip = r() < 0.5;
    if (!best || best.d < minGap * 0.9) continue;
    accepted.push(best.pos);
    // 실제 위치: 같은 방향 · 같은 거리 비율로 지금 사진 둘레에 놓는다 (사진이 작으면 스티커도 사진 쪽으로 따라온다)
    let x = best.pos[0];
    let y = best.pos[1];
    if (!best.c.uniform) {
      const ex = Math.cos(best.c.ang);
      const ey = Math.sin(best.c.ang);
      const t = Math.min(hw / Math.max(0.001, Math.abs(ex)), hh / Math.max(0.001, Math.abs(ey)));
      x = cx + ex * (t + best.c.off);
      y = cy + ey * (t + best.c.off);
    }
    out.push({ i: sprite, x, y, rot, size, flip, over: false });
  }
  // 사진 가장자리에 걸치는 것: 사진 위에 얹힌다. 사진 모양에 따라 조금씩 달라져도 된다
  for (let e = 0; e < cfg.over; e++) {
    const side = Math.floor(r() * 4);
    const t = 0.1 + r() * 0.8;
    // 사진 가장자리 바깥 8px에서 안쪽 16%(최대)까지의 띠: 레퍼런스처럼 사진에 반쯤 걸치거나 사진 위로 올라온다
    const inward = -8 + r() * (0.16 * Math.min(photo.w, photo.h) + 8);
    const x = side === 0 ? cx - hw + inward : side === 1 ? cx + hw - inward : cx - hw + t * photo.w;
    const y = side === 2 ? cy - hh + inward : side === 3 ? cy + hh - inward : cy - hh + t * photo.h;
    out.push({ i: pool[Math.floor(r() * pool.length)], x, y, rot: (r() - 0.5) * 1.6, size: 0.95 + r() * 0.2, flip: r() < 0.5, over: true });
  }
  return out;
}

/** 스티커 한 겹을 그린다. layer: 사진 뒤(under) / 사진 위(over). 알파가 있는 캔버스에도 그대로 쓸 수 있다 */
/** 사진 안쪽 사진(프레임 말고 컷)의 모서리에 붙이는 DEC(왼쪽 위) · 2026(오른쪽 아래). 사진과 같이 기울어진다 */
async function drawPins(ctx: CanvasRenderingContext2D, SH: number, photo: { w: number; h: number }, geo: { frameKey: string; nw: number; nh: number; tilt: boolean }, size: number) {
  const load = (f: string) =>
    new Promise<{ img: HTMLImageElement; w: number; h: number }>((res, rej) => {
      const img = new Image();
      img.onload = () => res({ img, w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => rej(new Error("could not open the effect"));
      img.src = f;
    });
  const [dec, year] = await Promise.all([load("/fx/dec2026/dec/01.png"), load("/fx/dec2026/y2026/01.png")]);
  const g = frameGeometry(getFrame(geo.frameKey));
  const u = CELL_PX;
  const first = g.cells[0];
  const last = g.cells[g.cells.length - 1];
  // 스트립 이미지 픽셀 → 저장 이미지(사진 중심 기준) 픽셀
  const s = photo.w / geo.nw;
  const L = (px: number, py: number): [number, number] => [(px - geo.nw / 2) * s, (py - geo.nh / 2) * s];
  const cellW = first.w * u * s;
  const place = (sp: { img: HTMLImageElement; w: number; h: number }, corner: [number, number], widthFrac: number, rot: number, over: number, sx: 1 | -1) => {
    const w = cellW * widthFrac;
    const h = w * (sp.h / sp.w);
    // 모서리 쪽으로 over(0~1)만큼만 사진 안으로 들어오고 나머지는 밖으로 나가 "살짝 걸친" 모양이 된다
    const cx = corner[0] + sx * (0.5 - over) * w * -1;
    const cy = corner[1] + sx * (0.5 - over) * h * -1;
    ctx.save();
    ctx.translate(SW / 2, SH / 2);
    ctx.rotate(((geo.tilt ? -2 : 0) * Math.PI) / 180);
    ctx.translate(cx, cy);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(sp.img, -w / 2, -h / 2, w, h);
    ctx.restore();
  };
  place(dec, L(first.x * u, first.y * u), 0.72 * size, -7, 0.4, 1);
  place(year, L((last.x + last.w) * u, (last.y + last.h) * u), 0.84 * size, 5, 0.4, -1);
}

/** MERRY는 사진 위쪽 가장자리 가운데에, CHRISTMAS는 아래쪽 가장자리 가운데에 걸쳐 붙인다. 사진과 같이 기울어진다 */
async function drawCenterPin(ctx: CanvasRenderingContext2D, SH: number, photo: { w: number; h: number }, geo: { frameKey: string; nw: number; nh: number; tilt: boolean }, size: number) {
  const idx = (await (await fetch("/fx/xmas/index.json")).json()) as { sprites: { f: string; w: number; h: number; ow: number }[] };
  const load = (f: string) =>
    new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error("could not open the effect"));
      img.src = `/fx/xmas/${f}`;
    });
  const imgs = await Promise.all(idx.sprites.map((sp) => load(sp.f)));
  const g = frameGeometry(getFrame(geo.frameKey));
  const u = CELL_PX;
  const first = g.cells[0];
  const last = g.cells[g.cells.length - 1];
  const s = photo.w / geo.nw;
  const cellW = first.w * u * s;
  // 두 장은 원래 글자 크기 비율(ow)을 지킨다: CHRISTMAS가 컷 폭의 약 1.0배
  const maxOw = Math.max(...idx.sprites.map((sp) => sp.ow));
  const lx = (first.x * u + (first.w * u) / 2 - geo.nw / 2) * s;
  const place = (i: number, edgeY: number, up: boolean, rot: number) => {
    const sp = idx.sprites[i];
    if (!sp) return;
    const w = cellW * 1.0 * size * (sp.ow / maxOw);
    const h = w * (sp.h / sp.w);
    const ly = (edgeY - geo.nh / 2) * s;
    // 글자의 3분의 1 정도만 사진 안으로 들어오고 나머지는 사진 밖에 걸친다
    const cy = up ? ly - h * (0.5 - 0.33) : ly + h * (0.5 - 0.33);
    ctx.save();
    ctx.translate(SW / 2, SH / 2);
    ctx.rotate(((geo.tilt ? -2 : 0) * Math.PI) / 180);
    ctx.translate(lx, cy);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(imgs[i], -w / 2, -h / 2, w, h);
    ctx.restore();
  };
  place(0, first.y * u, true, -3);
  place(1, (last.y + last.h) * u, false, 2.5);
}

/** 한 세트의 스티커들이 놓일 최종 자리와 크기(px, 저장 이미지 좌표). 직접 옮긴 위치(cfg.moves)까지 반영한다 */
export interface LaidOut {
  i: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  flip: boolean;
}
async function layoutSprites(key: string, SH: number, photo: { w: number; h: number }, cfg: FxConfig, seed: number, frameKey: string): Promise<{ set: SpriteSet; items: LaidOut[] }> {
  const set = await loadSprites(key);
  const placed = placeEffects(key, set, SH, photo, cfg, seed);
  const baseW = (EFFECTS.find((e) => e.key === key)?.baseW ?? 46) * cfg.size;
  // 레이아웃별로 저장한 이동량이 있으면 그것을, 없으면 공통 이동량을 쓴다
  const moves = cfg.layoutMoves?.[frameKey] ?? cfg.moves;
  const items = placed.map((p, n) => {
    const sp = set.sprites[p.i];
    const w = baseW * p.size * (sp.ow / 46) ** 0.25;
    const mv = moves?.[String(n)];
    return { i: p.i, x: p.x + (mv ? mv[0] : 0), y: p.y + (mv ? mv[1] : 0), w, h: w * (sp.h / sp.w), rot: p.rot, flip: p.flip };
  });
  return { set, items };
}

/** 직접 옮길 수 있는 스티커들의 자리 (세트가 모서리 · 가운데 고정 세트면 빈 배열) */
export async function stickerBoxes(entry: FxEntry, frameKey: string, ratio: Ratio, nw: number, nh: number): Promise<LaidOut[]> {
  if (EFFECTS.find((e) => e.key === entry.key)?.pins) return [];
  const SH = heightOf(ratio);
  return (await layoutSprites(entry.key, SH, storyPhotoSize(nw, nh, frameKey, ratio), entry.cfg, entry.seed, frameKey)).items;
}

/** 스티커는 모두 사진 위(맨 위 겹)에 그린다. layer "under"는 더 이상 쓰지 않는다 */
async function drawEffects(ctx: CanvasRenderingContext2D, key: string, SH: number, photo: { w: number; h: number }, layer: "under" | "over", cfg: FxConfig, seed: number, geo: { frameKey: string; nw: number; nh: number; tilt: boolean }) {
  if (layer === "under") return;
  const pinKind = EFFECTS.find((e) => e.key === key)?.pins;
  if (pinKind) {
    await (pinKind === "center" ? drawCenterPin(ctx, SH, photo, geo, cfg.size) : drawPins(ctx, SH, photo, geo, cfg.size));
    return;
  }
  const { set, items } = await layoutSprites(key, SH, photo, cfg, seed, geo.frameKey);
  for (const p of items) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.flip) ctx.scale(-1, 1);
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.drawImage(set.sprites[p.i].img, -p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
}

/** 저장 이미지에서 사진이 차지하는 실제 크기(px) */
export function storyPhotoSize(nw: number, nh: number, frameKey: string, ratio: Ratio) {
  const box = storyBox(frameKey, ratio);
  const k = Math.min(box.h / nh, box.w / nw);
  return { w: nw * k, h: nh * k };
}

/** 미리보기용: 스티커만 그린 투명 이미지 두 장(사진 뒤 · 사진 위) */
export type FxEntry = { key: string; cfg: FxConfig; seed: number };

/** 겹치는 순서: 흩뿌리는 스티커가 먼저, 모서리 · 가운데에 붙이는 문구(dec 2026, merry christmas)가 가장 위 */
const byLayer = (effects: FxEntry[]) => [...effects].sort((a, b) => Number(!!EFFECTS.find((e) => e.key === a.key)?.pins) - Number(!!EFFECTS.find((e) => e.key === b.key)?.pins));

export async function composeEffectLayers(effects: FxEntry[], frameKey: string, ratio: Ratio, nw: number, nh: number, tilt: boolean): Promise<{ under: Blob; over: Blob }> {
  const SH = heightOf(ratio);
  const photo = storyPhotoSize(nw, nh, frameKey, ratio);
  const make = async (layer: "under" | "over") => {
    const { c, ctx } = storyCanvas(ratio);
    for (const e of byLayer(effects)) await drawEffects(ctx, e.key, SH, photo, layer, e.cfg, e.seed, { frameKey, nw, nh, tilt });
    return toBlob(c, 1, "image/png");
  };
  return { under: await make("under"), over: await make("over") };
}

/** 사진을 가운데 올린 3:4 이미지(tilt면 살짝 비스듬히). 배경 안에서 사진은 조금 작게 */
export async function composeStory(strip: Blob, backdrop: Backdrop, frameKey: string, ratio: Ratio, tilt = true, effects: FxEntry[] = []): Promise<Blob> {
  const SH = heightOf(ratio);
  const img = await loadImage(strip);
  const { c, ctx } = storyCanvas(ratio);
  await paintBackdrop(ctx, backdrop, ratio);

  const { w, h } = storyPhotoSize(img.naturalWidth, img.naturalHeight, frameKey, ratio);
  const geo = { frameKey, nw: img.naturalWidth, nh: img.naturalHeight, tilt };
  ctx.save();
  ctx.translate(SW / 2, SH * 0.5);
  ctx.rotate(((tilt ? -2 : 0) * Math.PI) / 180);
  // 작고 가까운 그림자 (프레임이 없으면 컷 모양대로 생긴다)
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = SHADOW.blur;
  ctx.shadowOffsetX = SHADOW.x;
  ctx.shadowOffsetY = SHADOW.y;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
  for (const e of byLayer(effects)) await drawEffects(ctx, e.key, SH, { w, h }, "over", e.cfg, e.seed, geo);

  grainOver(ctx, SH);
  return toBlob(c, 0.9);
}

export function stripFilename(date = new Date(), tag = "", ext = "jpg") {
  const p = (n: number) => String(n).padStart(2, "0");
  return `photos-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${tag ? `-${tag}` : ""}.${ext}`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** 공유 시트가 되면 공유, 안 되면 false */
export async function shareBlob(blob: Blob, filename: string): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type });
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file] });
  } catch {
    // 사용자가 공유 시트를 닫은 경우도 여기로 온다
  }
  return true;
}

/** 저장: 바로 내려받는다. 다운로드가 막힌 앱 내 브라우저에서만 공유 시트를 쓰고, 그것도 안 되면 길게 눌러 저장하도록 안내 */
export async function saveImage(blob: Blob, filename: string, downloadBlocked: boolean): Promise<"done" | "longpress"> {
  if (!downloadBlocked) {
    downloadBlob(blob, filename);
    return "done";
  }
  return (await shareBlob(blob, filename)) ? "done" : "longpress";
}
