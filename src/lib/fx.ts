// 반짝이(스티커) 효과 설정: 어떤 세트를, 얼마나, 어떻게 흩뿌릴지. /fx 페이지에서 만져 보고, 부스의 few / some / lots 세 단계에 저장한다.

export interface FxConfig {
  /** 흩뿌리는 스티커 개수(3:4 기준. 9:16은 길이만큼 늘어난다) */
  count: number;
  /** 세트의 스티커 중 서로 다른 것을 몇 종류만 쓸지 (적을수록 단출하다) */
  variety: number;
  /** 사진 가장자리에 걸쳐 사진 위에 얹는 개수 */
  over: number;
  /** 크기 배율 (1 = 기본) */
  size: number;
  /** 퍼짐: 0 = 사진에 바짝 붙은 ring, 1 = 화면 가장자리까지 골고루(edge) */
  spread: number;
  /** 직접 옮긴 스티커: 번호 → [가로, 세로] 이동량(저장 이미지 px). 비어 있으면 자동 배치 그대로 */
  moves?: Record<string, [number, number]>;
  /** 레이아웃(one · two · three · four)별로 따로 저장한 이동량. 있으면 그 레이아웃에서는 moves 대신 이걸 쓴다 */
  layoutMoves?: Record<string, Record<string, [number, number]>>;
}

export type Amount = "few" | "some" | "lots";
export const AMOUNTS: Amount[] = ["few", "some", "lots"];

export const DEFAULT_AMOUNTS: Record<Amount, FxConfig> = {
  // 레퍼런스처럼 사진에 바짝 붙이고, 일부는 사진 위로 올라온다
  few: { count: 7, variety: 3, over: 5, size: 1.1, spread: 0.1 },
  some: { count: 16, variety: 6, over: 9, size: 1, spread: 0.3 },
  lots: { count: 44, variety: 12, over: 10, size: 0.9, spread: 0.85 },
};

/** 새로 고른 세트의 기본 설정 */
export const DEFAULT_CFG: FxConfig = DEFAULT_AMOUNTS.some;

const KEY = "pb.fx.amounts";

export function loadAmounts(): Record<Amount, FxConfig> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Record<Amount, Partial<FxConfig>>>;
      return {
        few: { ...DEFAULT_AMOUNTS.few, ...saved.few },
        some: { ...DEFAULT_AMOUNTS.some, ...saved.some },
        lots: { ...DEFAULT_AMOUNTS.lots, ...saved.lots },
      };
    }
  } catch {}
  return DEFAULT_AMOUNTS;
}

export function saveAmount(a: Amount, cfg: FxConfig) {
  try {
    const cur = loadAmounts();
    localStorage.setItem(KEY, JSON.stringify({ ...cur, [a]: cfg }));
  } catch {}
}

export function resetAmounts() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
