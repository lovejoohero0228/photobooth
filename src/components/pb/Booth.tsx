"use client";

// 한 화면 안에서 밖 → 부스 안 → 배출구가 이어진다. 페이지 이동이 없어 장면 사이가 끊기지 않는다.
import { useCallback, useEffect, useRef, useState } from "react";
import Exterior from "./Exterior";
import Interior, { type ShootResult } from "./Interior";
import Delivery from "./Delivery";
import Album from "./Album";
import InAppNotice from "@/components/InAppNotice";
import { deleteStrip, listStrips, saveStrip, stripBlob } from "@/lib/strips";

type View = "outside" | "inside" | "delivery";

interface Result extends ShootResult {
  id: string;
  url: string;
}

const CURTAIN_MS = 560;
const CROSS_MS = 800;

export default function Booth() {
  const [view, setView] = useState<View>("outside");
  /** 사라지는 중이라 아직 화면에 남아 있는 장면 */
  const [leaving, setLeaving] = useState<View | null>(null);
  const [curtain, setCurtain] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [latest, setLatest] = useState<string | undefined>();
  const [total, setTotal] = useState(0);
  const [album, setAlbum] = useState(false);
  /** 배출구에서 레이아웃 고르기로 돌아온 경우 */
  const [reprint, setReprint] = useState(false);
  const latestUrl = useRef<string | undefined>(undefined);

  const refresh = useCallback(async () => {
    const metas = await listStrips();
    const b = metas[0] ? await stripBlob(metas[0].id, "thumb") : null;
    const old = latestUrl.current;
    latestUrl.current = b ? URL.createObjectURL(b) : undefined;
    setLatest(latestUrl.current);
    setTotal(metas.length);
    if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void refresh();
    });
  }, [refresh]);

  function go(next: View) {
    setLeaving(view);
    setView(next);
    setTimeout(() => setLeaving(null), CROSS_MS);
  }

  function enter() {
    setReprint(false);
    setCurtain(true);
    setTimeout(() => go("inside"), CURTAIN_MS);
    setTimeout(() => setCurtain(false), CURTAIN_MS + CROSS_MS);
  }

  function done(r: ShootResult) {
    const id = crypto.randomUUID?.() ?? String(Date.now());
    // 레이아웃을 다시 골라 인화한 경우 앨범에 같은 사진이 두 번 남지 않게 이전 것을 바꾼다
    if (result) {
      const prev = result;
      void deleteStrip(prev.id);
      setTimeout(() => URL.revokeObjectURL(prev.url), CROSS_MS + 500);
    }
    setResult({ ...r, id, url: URL.createObjectURL(r.full) });
    go("delivery");
    void saveStrip({ id, createdAt: Date.now(), frame: r.frame, w: r.w, h: r.h }, r.full, r.thumb).then(refresh);
  }

  function backToLayout() {
    setReprint(true);
    go("inside");
  }

  function again() {
    go("outside");
    const old = result?.url;
    setTimeout(() => {
      setResult(null);
      if (old) URL.revokeObjectURL(old);
    }, CROSS_MS);
  }

  const show = (v: View) => view === v || leaving === v;

  return (
    <main>
      {show("outside") && <Exterior open={curtain || leaving === "outside"} out={leaving === "outside"} latest={latest} total={total} onEnter={enter} onAlbum={() => setAlbum(true)} />}
      {show("inside") && <Interior leaving={leaving === "inside"} onExit={() => go("outside")} onDone={done} initial={reprint && result ? result : undefined} />}
      {show("delivery") && result && <Delivery url={result.url} blob={result.full} frame={result.frame} cuts={result.picked.map((i) => result.shots[i].canvas)} w={result.w} h={result.h} leaving={leaving === "delivery"} onAgain={again} onLayout={backToLayout} />}

      {album && <Album onClose={() => setAlbum(false)} onChanged={refresh} />}
      <InAppNotice />
      {/* 가로로 눕힌 휴대폰에서는 화면이 너무 낮아 쓸 수 없어서, 세로로 돌리도록 안내한다 */}
      <div className="rotate-note" role="alert">
        <span aria-hidden="true">⟳</span>
        rotate your phone upright
      </div>
    </main>
  );
}
