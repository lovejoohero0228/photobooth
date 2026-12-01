"use client";

// 한 화면 안에서 밖 → 부스 안 → 배출구가 이어진다. 페이지 이동이 없어 장면 사이가 끊기지 않는다.
import { useEffect, useState } from "react";
import Exterior from "./Exterior";
import Interior, { type ShootResult } from "./Interior";
import Delivery from "./Delivery";
import InAppNotice from "@/components/InAppNotice";

type View = "outside" | "inside" | "delivery";

interface Result extends ShootResult {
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
  /** 배출구에서 레이아웃 고르기로 돌아온 경우 */
  const [reprint, setReprint] = useState(false);

  // 예전 버전이 기기에 남겨 둔 보관함(IndexedDB)을 한 번 지운다: 이제 사진은 어디에도 저장하지 않는다
  useEffect(() => {
    try {
      indexedDB.deleteDatabase("keyval-store");
      localStorage.removeItem("pb.strips.v2");
    } catch {}
  }, []);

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
    // 레이아웃을 다시 골라 인화한 경우 이전 사진의 주소를 정리한다. 사진은 어디에도 저장하지 않는다(화면에서 저장 버튼을 눌렀을 때만 파일로 나간다)
    if (result) {
      const prev = result;
      setTimeout(() => URL.revokeObjectURL(prev.url), CROSS_MS + 500);
    }
    setResult({ ...r, url: URL.createObjectURL(r.full) });
    go("delivery");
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
      {show("outside") && <Exterior open={curtain || leaving === "outside"} out={leaving === "outside"} onEnter={enter} />}
      {show("inside") && <Interior leaving={leaving === "inside"} onExit={() => go("outside")} onDone={done} initial={reprint && result ? result : undefined} />}
      {show("delivery") && result && <Delivery url={result.url} blob={result.full} frame={result.frame} cuts={result.picked.map((i) => result.shots[i].canvas)} w={result.w} h={result.h} leaving={leaving === "delivery"} onAgain={again} onLayout={backToLayout} />}

      <InAppNotice />
      {/* 가로로 눕힌 휴대폰에서는 화면이 너무 낮아 쓸 수 없어서, 세로로 돌리도록 안내한다 */}
      <div className="rotate-note" role="alert">
        <span aria-hidden="true">⟳</span>
        rotate your phone upright
      </div>
    </main>
  );
}
