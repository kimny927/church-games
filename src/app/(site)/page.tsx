import GameBrowser from "@/components/GameBrowser";
import { getPublishedGames } from "@/lib/db";
import { parseSearch, toSearchString } from "@/lib/search-url";

// 요청마다 DB에서 읽는다(SSR). 빼면 빌드 때 DB를 호출해서 DATABASE_URL 없는 CI가 실패하고, 데이터도 빌드 시점에 고정된다.
export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const initial = parseSearch(await searchParams);
  const games = (await getPublishedGames()).filter((g) => g.kind === "외부 링크");

  return (
    <div>
      {/* 휴대폰은 시안처럼 로고 아래 바로 검색 칸. 제목은 화면 읽기 프로그램용으로만 남긴다 */}
      <h1 className="sr-only text-2xl font-extrabold tracking-tight sm:not-sr-only">수련회 게임 찾기</h1>
      <p className="mt-1 hidden text-gray-600 sm:block">온라인에 공유된 교회 게임을 골라 소개합니다.</p>
      <div className="sm:mt-6">
        {games.length > 0 ? (
          // key: 이미 목록에 있을 때 머리글 링크(/)처럼 주소가 바뀌어 다시 그리면 조건을 주소대로 새로 시작한다
          <GameBrowser key={toSearchString(initial)} games={games} initial={initial} />
        ) : (
          <p className="mt-8 text-center text-gray-500">아직 소개할 게임이 없어요. 곧 채워질 예정이에요.</p>
        )}
      </div>
    </div>
  );
}
