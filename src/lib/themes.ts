// 테마: 배경 + 반짝이 효과(세트 · 설정 · 시드)를 하나로 묶어 고정해 둔 것. /fx 페이지에서 만들고, 부스의 저장 화면에서 한 번에 고른다.
// 효과의 배치는 (세트, 설정, 시드)로 정해지는 결정적 계산이라, 저장한 값 그대로 같은 위치가 다시 만들어진다.
import type { FxEntry, Ratio } from "./develop";
import { BACKDROPS } from "./develop";
import builtin from "./themes.data.json";

export interface Theme {
  id: string;
  name: string;
  /** 배치 계산 방식의 버전. 계산식을 바꾸면 올리고, 옛 버전은 따로 처리한다 */
  v: number;
  bg: string;
  ratio: Ratio;
  tilt: boolean;
  effects: FxEntry[];
}

/** 현재 배치 계산 방식의 버전 */
export const THEME_VERSION = 1;

/** 모든 사용자에게 기본으로 제공하는 테마(고정 배경). src/lib/themes.data.json 에 들어 있고, 개발 서버의 /fx 페이지에서 "publish"하면 자동으로 채워진다 */
export const BUILTIN_THEMES: Theme[] = builtin as unknown as Theme[];

const KEY = "pb.themes";

function readLocal(): Theme[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Theme[];
  } catch {}
  return [];
}

/** 기본 제공 테마 + 이 기기에서 만든 테마 */
export function loadThemes(): Theme[] {
  const ids = new Set(BUILTIN_THEMES.map((t) => t.id));
  return [...BUILTIN_THEMES, ...readLocal().filter((t) => !ids.has(t.id))];
}

export function isBuiltin(id: string) {
  return BUILTIN_THEMES.some((t) => t.id === id);
}

/** 이 기기에 저장해 둔 테마를 모두 지운다 (고정으로 올린 뒤 중복을 없앨 때) */
export function clearLocalThemes() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

export function loadLocalThemes(): Theme[] {
  return readLocal();
}

/** 효과 세트를 이름에 쓸 짧은 말로 */
const EFFECT_WORD: Record<string, string> = {
  gold: "gold",
  blue: "blue",
  foil: "foil",
  jewels: "jewels",
  pink: "pink",
  emb: "stitch",
  dec2026: "dec 2026",
  xmas: "xmas",
};

/** 배경 이름 + 효과 이름으로 지은 이름 (예: "gingham gold xmas"). 같은 이름이 있으면 뒤에 번호를 붙인다 */
export function suggestName(t: Pick<Theme, "bg" | "effects">, taken: string[] = []): string {
  const bg = BACKDROPS.find((b) => b.key === t.bg)?.name ?? t.bg;
  const fx = t.effects.map((e) => EFFECT_WORD[e.key] ?? e.key);
  const base = [bg, ...fx].join(" ");
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) if (!taken.includes(`${base} ${n}`)) return `${base} ${n}`;
}

/** 이 기기에 저장한 테마의 이름을 바꾼다 (고정으로 올린 테마는 목록 상태에서만 바꾸고 publish로 저장한다) */
export function renameLocalTheme(id: string, name: string) {
  const list = readLocal();
  if (!list.some((x) => x.id === id)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(list.map((x) => (x.id === id ? { ...x, name } : x))));
  } catch {}
}

/** 새 테마를 저장한다. 이름은 배경 + 효과로 자동으로 짓는다 */
export function addTheme(t: Omit<Theme, "id" | "name" | "v">): Theme[] {
  const list = readLocal();
  const all = [...BUILTIN_THEMES, ...list];
  const next = [...list, { ...t, id: `t${Date.now()}`, name: suggestName(t, all.map((x) => x.name)), v: THEME_VERSION }];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function removeTheme(id: string): Theme[] {
  const next = readLocal().filter((t) => t.id !== id);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/** 다른 주소(기기)에서 내보낸 테마 목록(JSON)을 이 기기에 합친다. 같은 id는 건너뛴다. 합쳐진 개수를 돌려준다 */
export function importThemes(json: string): number {
  const incoming = JSON.parse(json) as Theme | Theme[];
  const list = Array.isArray(incoming) ? incoming : [incoming];
  const have = new Set(loadThemes().map((t) => t.id));
  const add = list.filter((t) => t && t.id && t.bg && Array.isArray(t.effects) && !have.has(t.id));
  if (!add.length) return 0;
  try {
    localStorage.setItem(KEY, JSON.stringify([...readLocal(), ...add]));
  } catch {}
  return add.length;
}
