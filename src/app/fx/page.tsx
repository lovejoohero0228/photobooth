"use client";

// 반짝이(스티커) 효과 실험 페이지 (/fx). 세트는 두 개까지 동시에 겹쳐 쓰고, 세트마다 개수 · 종류 수 · 크기 · 퍼짐(ring → edge)을 따로 조절한다.
// 마음에 드는 값은 부스의 few / some / lots 단계로 저장한다(이 기기).
import { useEffect, useMemo, useRef, useState } from "react";
import { BACKDROPS, composeFlat, composeStory, composeStrip, developRaw, EFFECTS, RATIOS, stickerBoxes, type FxEntry, type LaidOut, type Ratio } from "@/lib/develop";
import { AMOUNTS, DEFAULT_AMOUNTS, DEFAULT_CFG, loadAmounts, resetAmounts, saveAmount, type Amount, type FxConfig } from "@/lib/fx";
import { FRAMES, getFrame } from "@/lib/frames";
import { makeSamplePhotos } from "@/lib/samples";
import { addTheme, clearLocalThemes, importThemes, isBuiltin, loadThemes, removeTheme, renameLocalTheme, suggestName, type Theme } from "@/lib/themes";

const slider: { key: "count" | "variety" | "over" | "size" | "spread"; label: string; min: number; max: number; step: number }[] = [
  { key: "count", label: "amount", min: 0, max: 120, step: 1 },
  { key: "variety", label: "kinds (different stickers)", min: 1, max: 24, step: 1 },
  { key: "over", label: "on the photo edge", min: 0, max: 16, step: 1 },
  { key: "size", label: "size", min: 0.4, max: 2.2, step: 0.05 },
  { key: "spread", label: "spread: ring → edge", min: 0, max: 1, step: 0.02 },
];

const chip = (on: boolean): React.CSSProperties => ({ fontSize: 13.5, letterSpacing: "0.06em", minHeight: 38, padding: "0 4px", color: on ? "#d9bf72" : undefined, opacity: on ? 1 : 0.65, borderBottom: on ? "1px solid #d9bf72" : "1px solid transparent" });

type Sel = { key: string; cfg: FxConfig; seed: number };

const CANVAS_W = 1080;
const heightFor = (r: Ratio) => (r === "9:16" ? 1920 : 1440);

/** 편집 모드: 미리보기 위에 스티커마다 잡을 수 있는 상자를 올려 두고, 끌면 그만큼 옮긴다 */
function DragLayer({ boxes, ratio, onStart, onMove }: { boxes: LaidOut[]; ratio: Ratio; onStart: (idx: number) => void; onMove: (idx: number, dx: number, dy: number, done: boolean) => void }) {
  const H = heightFor(ratio);
  const drag = useRef<{ idx: number; sx: number; sy: number; scale: number; bx: number; by: number } | null>(null);
  const [live, setLive] = useState<{ idx: number; dx: number; dy: number; bx: number; by: number } | null>(null);
  return (
    <div style={{ position: "absolute", inset: 0, touchAction: "none" }}>
      {boxes.map((b, idx) => {
        const l = live && live.idx === idx ? live : null;
        return (
          <div
            key={idx}
            onPointerDown={(e) => {
              const root = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
              drag.current = { idx, sx: e.clientX, sy: e.clientY, scale: CANVAS_W / root.width, bx: b.x, by: b.y };
              onStart(idx);
              e.currentTarget.setPointerCapture(e.pointerId);
              e.preventDefault();
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.idx !== idx) return;
              const dx = (e.clientX - d.sx) * d.scale;
              const dy = (e.clientY - d.sy) * d.scale;
              setLive({ idx, dx, dy, bx: d.bx, by: d.by });
              onMove(idx, dx, dy, false);
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              drag.current = null;
              if (!d || d.idx !== idx) return;
              onMove(idx, (e.clientX - d.sx) * d.scale, (e.clientY - d.sy) * d.scale, true);
              setLive(null);
            }}
            onPointerCancel={() => {
              drag.current = null;
              setLive(null);
            }}
            style={{
              position: "absolute",
              // 끄는 동안에는 잡은 순간의 자리 + 이동량으로 그린다(그 사이 자리가 다시 계산돼도 흔들리지 않게)
              left: `${(((l ? l.bx : b.x) + (l?.dx ?? 0)) / CANVAS_W) * 100}%`,
              top: `${(((l ? l.by : b.y) + (l?.dy ?? 0)) / H) * 100}%`,
              width: `${(b.w / CANVAS_W) * 100}%`,
              aspectRatio: `${b.w} / ${b.h}`,
              minWidth: 24,
              minHeight: 24,
              transform: "translate(-50%, -50%)",
              cursor: "grab",
              outline: l ? "1.5px solid #d9bf72" : "1px dashed rgba(255,255,255,0.45)",
              borderRadius: 3,
              background: l ? "rgba(217,191,114,0.18)" : "transparent",
            }}
          />
        );
      })}
    </div>
  );
}

function Preview({ strip, frameKey, tilt, bg, entries, ratio, label, onPick, children }: { strip: { blob: Blob; w: number; h: number }; frameKey: string; tilt: boolean; bg: string; entries: FxEntry[]; ratio: Ratio; label?: string; onPick?: () => void; children?: React.ReactNode }) {
  const [url, setUrl] = useState<string | null>(null);
  const k = JSON.stringify(entries);
  useEffect(() => {
    let alive = true;
    let u: string | null = null;
    const id = setTimeout(() => {
      void composeStory(strip.blob, bg, frameKey, ratio, tilt, JSON.parse(k) as FxEntry[])
        .then((b) => {
          if (!alive) return;
          u = URL.createObjectURL(b);
          setUrl(u);
        })
        .catch(() => undefined);
    }, 120);
    return () => {
      alive = false;
      clearTimeout(id);
      if (u) setTimeout(() => URL.revokeObjectURL(u!), 500);
    };
  }, [strip, frameKey, tilt, bg, k, ratio]);
  const ar = ratio === "9:16" ? "9 / 16" : "3 / 4";
  const body = (
    <div style={{ position: "relative" }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" style={{ width: "100%", display: "block", aspectRatio: ar, background: "#100e0c" }} />
      ) : (
        <div style={{ aspectRatio: ar, background: "#100e0c" }} />
      )}
      {children}
    </div>
  );
  if (!onPick) return body;
  return (
    <button onClick={onPick} style={{ display: "block", textAlign: "center", width: "100%" }}>
      {body}
      <span style={{ display: "block", fontSize: 11.5, letterSpacing: "0.06em", opacity: 0.7, marginTop: 4 }}>{label}</span>
    </button>
  );
}

export default function FxLab() {
  const [strip, setStrip] = useState<{ blob: Blob; w: number; h: number } | null>(null);
  const [sel, setSel] = useState<Sel[]>([{ key: "pink", cfg: DEFAULT_CFG, seed: 1 }]);
  const [active, setActive] = useState(0);
  const [bg, setBg] = useState("red-gingham");
  const [ratio, setRatio] = useState<Ratio>("3:4");
  /** 사진 레이아웃(컷 수) · 프레임 · 기울이기: 부스의 저장 화면과 같은 옵션 */
  const [layout, setLayout] = useState("four");
  const [framed, setFramed] = useState(false);
  const [tilt, setTilt] = useState(true);
  const [cuts, setCuts] = useState<HTMLCanvasElement[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [amounts, setAmounts] = useState(DEFAULT_AMOUNTS);
  const [themes, setThemes] = useState<Theme[]>([]);
  /** 스티커를 직접 잡고 옮기는 편집 모드 */
  const [editMode, setEditMode] = useState(false);
  const [boxes, setBoxes] = useState<LaidOut[]>([]);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void Promise.resolve().then(() => {
      setAmounts(loadAmounts());
      setThemes(loadThemes());
      setCuts(makeSamplePhotos().map((raw) => developRaw(raw)));
    });
  }, []);

  // 레이아웃이나 프레임 여부가 바뀌면 샘플 컷으로 사진을 다시 만든다 (부스와 같은 합성)
  useEffect(() => {
    if (!cuts) return;
    let alive = true;
    const fr = getFrame(layout);
    const use = cuts.slice(0, fr.count);
    const make = framed ? composeStrip(use, fr, new Date()).then((o) => ({ blob: o.full, w: o.w, h: o.h })) : composeFlat(use, layout);
    void make.then((o) => alive && setStrip(o));
    return () => {
      alive = false;
    };
  }, [cuts, layout, framed]);

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 1800);
  };
  const cur = sel[Math.min(active, sel.length - 1)];
  const pinKind = EFFECTS.find((e) => e.key === cur?.key)?.pins;
  const pins = !!pinKind;
  const entries: FxEntry[] = sel.map((s, i) => ({ key: s.key, cfg: s.cfg, seed: s.seed + i * 17 }));
  const activeIdx = Math.min(active, sel.length - 1);
  const activeEntry = entries[activeIdx];
  const activeKey = JSON.stringify(activeEntry);
  // 편집 모드: 지금 편집 중인 세트의 스티커 자리를 계산해 둔다 (옮긴 값 포함)
  useEffect(() => {
    let alive = true;
    if (!editMode || !strip || !activeKey || activeKey === "undefined") return;
    void stickerBoxes(JSON.parse(activeKey) as FxEntry, layout, ratio, strip.w, strip.h)
      .then((b) => alive && setBoxes(b))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [editMode, strip, layout, ratio, activeKey]);

  /** 세트 고르기: 두 개까지. 이미 고른 것을 누르면 빼고, 둘이 찬 상태에서 새로 누르면 먼저 고른 것을 밀어낸다 */
  function toggle(key: string) {
    setSel((list) => {
      if (list.some((s) => s.key === key)) return list.length > 1 ? list.filter((s) => s.key !== key) : list;
      const next = [...list, { key, cfg: list[list.length - 1]?.cfg ?? DEFAULT_CFG, seed: 1 }];
      return next.length > 2 ? next.slice(1) : next;
    });
    setActive(1);
  }
  const setCfg = (patch: Partial<FxConfig>) => setSel((list) => list.map((s, i) => (i === Math.min(active, list.length - 1) ? { ...s, cfg: { ...s.cfg, ...patch } } : s)));
  /** 끌기: 잡은 순간의 이동량을 기억해 두고, 끄는 만큼 더해 cfg.moves에 저장한다 */
  const baseMove = useRef<{ idx: number; mv: [number, number] } | null>(null);
  /** 지금 레이아웃에서 쓰는 이동량: 이 레이아웃용으로 저장한 것이 있으면 그것, 없으면 공통 값 */
  const effMoves = (c?: FxConfig) => c?.layoutMoves?.[layout] ?? c?.moves ?? {};
  const onStart = (idx: number) => {
    const mv = effMoves(cur?.cfg)[String(idx)] ?? [0, 0];
    baseMove.current = { idx, mv: [mv[0], mv[1]] };
  };
  const onMove = (idx: number, dx: number, dy: number) => {
    const b = baseMove.current;
    if (!b || b.idx !== idx) return;
    // 지금 고른 레이아웃에만 저장한다: 다른 레이아웃의 위치는 그대로
    const next = { ...effMoves(cur?.cfg), [String(idx)]: [Math.round(b.mv[0] + dx), Math.round(b.mv[1] + dy)] as [number, number] };
    setCfg({ layoutMoves: { ...(cur?.cfg.layoutMoves ?? {}), [layout]: next } });
  };
  const shuffle = () => setSel((list) => list.map((s, i) => (i === Math.min(active, list.length - 1) ? { ...s, seed: s.seed + 1 } : s)));

  // 아홉 가지 버전: 양(few/some/lots) × 퍼짐(ring / mid / edge). 지금 편집 중인 세트에만 적용해 보여 준다
  const variants = useMemo(
    () =>
      AMOUNTS.flatMap((a) =>
        [
          ["ring", 0.05],
          ["mid", 0.5],
          ["edge", 1],
        ].map(([name, sp]) => ({ a, name: name as string, cfg: { ...amounts[a], spread: sp as number } as FxConfig })),
      ),
    [amounts],
  );
  const others = sel.filter((_, i) => i !== Math.min(active, sel.length - 1));
  const json = JSON.stringify(sel.map((s) => ({ set: s.key, ...s.cfg })), null, 2);

  return (
    <main style={{ minHeight: "100dvh", padding: "16px 14px 60px", background: "#0b0a09", color: "#ede4d0", maxWidth: 600, margin: "0 auto" }}>
      <h1 style={{ fontSize: 16, letterSpacing: "0.1em", marginBottom: 4 }}>sparkle lab</h1>
      <p style={{ fontSize: 13, opacity: 0.65, marginBottom: 12, lineHeight: 1.5 }}>
        pick up to two sticker sets and a background, then adjust each set. save a set&rsquo;s values as few / some / lots — those are the three levels the booth offers.
      </p>

      <div ref={top} style={{ position: "sticky", top: 0, zIndex: 2, padding: "6px 0", background: "linear-gradient(#0b0a09 88%, transparent)" }}>
        <div style={{ width: ratio === "9:16" ? "min(44%, 200px)" : "min(56%, 260px)", margin: "0 auto" }}>
          {strip ? (
            <Preview strip={strip} frameKey={layout} tilt={tilt} bg={bg} entries={entries} ratio={ratio}>
              {editMode && !pins && <DragLayer boxes={boxes} ratio={ratio} onStart={onStart} onMove={onMove} />}
            </Preview>
          ) : <p style={{ textAlign: "center", opacity: 0.5, padding: 30 }}>loading…</p>}
        </div>
      </div>

      <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "16px 0 4px" }}>sticker sets (up to 2 at once)</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px" }}>
        {EFFECTS.map((e) => (
          <button key={e.key} onClick={() => toggle(e.key)} style={chip(sel.some((s) => s.key === e.key))}>
            {e.name}
          </button>
        ))}
      </div>

      <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "14px 0 4px" }}>background</h2>
      <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "4px 0 8px" }}>
        {BACKDROPS.map((b) => (
          <button key={b.key} onClick={() => setBg(b.key)} aria-label={b.name} style={{ flex: "none", width: 42, height: 42, backgroundImage: `url(${b.src})`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 2, boxShadow: bg === b.key ? "0 0 0 2px #0b0a09, 0 0 0 3.5px #d9bf72" : "0 0 0 1px rgba(237,228,208,0.22)" }} />
        ))}
      </div>
      <div style={{ display: "flex", gap: 16 }}>
        {RATIOS.map((r) => (
          <button key={r} onClick={() => setRatio(r)} style={chip(ratio === r)}>
            {r}
          </button>
        ))}
      </div>

      <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "14px 0 2px" }}>photo</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 14px", alignItems: "center" }}>
        {FRAMES.map((f) => (
          <button key={f.key} onClick={() => setLayout(f.key)} style={chip(layout === f.key)}>
            {f.count} {f.count === 1 ? "cut" : "cuts"}
          </button>
        ))}
        <span style={{ width: 14 }} />
        <button onClick={() => setFramed((v) => !v)} style={{ ...chip(framed), textDecoration: framed ? "none" : "line-through" }}>
          frame
        </button>
        <button onClick={() => setTilt((v) => !v)} style={{ ...chip(tilt), textDecoration: tilt ? "none" : "line-through" }}>
          tilt
        </button>
      </div>

      <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "16px 0 2px" }}>adjust</h2>
      {sel.length > 1 && (
        <div style={{ display: "flex", gap: 16 }}>
          {sel.map((s, i) => (
            <button key={s.key} onClick={() => setActive(i)} style={chip(i === Math.min(active, sel.length - 1))}>
              editing: {EFFECTS.find((e) => e.key === s.key)?.name}
            </button>
          ))}
        </div>
      )}
      {pinKind === "corners" && <p style={{ fontSize: 12.5, opacity: 0.6, lineHeight: 1.5, margin: "4px 0" }}>DEC sits on the top-left corner of the photo and 2026 on the bottom-right. only size applies.</p>}
      {pinKind === "center" && <p style={{ fontSize: 12.5, opacity: 0.6, lineHeight: 1.5, margin: "4px 0" }}>MERRY sits on the top edge of the photo and CHRISTMAS on the bottom edge, both centered. only size applies.</p>}
      {cur &&
        slider
          .filter((s) => !pins || s.key === "size")
          .map((s) => (
            <label key={s.key} style={{ display: "grid", gridTemplateColumns: "170px 1fr 44px", alignItems: "center", gap: 10, minHeight: 40, fontSize: 13 }}>
              <span style={{ opacity: 0.8 }}>{s.label}</span>
              <input type="range" min={s.min} max={s.max} step={s.step} value={cur.cfg[s.key] as number} onChange={(e) => setCfg({ [s.key]: Number(e.target.value) } as Partial<FxConfig>)} style={{ width: "100%", accentColor: "#d9bf72" }} />
              <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", opacity: 0.85 }}>{cur.cfg[s.key] as number}</span>
            </label>
          ))}
      {!pins && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0 16px", alignItems: "center", marginTop: 2 }}>
          <button onClick={shuffle} style={chip(false)}>
            ↻ shuffle
          </button>
          <button onClick={() => setEditMode((v) => !v)} style={chip(editMode)}>
            {editMode ? "done moving" : "✋ move stickers"}
          </button>
          {Object.keys(effMoves(cur?.cfg)).length > 0 && (
            <button onClick={() => setCfg({ layoutMoves: { ...(cur?.cfg.layoutMoves ?? {}), [layout]: {} } })} style={chip(false)}>
              reset {getFrame(layout).count}-cut positions ({Object.keys(effMoves(cur?.cfg)).length})
            </button>
          )}
        </div>
      )}
      {editMode && !pins && (
        <p style={{ fontSize: 12, opacity: 0.55, lineHeight: 1.5, margin: "2px 0 0" }}>
          drag any sticker on the preview. positions are saved separately for each layout — you are editing the <b>{getFrame(layout).count}-cut</b> layout.
          {FRAMES.filter((f) => Object.keys(cur?.cfg.layoutMoves?.[f.key] ?? {}).length > 0).length > 0 && ` custom positions: ${FRAMES.filter((f) => Object.keys(cur?.cfg.layoutMoves?.[f.key] ?? {}).length > 0).map((f) => `${f.count}-cut`).join(", ")}.`}
          {" "}everything is saved in the theme.
        </p>
      )}

      {!pins && cur && (
        <>
          <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "18px 0 4px" }}>save as a booth level</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0 18px" }}>
            {AMOUNTS.map((a: Amount) => (
              <button
                key={a}
                style={{ fontSize: 15, letterSpacing: "0.08em", minHeight: 44, color: "#d9bf72" }}
                onClick={() => {
                  saveAmount(a, cur.cfg);
                  setAmounts(loadAmounts());
                  flash(`saved as ${a}`);
                }}
              >
                set as {a}
              </button>
            ))}
            <button
              style={{ fontSize: 15, letterSpacing: "0.08em", minHeight: 44 }}
              onClick={() => {
                resetAmounts();
                setAmounts(loadAmounts());
                flash("levels reset to the defaults");
              }}
            >
              reset
            </button>
          </div>
          <p style={{ fontSize: 12, opacity: 0.6, minHeight: 18, marginTop: 2 }}>{msg ?? `current levels: few ${amounts.few.count} · some ${amounts.some.count} · lots ${amounts.lots.count} stickers`}</p>

          <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "18px 0 6px" }}>versions of the set you are editing — tap one to load it</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {strip &&
              variants.map((v) => (
                <Preview
                  key={`${v.a}-${v.name}`}
                  strip={strip}
                  frameKey={layout}
                  tilt={tilt}
                  bg={bg}
                  entries={[...others.map((o) => ({ key: o.key, cfg: o.cfg, seed: o.seed })), { key: cur.key, cfg: v.cfg, seed: cur.seed }]}
                  ratio="3:4"
                  label={`${v.a} · ${v.name}`}
                  onPick={() => {
                    setCfg(v.cfg);
                    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                />
              ))}
          </div>
        </>
      )}

      {/* 테마: 지금의 배경 + 효과(세트 · 설정 · 시드)를 하나로 묶어 고정한다. 저장한 값 그대로 같은 배치가 다시 만들어진다 */}
      <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "22px 0 4px" }}>themes</h2>
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
        <button
          style={{ fontSize: 13.5, opacity: 0.8, minHeight: 40 }}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(JSON.stringify(themes, null, 2));
              flash(`copied ${themes.length} themes`);
            } catch {
              flash("copy failed");
            }
          }}
        >
          export all (copy json)
        </button>
        <button
          style={{ fontSize: 13.5, opacity: 0.8, minHeight: 40 }}
          onClick={() => {
            const text = window.prompt("paste the themes json exported from another address");
            if (!text) return;
            try {
              const n = importThemes(text);
              setThemes(loadThemes());
              flash(n ? `imported ${n} themes` : "nothing new to import");
            } catch {
              flash("that is not valid themes json");
            }
          }}
        >
          import (paste json)
        </button>
      </div>
      <button
        style={{ fontSize: 15, letterSpacing: "0.08em", minHeight: 46, color: "#d9bf72" }}
        onClick={() => {
          const next = addTheme({ bg, ratio, tilt, effects: entries });
          setThemes(loadThemes());
          flash(`saved as ${next[next.length - 1].name}`);
        }}
      >
        save current look as a theme
      </button>
      {themes.length === 0 && <p style={{ fontSize: 12.5, opacity: 0.5, lineHeight: 1.5 }}>nothing yet. the background and every sparkle set you picked, with their exact placement, are saved together.</p>}
      <div style={{ display: "grid", gap: 2 }}>
        {themes.map((t) => (
          <div key={t.id} style={{ display: "grid", gridTemplateColumns: "1fr auto auto 40px", alignItems: "center", gap: 8 }}>
            <button
              style={{ textAlign: "left", padding: "7px 0", minHeight: 44 }}
              onClick={() => {
                setBg(t.bg);
                setRatio(t.ratio);
                setTilt(t.tilt);
                setSel(t.effects.map((e) => ({ key: e.key, cfg: e.cfg, seed: e.seed })));
                setActive(0);
                top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              <span style={{ fontSize: 14, letterSpacing: "0.06em" }}>{t.name}</span>
              <span style={{ display: "block", fontSize: 11.5, opacity: 0.55, marginTop: 2 }}>
                {t.bg} · {t.ratio} · {t.effects.map((e) => e.key).join(" + ") || "no sparkle"}
              </span>
            </button>
            <button
              style={{ fontSize: 12.5, opacity: 0.7 }}
              onClick={() => {
                const name = window.prompt("theme name", t.name)?.trim();
                if (!name) return;
                renameLocalTheme(t.id, name);
                setThemes((list) => list.map((x) => (x.id === t.id ? { ...x, name } : x)));
                if (isBuiltin(t.id)) flash("renamed — press publish to save it");
              }}
            >
              rename
            </button>
            <button
              style={{ fontSize: 12.5, opacity: 0.7 }}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(JSON.stringify(t, null, 2));
                  flash(`${t.name} json copied`);
                } catch {
                  flash("copy failed — select the text below");
                }
              }}
            >
              copy json
            </button>
            <button
              aria-label={`delete ${t.name}`}
              onClick={async () => {
                if (isBuiltin(t.id)) {
                  // 고정으로 올린 테마: 파일에서 빼려면 개발 서버에 다시 써 준다
                  const rest = themes.filter((x) => x.id !== t.id);
                  const res = await fetch("/api/themes", { method: "POST", body: JSON.stringify(rest.filter((x) => isBuiltin(x.id))) }).catch(() => null);
                  flash(res?.ok ? "removed from the app" : "only the dev server can remove published themes");
                  if (res?.ok) setTimeout(() => setThemes(loadThemes()), 800);
                } else {
                  removeTheme(t.id);
                  setThemes(loadThemes());
                }
              }}
              style={{ opacity: 0.5, fontSize: 16, minHeight: 44 }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      {themes.length > 0 && (
        <>
          <button
            style={{ fontSize: 15, letterSpacing: "0.08em", minHeight: 46, color: "#d9bf72" }}
            onClick={async () => {
              const res = await fetch("/api/themes", { method: "POST", body: JSON.stringify(themes) }).catch(() => null);
              if (res?.ok) {
                clearLocalThemes();
                flash("published — these now appear first in the background list for everyone");
                setTimeout(() => setThemes(loadThemes()), 800);
              } else flash("publishing only works on the dev server");
            }}
          >
            publish all themes to the app
          </button>
          <button
            style={{ fontSize: 13.5, letterSpacing: "0.06em", minHeight: 40, opacity: 0.8 }}
            onClick={() => {
              // 배경 + 효과로 이름을 새로 짓는다 (같은 이름은 번호를 붙인다)
              const named: Theme[] = [];
              for (const t of themes) named.push({ ...t, name: suggestName(t, named.map((x) => x.name)) });
              named.forEach((t) => renameLocalTheme(t.id, t.name));
              setThemes(named);
              flash("renamed from background + effects — press publish to save published ones");
            }}
          >
            auto-name all themes
          </button>
          <p style={{ fontSize: 12, opacity: 0.55, lineHeight: 1.5 }}>themes show up as backgrounds at the front of the booth&rsquo;s background list. publishing writes them into the code (src/lib/themes.data.json) so they work on every device — commit that file to ship them.</p>
        </>
      )}

      <pre style={{ marginTop: 18, padding: 12, fontSize: 12, lineHeight: 1.5, background: "rgba(255,255,255,0.05)", overflowX: "auto", userSelect: "text", WebkitUserSelect: "text" }}>{json}</pre>
    </main>
  );
}
