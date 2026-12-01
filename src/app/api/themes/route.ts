// 개발 서버 전용: /fx 페이지에서 만든 테마를 src/lib/themes.data.json 에 써서 앱에 고정으로 넣는다.
// 배포(프로덕션)에서는 파일을 쓸 수 없게 막는다.
import { writeFile } from "node:fs/promises";
import path from "node:path";

export async function POST(req: Request) {
  if (process.env.NODE_ENV !== "development") return Response.json({ error: "only available on the dev server" }, { status: 403 });
  const list = (await req.json()) as unknown;
  if (!Array.isArray(list)) return Response.json({ error: "expected a list of themes" }, { status: 400 });
  const file = path.join(process.cwd(), "src", "lib", "themes.data.json");
  await writeFile(file, JSON.stringify(list, null, 2) + "\n");
  return Response.json({ ok: true, count: list.length });
}
