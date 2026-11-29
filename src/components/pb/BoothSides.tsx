// 부스 옆면: 위에서 봤을 때 모서리가 둥근 사각형이라, 정면에서는 양옆으로 갈수록 판자가 가늘어지고
// 그만큼 판자 수가 늘어나며 어두워진다. (판자 하나의 호 길이는 같고, 화면에 보이는 폭만 cos으로 줄어든다)
import css from "./Exterior.module.css";

/** 옆면이 차지하는 가로 폭(px)이자 곡면의 반지름. 오른쪽은 문과 세로 간판 때문에 보이는 폭이 좁다 */
const LEFT_W = 84;
const RIGHT_W = 54;
const PLANK = 12.13;
const COLORS = ["#7e532f", "#724926", "#845934", "#764c28", "#7d512d"];
const H = 458;
/** 크롬 밑판이 시작되는 높이 (Exterior.module.css의 .kick top) */
const KICK_TOP = 388;
/** 몸통 폭 */
const BODY_W = 328;
/** 크롬 밑판 높이 */
const KICK_H = 70;
/** 위에서 살짝 내려다본 시점: 양옆으로 갈수록 가로선이 위로 휘어 오른다. 0.22 = 시점 높이(기울기) */
const TILT = 0.22;
/** 밑판 상자를 휘어 오르는 만큼 위로 늘린 높이 */
const KICK_RISE = 22;

/** 몸통 x(px)에서 가로선이 위로 올라가는 양. 가운데는 0, 곡면이 시작되는 안쪽 경계에서 바깥 끝으로 갈수록 원의 호처럼 커진다 */
export function rise(x: number): number {
  if (x < LEFT_W) {
    const d = (LEFT_W - x) / LEFT_W; // 0(안쪽) → 1(바깥 끝)
    return TILT * LEFT_W * (1 - Math.sqrt(Math.max(0, 1 - d * d)));
  }
  const start = BODY_W - RIGHT_W;
  if (x > start) {
    const d = (x - start) / RIGHT_W;
    return TILT * RIGHT_W * (1 - Math.sqrt(Math.max(0, 1 - d * d)));
  }
  return 0;
}

/** x 범위를 촘촘히 나눈 점 목록 (양 끝 포함) */
function xs(x0: number, x1: number, step = 2): number[] {
  const out: number[] = [];
  for (let x = x0; x < x1; x += step) out.push(x);
  out.push(x1);
  return out;
}

const f1 = (n: number) => n.toFixed(2);

/** 몸통의 아랫선이 양옆에서 위로 휘어 오르는 clip-path */
export function bodyClip(): string {
  const bottom = xs(0, BODY_W).reverse().map((x) => `${f1(x)}px ${f1(458 - rise(x))}px`);
  return `polygon(0px 0px, ${BODY_W}px 0px, ${bottom.join(", ")})`;
}

/** 크롬 밑판 하나의 clip-path: 위·아래 선이 똑같이 휘어 오른다. xFrom..xTo는 몸통 기준 x, mirror면 요소가 좌우 반전되어 있다 */
export function kickClip(xFrom: number, xTo: number, mirror = false): string {
  const top: string[] = [];
  const bot: string[] = [];
  const w = xTo - xFrom;
  for (const x of xs(xFrom, xTo)) {
    const lx = mirror ? w - (x - xFrom) : x - xFrom;
    const r = rise(x);
    top.push(`${f1(lx)}px ${f1(KICK_RISE - r)}px`);
    bot.push(`${f1(lx)}px ${f1(KICK_RISE + KICK_H - r)}px`);
  }
  return `polygon(${top.join(", ")}, ${bot.reverse().join(", ")})`;
}

/** 나무 옆면 명암이 밑판 윗선(휘어 오른 선)까지만 덮도록 하는 clip-path. svg 안쪽 좌표 */
function woodShadeClip(side: "l" | "r", W: number): string {
  const pts: string[] = [];
  for (const lx of xs(0, W)) {
    const bodyX = side === "l" ? lx : BODY_W - W + lx;
    pts.push(`${f1(lx)}px ${f1(KICK_TOP - rise(bodyX))}px`);
  }
  return `polygon(0px 0px, ${W}px 0px, ${pts.reverse().join(", ")})`;
}

interface Plank {
  x0: number;
  x1: number;
  fill: string;
  /** 어둡게 덮을 정도 (0~1) */
  dark: number;
}

/** 빛은 정면에서 약간 왼쪽 위로 온다 (라디안) */
const LIGHT = 0.26;

/** 안쪽(곡면이 시작되는 곳)에서 바깥 끝까지의 판자들. x는 안쪽 기준 0 → SIDE_W.
 *  side: 왼쪽 옆면은 법선이 왼쪽으로 기울어 빛 쪽을 향하고, 오른쪽 옆면은 빛을 등진다 */
function planks(SIDE_W: number, offset: number, side: "l" | "r"): Plank[] {
  const out: Plank[] = [];
  const dTheta = PLANK / SIDE_W;
  for (let k = 0; k * dTheta < Math.PI / 2; k++) {
    const t0 = k * dTheta;
    const t1 = Math.min(Math.PI / 2, (k + 1) * dTheta);
    const mid = (t0 + t1) / 2;
    // 램버트: 면의 법선과 빛 방향이 이루는 각의 코사인. 약한 주변광을 더하고 감마로 대비를 세게 준다
    const ang = side === "l" ? mid - LIGHT : mid + LIGHT;
    const lit = Math.max(0, Math.cos(ang));
    const brightness = 0.09 + 0.91 * Math.pow(lit, 1.5);
    // 맨 바깥쪽은 주변이 가려져 한 번 더 어두워진다
    const edge = Math.pow(mid / (Math.PI / 2), 6);
    out.push({
      x0: SIDE_W * Math.sin(t0),
      x1: SIDE_W * Math.sin(t1),
      fill: COLORS[(k + offset) % COLORS.length],
      dark: Math.min(0.96, 1 - brightness + edge * 0.28),
    });
  }
  return out;
}

/** 같은 램버트 계산을 판자 단위가 아니라 연속으로 계산한 어둡기 (0~1). x는 안쪽에서 바깥으로 0 → SIDE_W */
function darkAt(SIDE_W: number, x: number, side: "l" | "r"): number {
  const theta = Math.asin(Math.min(1, Math.max(0, x / SIDE_W)));
  const ang = side === "l" ? theta - LIGHT : theta + LIGHT;
  const lit = Math.max(0, Math.cos(ang));
  const brightness = 0.09 + 0.91 * Math.pow(lit, 1.5);
  const edge = Math.pow(theta / (Math.PI / 2), 6);
  return Math.min(0.96, 1 - brightness + edge * 0.28);
}

/** 크롬처럼 매끈한 면용: 판자 경계 없이 이어지는 곡면 그라데이션 */
function smoothGradient(SIDE_W: number, side: "l" | "r"): string {
  const N = 48;
  const stops: string[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N; // CSS 그라데이션의 진행 방향(왼쪽 → 오른쪽) 위치
    // 곡면이 시작되는 안쪽 경계에서 떨어진 거리: 왼쪽 옆면은 안쪽이 오른쪽, 오른쪽 옆면은 안쪽이 왼쪽
    const fromInner = (side === "l" ? 1 - t : t) * SIDE_W;
    stops.push(`rgba(8,3,0,${darkAt(SIDE_W, fromInner, side).toFixed(3)}) ${(t * 100).toFixed(1)}%`);
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

const LEFT = planks(LEFT_W, 0, "l");
const RIGHT = planks(RIGHT_W, 2, "r");

function geometry(side: "l" | "r", list: Plank[], SIDE_W: number) {
  // 왼쪽 옆면은 안쪽이 오른쪽, 오른쪽 옆면은 안쪽이 왼쪽
  const X = (x: number) => (side === "l" ? SIDE_W - x : x);
  return list.map((p) => {
    const a = X(p.x0);
    const b = X(p.x1);
    const x = Math.min(a, b);
    const w = Math.abs(b - a);
    return { p, x, w };
  });
}

/** 아래층: 판자 색과 홈 */
function SideBase({ side, list, SIDE_W }: { side: "l" | "r"; list: Plank[]; SIDE_W: number }) {
  return (
    <svg className={side === "l" ? css.sideL : css.sideR} viewBox={`0 0 ${SIDE_W} ${H}`} style={{ width: SIDE_W }} height={H} preserveAspectRatio="none" aria-hidden="true">
      {geometry(side, list, SIDE_W).map(({ p, x, w }, i) => (
        <g key={i}>
          <rect x={x - 0.2} y={0} width={w + 0.4} height={H} fill={p.fill} />
          {/* 판자 사이 홈: 안쪽 경계마다 어두운 선 + 옆의 밝은 선 */}
          <rect x={side === "l" ? x + w - 0.5 : x - 0.1} y={0} width={0.7} height={H} fill="#1c0b02" opacity={0.75} />
          <rect x={side === "l" ? x + w - 1.2 : x + 0.6} y={0} width={0.6} height={H} fill="#f8c89d" opacity={0.16 * (1 - p.dark)} />
        </g>
      ))}
    </svg>
  );
}

/** 맨 위층: 곡면의 명암. 나뭇결 질감 위에 얹어야 질감에 씻기지 않는다 */
function SideShade({ side, list, SIDE_W }: { side: "l" | "r"; list: Plank[]; SIDE_W: number }) {
  return (
    <svg className={side === "l" ? css.sideL : css.sideR} viewBox={`0 0 ${SIDE_W} ${KICK_TOP}`} style={{ width: SIDE_W, height: KICK_TOP, pointerEvents: "none", clipPath: woodShadeClip(side, SIDE_W) }} height={KICK_TOP} preserveAspectRatio="none" aria-hidden="true">
      {geometry(side, list, SIDE_W).map(({ p, x, w }, i) => (
        <rect key={i} x={x - 0.2} y={0} width={w + 0.4} height={KICK_TOP} fill="#080300" opacity={p.dark} />
      ))}
    </svg>
  );
}

export default function BoothSides() {
  return (
    <>
      <SideBase side="l" list={LEFT} SIDE_W={LEFT_W} />
      <SideBase side="r" list={RIGHT} SIDE_W={RIGHT_W} />
      <div className={css.sideTexL} style={{ width: LEFT_W }} />
      <div className={css.sideTexR} style={{ width: RIGHT_W }} />
    </>
  );
}

/** 곡면의 명암. 아래 크롬 밑판 위에도 같은 곡률로 얹어서, 위쪽 나무 판넬과 이어져 휘어 보이게 한다 */
export function BoothShade() {
  return (
    <>
      <SideShade side="l" list={LEFT} SIDE_W={LEFT_W} />
      <SideShade side="r" list={RIGHT} SIDE_W={RIGHT_W} />
      {/* 크롬 밑판: 판자 경계 없이 매끈하게 이어지는 같은 곡률의 명암. 윗선·아랫선이 판넬과 똑같이 휘어 오른다 */}
      <div className={css.kickShade} style={{ left: 0, width: LEFT_W, background: smoothGradient(LEFT_W, "l"), clipPath: kickClip(0, LEFT_W) }} />
      <div className={css.kickShade} style={{ right: 0, width: RIGHT_W, background: smoothGradient(RIGHT_W, "r"), clipPath: kickClip(BODY_W - RIGHT_W, BODY_W) }} />
      <KickEdges />
    </>
  );
}

/** 몸통 맨 바깥 가장자리: 검은 배경으로 녹아들게 해 갈색 윤곽선이 남지 않도록. 다른 조명 겹보다 위(맨 마지막)에 둔다 */
export function BoothEdge() {
  return (
    <>
      <div className={css.edgeFade} style={{ left: 0 }} />
      <div className={css.edgeFade} data-r="true" style={{ right: 0 }} />
    </>
  );
}

/** 밑판의 윗면 모따기(밝은 선)와 아랫선 그림자: 곡선을 따라 그린다 */
function KickEdges() {
  const line = (x0: number, x1: number, dy: number) => xs(x0, x1, 2).map((x, i) => `${i ? "L" : "M"}${f1(x)} ${f1(KICK_TOP - rise(x) + dy)}`).join("");
  const lineB = (x0: number, x1: number) => xs(x0, x1, 2).map((x, i) => `${i ? "L" : "M"}${f1(x)} ${f1(KICK_TOP + KICK_H - rise(x))}`).join("");
  const ranges: [number, number][] = [
    [0, 136],
    [276, BODY_W],
  ];
  return (
    <svg className={css.kickEdges} viewBox={`0 0 ${BODY_W} 458`} width={BODY_W} height={458} aria-hidden="true">
      {ranges.map(([a, b], i) => (
        <g key={i} fill="none">
          <path d={line(a, b, 0)} stroke="#070504" strokeWidth="1.6" opacity="0.85" />
          <path d={line(a, b, 0.9)} stroke="#ffffff" strokeWidth="0.9" opacity="0.75" />
          <path d={lineB(a, b)} stroke="#050403" strokeWidth="1.6" opacity="0.9" />
        </g>
      ))}
    </svg>
  );
}
