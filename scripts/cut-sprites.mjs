// 반짝이 참고 이미지(public/effect/*.jpeg)에서 개별 스티커를 오려 내 투명 PNG 스프라이트로 만든다.
// 실행: playwright-core가 설치된 곳에서 ROOT=<레포 경로> node cut-sprites.mjs  (Google Chrome 필요. 레포 의존성에는 넣지 않았다)
// 결과: public/fx/<세트>/NN.png 와 public/fx/<세트>/index.json
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = process.env.ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SETS = [
  // key, 원본 파일, 스프라이트 하나의 최대 길이(px), 스토리 이미지에서의 배율, 최소 면적, T(배경과의 거리 기준), fill(속 빈 곳 메우기), group(모두 한 스프라이트로)
  { key: "gold", src: "public/effect/_ (35).jpeg", maxSide: 80, scale: 1.25, minArea: 40 },
  { key: "blue", src: "public/effect/0.jpeg", maxSide: 130, scale: 1.0, minArea: 250, T: 12, maxFrac: 0.6, edgeOk: true },
  { key: "foil", src: "public/effect/ESTRELLAS PNG.jpeg", maxSide: 120, scale: 1.0, minArea: 250, T: 18, maxFrac: 0.6, edgeOk: true },
  { key: "jewels", src: "public/effect/_ (42).jpeg", maxSide: 110, scale: 1.4, minArea: 100, T: 14 },
  { key: "pink", src: "public/effect/_ (43).jpeg", maxSide: 130, scale: 1.2, minArea: 40, T: 14 },
  // 자수 패치: 큰 8각 별과 노란 반짝이 세 개를 한 세트로
  { key: "emb", src: ["public/effect/_ (55).jpeg", "public/effect/yellow sparkle embroidered element.jpeg"], maxSide: 130, scale: 1.0, minArea: 600, T: 14, maxFrac: 0.7 },
  // 사진 모서리에 붙이는 두 장: DEC(왼쪽 위), 2026(오른쪽 아래). 각각 한 덩어리로 오린다
  // 투명 배경 무늬(체크무늬)가 그림에 구워져 있는 이미지: 체크의 두 색을 모두 배경으로 본다(bg2)
  { key: "xmas", src: "public/effect/Cheerful Christmas Wholesome PNG Sublimation Design Instant Download.jpeg", maxSide: 520, scale: 1, minArea: 100, T: 15, group: true, bg2: true, splitRows: true },
  { key: "dec2026/dec", src: "public/effect/_ (50).jpeg", maxSide: 400, scale: 1, minArea: 100, T: 10, group: true },
  { key: "dec2026/y2026", src: "public/effect/_ (48).jpeg", maxSide: 400, scale: 1, minArea: 100, T: 10, group: true },
];

const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const page = await browser.newPage();

for (const set of SETS) {
  const srcs = Array.isArray(set.src) ? set.src : [set.src];
  const all = { bg: [0, 0, 0], sprites: [], total: 0 };
  for (const src of srcs) {
  const b64 = fs.readFileSync(path.join(root, src)).toString("base64");
  const one = await page.evaluate(
    async ({ b64, maxSide, minArea, T: Tin, fill, group, maxFrac, edgeOk, bg2, splitRows }) => {
      const img = new Image();
      await new Promise((res) => {
        img.onload = res;
        img.src = "data:image/jpeg;base64," + b64;
      });
      const W = img.naturalWidth;
      const H = img.naturalHeight;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, W, H).data;
      // 배경색: 테두리 픽셀의 중앙값
      const med = (arr) => arr.sort((a, b) => a - b)[arr.length >> 1];
      const rs = [], gs = [], bs = [];
      for (let x = 0; x < W; x += 3) for (const y of [0, 1, H - 2, H - 1]) { const i = (y * W + x) * 4; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
      for (let y = 0; y < H; y += 3) for (const x of [0, 1, W - 2, W - 1]) { const i = (y * W + x) * 4; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
      const bg = [med(rs), med(gs), med(bs)];
      // 배경과의 거리 (bg2면 체크무늬의 두 색 중 가까운 쪽)
      const bgs = [bg];
      if (bg2) {
        const items = [];
        for (let x = 0; x < W; x += 2) for (const y of [0, 1, H - 2, H - 1]) { const i = (y * W + x) * 4; items.push([d[i], d[i + 1], d[i + 2]]); }
        for (let y = 0; y < H; y += 2) for (const x of [0, 1, W - 2, W - 1]) { const i = (y * W + x) * 4; items.push([d[i], d[i + 1], d[i + 2]]); }
        const lum = (c) => c[0] + c[1] + c[2];
        items.sort((a, b) => lum(a) - lum(b));
        const half = items.length >> 1;
        const mean = (arr) => [0, 1, 2].map((k) => arr.reduce((t, c) => t + c[k], 0) / arr.length);
        bgs.length = 0;
        bgs.push(mean(items.slice(0, half)), mean(items.slice(half)));
      }
      const dist = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) {
        const j = i * 4;
        let best = 1e9;
        for (const b of bgs) best = Math.min(best, Math.max(Math.abs(d[j] - b[0]), Math.abs(d[j + 1] - b[1]), Math.abs(d[j + 2] - b[2])));
        dist[i] = best;
      }
      // 마스크 = 거리가 일정 이상. 구멍(진주 가운데 등)은 메운다
      const T = Tin;
      const mask = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) mask[i] = dist[i] > T ? 1 : 0;
      // 검은 종이 조각처럼 배경과 비슷한 어두운 면은 가로 · 세로로 짧은 틈을 메워(closing) 한 덩어리로 만든다
      const forced = new Uint8Array(W * H);
      if (bg2) {
        const GAP_X = 50, GAP_Y = 18;
        for (let y = 0; y < H; y++) {
          let last = -1;
          for (let x = 0; x < W; x++) {
            if (!mask[y * W + x]) continue;
            if (last >= 0 && x - last > 1 && x - last <= GAP_X) for (let k = last + 1; k < x; k++) forced[y * W + k] = 1;
            last = x;
          }
        }
        for (let x = 0; x < W; x++) {
          let last = -1;
          for (let y = 0; y < H; y++) {
            if (!mask[y * W + x]) continue;
            if (last >= 0 && y - last > 1 && y - last <= GAP_Y) for (let k = last + 1; k < y; k++) forced[k * W + x] = 1;
            last = y;
          }
        }
        for (let i = 0; i < W * H; i++) if (forced[i]) mask[i] = 1;
      }
      // 가까운 조각을 한 덩어리로(팽창 2px)
      const dil = new Uint8Array(W * H);
      const R = 2;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!mask[y * W + x]) continue;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          const yy = y + dy, xx = x + dx;
          if (yy >= 0 && yy < H && xx >= 0 && xx < W) dil[yy * W + xx] = 1;
        }
      }
      // 연결 성분 라벨링
      const label = new Int32Array(W * H);
      const comps = [];
      let n = 0;
      const stack = [];
      for (let s = 0; s < W * H; s++) {
        if (!dil[s] || label[s]) continue;
        n++;
        let minX = W, minY = H, maxX = 0, maxY = 0, area = 0;
        stack.push(s);
        label[s] = n;
        while (stack.length) {
          const p = stack.pop();
          const x = p % W, y = (p / W) | 0;
          if (mask[p]) area++;
          if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
          for (const q of [p - 1, p + 1, p - W, p + W]) {
            if (q < 0 || q >= W * H) continue;
            if (q === p - 1 && x === 0) continue;
            if (q === p + 1 && x === W - 1) continue;
            if (dil[q] && !label[q]) { label[q] = n; stack.push(q); }
          }
        }
        comps.push({ id: n, minX, minY, maxX, maxY, area });
      }
      if (group && comps.length) {
        // 모든 조각을 한 덩어리로
        let mnX = W, mnY = H, mxX = 0, mxY = 0, ar = 0;
        for (const cp of comps) { mnX = Math.min(mnX, cp.minX); mnY = Math.min(mnY, cp.minY); mxX = Math.max(mxX, cp.maxX); mxY = Math.max(mxY, cp.maxY); ar += cp.area; }
        for (let i = 0; i < W * H; i++) if (label[i]) label[i] = 1;
        comps.length = 0;
        comps.push({ id: 1, minX: mnX, minY: mnY, maxX: mxX, maxY: mxY, area: ar });
      }
      const sprites = [];
      for (const cp of comps) {
        const bw = cp.maxX - cp.minX + 1, bh = cp.maxY - cp.minY + 1;
        if (cp.area < minArea) continue;
        if (!group) {
          if (!edgeOk && (cp.minX <= 1 || cp.minY <= 1 || cp.maxX >= W - 2 || cp.maxY >= H - 2)) continue; // 잘린 것
          if (bw > W * maxFrac || bh > H * maxFrac) continue; // 뭉친 큰 덩어리
          if (Math.max(bw, bh) / Math.min(bw, bh) > 4) continue; // 긴 선
        }
        const pad = 3;
        const x0 = cp.minX - pad, y0 = cp.minY - pad, w = bw + pad * 2, h = bh + pad * 2;
        // 이 성분의 마스크(구멍 메우기: 바깥에서 닿지 못하는 곳은 모두 안쪽)
        const m = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const gx = x0 + x, gy = y0 + y;
          if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue;
          const i = gy * W + gx;
          m[y * w + x] = label[i] === cp.id && (dist[i] > T * 0.55 || forced[i]) ? 1 : 0;
        }
        const outside = new Uint8Array(w * h);
        const st = [];
        for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); }
        for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
        while (st.length) {
          const p = st.pop();
          if (outside[p] || m[p]) continue;
          outside[p] = 1;
          const x = p % w, y = (p / w) | 0;
          if (x > 0) st.push(p - 1); if (x < w - 1) st.push(p + 1); if (y > 0) st.push(p - w); if (y < h - 1) st.push(p + w);
        }
        const oc = document.createElement("canvas");
        oc.width = w; oc.height = h;
        const octx = oc.getContext("2d");
        const od = octx.createImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const p = y * w + x;
          const gx = x0 + x, gy = y0 + y;
          if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue;
          const i = gy * W + gx;
          const inside = fill ? !outside[p] : !!m[p] || dist[i] > T * 0.4;
          if (!inside) continue;
          // 알파: 경계는 거리로 부드럽게, 안쪽(구멍 포함)은 1
          const ds = dist[i];
          const a = forced[i] || (m[p] && ds > T * 1.6) ? 1 : Math.min(1, Math.max(0, (ds - T * 0.4) / (T * 1.2)));
          const aa = outside[p] ? 0 : (m[p] || ds > T * 0.4 ? Math.max(a, m[p] ? 0.0 : 0) : 1);
          const j = i * 4;
          const alpha = Math.max(a, inside && !m[p] ? 1 : a);
          // 배경 색을 덜어 낸 원래 색(가장자리 하얀 테두리 제거)
          const k = Math.max(alpha, 0.001);
          const o = p * 4;
          od.data[o] = Math.max(0, Math.min(255, (d[j] - bg[0] * (1 - k)) / k));
          od.data[o + 1] = Math.max(0, Math.min(255, (d[j + 1] - bg[1] * (1 - k)) / k));
          od.data[o + 2] = Math.max(0, Math.min(255, (d[j + 2] - bg[2] * (1 - k)) / k));
          od.data[o + 3] = Math.round(alpha * 255);
          void aa;
        }
        octx.putImageData(od, 0, 0);
        // splitRows: 가운데의 가장 넓은 빈 가로 띠에서 위 · 아래 두 장으로 나눈다 (MERRY / CHRISTMAS)
        const pieces = [];
        if (splitRows) {
          const rowSum = new Float32Array(h);
          for (let y = 0; y < h; y++) { let t = 0; for (let x = 0; x < w; x++) t += od.data[(y * w + x) * 4 + 3]; rowSum[y] = t; }
          const lim = 255 * w * 0.012;
          let bestS = -1, bestE = -1, runS = -1;
          for (let y = Math.floor(h * 0.25); y < Math.floor(h * 0.75); y++) {
            if (rowSum[y] < lim) { if (runS < 0) runS = y; if (bestS < 0 || y - runS > bestE - bestS) { bestS = runS; bestE = y; } }
            else runS = -1;
          }
          const cut = bestS >= 0 ? Math.round((bestS + bestE) / 2) : Math.round(h / 2);
          pieces.push([0, cut], [cut, h]);
        } else pieces.push([0, h]);
        for (const [y0p, y1p] of pieces) {
          // 조각의 알파 bbox로 다시 자른다
          let t = y1p, b = y0p, l = w, r = 0;
          for (let y = y0p; y < y1p; y++) for (let x = 0; x < w; x++) if (od.data[(y * w + x) * 4 + 3] > 16) { if (y < t) t = y; if (y > b) b = y; if (x < l) l = x; if (x > r) r = x; }
          if (b < t) continue;
          const cw = r - l + 1, ch = b - t + 1;
          const sc = Math.min(1, maxSide / Math.max(cw, ch));
          const fc = document.createElement("canvas");
          fc.width = Math.max(1, Math.round(cw * sc));
          fc.height = Math.max(1, Math.round(ch * sc));
          const fctx = fc.getContext("2d");
          fctx.imageSmoothingQuality = "high";
          fctx.drawImage(oc, l, t, cw, ch, 0, 0, fc.width, fc.height);
          sprites.push({ w: fc.width, h: fc.height, ow: cw, oh: ch, png: fc.toDataURL("image/png") });
        }
      }
      return { bg, sprites, total: comps.length };
    },
    { b64, maxSide: set.maxSide, minArea: set.minArea, T: set.T ?? 22, fill: set.fill !== false, group: !!set.group, maxFrac: set.maxFrac ?? 0.4, edgeOk: !!set.edgeOk, bg2: !!set.bg2, splitRows: !!set.splitRows },
  );
  all.bg = one.bg;
  all.total += one.total;
  all.sprites.push(...one.sprites);
  }
  const out = all;
  const dir = path.join(root, "public/fx", set.key);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const list = out.sprites.map((s, i) => {
    const f = String(i + 1).padStart(2, "0") + ".png";
    fs.writeFileSync(path.join(dir, f), Buffer.from(s.png.split(",")[1], "base64"));
    return { f, w: s.w, h: s.h, ow: s.ow };
  });
  fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify({ scale: set.scale, sprites: list }));
  console.log(set.key, "bg", out.bg.join(","), "components", out.total, "→ sprites", list.length);
}
await browser.close();
