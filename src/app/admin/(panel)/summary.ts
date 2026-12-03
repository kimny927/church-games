import { cache } from "react";
import { countGamesByStatus, getCollectStatus } from "@/lib/db";

// 메뉴 배지와 홈 요약에 쓰는 숫자. 레이아웃(사이드바)과 홈이 같은 요청에서 부르므로 cache로 DB를 한 번만 읽는다.
// 자동 수집 상태는 표시만이라 못 읽어도(SQL 실행 전·DB 오류) null로 두고 화면은 그대로 보여 준다
export const getAdminSummary = cache(async () => {
  const [{ pending }, collect] = await Promise.all([countGamesByStatus(), getCollectStatus().catch(() => null)]);
  return { pending, collect };
});
