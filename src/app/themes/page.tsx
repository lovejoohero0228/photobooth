"use client";

// 테마 갤러리 (/themes): 저장해 둔 테마 전부와, 어울리는 배경 + 반짝이 조합 제안을 한눈에 본다.
// 제안은 "save"로 내 테마에 담고, /fx 에서 다듬은 뒤 publish 하면 앱에 고정된다.
import { useEffect, useMemo, useState } from "react";
import { BACKDROPS, composeStory, composeStrip, developRaw, EFFECTS, type FxEntry, type Ratio } from "@/lib/develop";
import { DEFAULT_AMOUNTS, type FxConfig } from "@/lib/fx";
import { getFrame } from "@/lib/frames";
import { makeSamplePhotos } from "@/lib/samples";
import { addTheme, loadThemes, suggestName, type Theme } from "@/lib/themes";

const some: FxConfig = DEFAULT_AMOUNTS.some;
const few: FxConfig = DEFAULT_AMOUNTS.few;
const lots: FxConfig = DEFAULT_AMOUNTS.lots;
const e = (key: string, cfg: FxConfig = some, seed = 1): FxEntry => ({ key, cfg, seed });

/** 배경과 어울리게 짝지은 제안 */
const SUGGESTED: { bg: string; effects: FxEntry[]; ratio?: Ratio }[] = [
  { bg: "red-gingham", effects: [e("gold"), e("xmas")] },
  { bg: "wine-velvet", effects: [e("gold", lots)] },
  { bg: "navy-dots", effects: [e("foil", few)] },
  { bg: "lilac-fabric", effects: [e("pink", some, 3)] },
  { bg: "dusty-blue", effects: [e("blue", few)] },
  { bg: "sage-paper", effects: [e("jewels", some, 2)] },
  { bg: "fir-lights", effects: [e("dec2026")] },
  { bg: "red-glitter", effects: [e("emb", few)] },
  { bg: "taupe-lace", effects: [e("pink", few, 5), e("dec2026")] },
  { bg: "indigo-paper", effects: [e("gold", lots, 4), e("xmas")] },
  { bg: "navy-denim", effects: [e("foil", some, 2)] },
  { bg: "orange-linen", effects: [e("blue", some, 6)] },
];

function Card({ strip, bg, effects, ratio, name, action }: { strip: { blob: Blob; w: number; h: number }; bg: string; effects: FxEntry[]; ratio: Ratio; name: string; action?: React.ReactNode }) {
  const [url, setUrl] = useState<string | null>(null);
  const k = JSON.stringify(effects);
  useEffect(() => {
    let alive = true;
    let u: string | null = null;
    void composeStory(strip.blob, bg, "four", ratio, true, JSON.parse(k) as FxEntry[])
      .then((b) => {
        if (!alive) return;
        u = URL.createObjectURL(b);
        setUrl(u);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (u) setTimeout(() => URL.revokeObjectURL(u!), 500);
    };
  }, [strip, bg, k, ratio]);
  return (
    <figure style={{ margin: 0 }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={name} style={{ width: "100%", display: "block", aspectRatio: ratio === "9:16" ? "9 / 16" : "3 / 4", background: "#100e0c" }} />
      ) : (
        <div style={{ aspectRatio: ratio === "9:16" ? "9 / 16" : "3 / 4", background: "#100e0c" }} />
      )}
      <figcaption style={{ marginTop: 6, fontSize: 12.5, letterSpacing: "0.06em", textAlign: "center" }}>
        {name}
        {action}
      </figcaption>
    </figure>
  );
}

export default function ThemesPage() {
  const [strip, setStrip] = useState<{ blob: Blob; w: number; h: number } | null>(null);
  const [mine, setMine] = useState<Theme[]>([]);
  const [ratio, setRatio] = useState<Ratio>("3:4");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => setMine(loadThemes()));
    const cuts = makeSamplePhotos().slice(0, 4).map((raw) => developRaw(raw));
    void composeStrip(cuts, getFrame("four"), new Date()).then((o) => alive && setStrip({ blob: o.full, w: o.w, h: o.h }));
    return () => {
      alive = false;
    };
  }, []);

  const suggested = useMemo(() => SUGGESTED.map((s) => ({ ...s, name: suggestName({ bg: s.bg, effects: s.effects }) })), []);
  const word = (t: { effects: FxEntry[] }) => t.effects.map((x) => EFFECTS.find((f) => f.key === x.key)?.name ?? x.key).join(" + ");

  return (
    <main style={{ minHeight: "100dvh", padding: "16px 14px 60px", background: "#0b0a09", color: "#ede4d0", maxWidth: 640, margin: "0 auto" }}>
      <h1 style={{ fontSize: 16, letterSpacing: "0.1em", marginBottom: 4 }}>themes</h1>
      <p style={{ fontSize: 13, opacity: 0.65, lineHeight: 1.5, marginBottom: 10 }}>every theme (a background with its sparkles fixed on it) rendered with a sample strip. tweak any of them in the sparkle lab.</p>
      <div style={{ display: "flex", gap: 16, marginBottom: 8 }}>
        {(["3:4", "9:16"] as Ratio[]).map((r) => (
          <button key={r} onClick={() => setRatio(r)} style={{ fontSize: 13.5, minHeight: 38, color: ratio === r ? "#d9bf72" : undefined, opacity: ratio === r ? 1 : 0.65, borderBottom: ratio === r ? "1px solid #d9bf72" : "1px solid transparent" }}>
            {r}
          </button>
        ))}
        <a href="/fx" style={{ marginLeft: "auto", fontSize: 13.5, opacity: 0.8, alignSelf: "center" }}>
          open the sparkle lab →
        </a>
      </div>

      <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "14px 0 8px" }}>your themes ({mine.length})</h2>
      {mine.length === 0 && <p style={{ fontSize: 12.5, opacity: 0.55, lineHeight: 1.5 }}>none saved on this device yet. themes you saved in the sparkle lab appear here (they are stored per address, so open the lab on this same address).</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
        {strip && mine.map((t) => <Card key={t.id} strip={strip} bg={t.bg} effects={t.effects} ratio={ratio} name={t.name} />)}
      </div>

      <h2 style={{ fontSize: 12, letterSpacing: "0.14em", opacity: 0.55, margin: "24px 0 8px" }}>suggested combinations ({suggested.length})</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
        {strip &&
          suggested.map((s) => (
            <Card
              key={s.name}
              strip={strip}
              bg={s.bg}
              effects={s.effects}
              ratio={ratio}
              name={s.name}
              action={
                <button
                  onClick={() => {
                    addTheme({ bg: s.bg, ratio: s.ratio ?? "3:4", tilt: true, effects: s.effects });
                    setMine(loadThemes());
                    setMsg(`saved “${s.name}”`);
                    setTimeout(() => setMsg(null), 1800);
                  }}
                  style={{ display: "block", margin: "2px auto 0", fontSize: 12, opacity: 0.7, minHeight: 32, color: "#d9bf72" }}
                >
                  + save
                </button>
              }
            />
          ))}
      </div>
      <p style={{ fontSize: 12.5, opacity: 0.7, minHeight: 20, marginTop: 8 }}>{msg ?? " "}</p>
      <p style={{ fontSize: 11.5, opacity: 0.5 }}>effects: {suggested.map((s) => word(s)).filter((v, i, a) => a.indexOf(v) === i).join(" · ")}</p>
    </main>
  );
}
