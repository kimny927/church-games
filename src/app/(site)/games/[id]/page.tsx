import { notFound } from "next/navigation";
import BackToList from "@/components/BackToList";
import GameInfo from "@/components/GameInfo";
import Thumbnail from "@/components/ui/Thumbnail";
import { getPublishedGame } from "@/lib/db";

// 요청마다 DB에서 읽는다(SSR). 승인되지 않은 게임은 조회되지 않아 404가 된다.
export const dynamic = "force-dynamic";

// 시안 detail-pc·detail-mobile (docs/design-system.md '사용자 게임 상세').
// 넓은 화면(sm 이상): 왼쪽 정사각 썸네일 | 오른쪽 이름·예산·세부 표·원본 버튼, 아래에 소개 | 팁과 후기 두 칸.
// 휴대폰: 꽉 찬 썸네일 → 이름·예산·태그 → 굵은 구분선 → 소개 → 세부 표 → 팁과 후기, '원본 보러 가기'는 화면 아래에 떠 있다.
// 시안의 '링크 복사'·'비슷한 게임'은 지금 없는 기능이라 넣지 않는다
// sm(640px)부터 두 칸 (목록이 카드 격자로 바뀌는 폭과 같게). 태블릿 폭은 비율로, lg부터 썸네일 480px
const COLUMNS = "sm:grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-8 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:gap-10";

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await getPublishedGame(id);
  if (!game) notFound();

  const sourceLink = (label: string, className: string) => (
    <a href={game.link} target="_blank" rel="noopener noreferrer" className={`block rounded-xl bg-brand-600 text-center font-bold text-white hover:bg-brand-700 ${className}`}>
      {label} ↗
    </a>
  );

  return (
    <article>
      {/* 휴대폰은 머리글에 '← 목록으로'가 있다 (HeaderBack) */}
      <div className="hidden sm:block">
        <BackToList />
      </div>

      <div className={`sm:mt-4 ${COLUMNS}`}>
        {/* 휴대폰: 화면 끝까지 꽉 찬 정사각 썸네일, 머리글과는 선으로 나눈다 */}
        <div className="relative -mx-4 -mt-2 border-t border-gray-200 sm:m-0 sm:self-start sm:border-0">
          <Thumbnail
            src={game.thumbnailUrl}
            fallback={game.sourceType}
            placeholder={{ source: game.sourceType, seed: game.id }}
            className="aspect-square w-full sm:rounded-2xl"
          />
          <span className="absolute bottom-3 left-3 rounded-full bg-white px-2.5 py-1 text-sm font-bold text-gray-900 sm:bottom-4 sm:left-4">
            {game.sourceType}
          </span>
        </div>

        <div className="mt-5 sm:mt-0">
          {game.gameTypes.length > 0 && (
            <span className="inline-block rounded-full bg-brand-100 px-3 py-1 text-sm font-bold text-brand-800">{game.gameTypes.join(" · ")}</span>
          )}
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">{game.name}</h1>
          <p className="mt-1.5 text-sm text-gray-500 sm:text-base">
            {game.sourceType} · {game.duration} · {game.groupSize}
          </p>
          {/* 예산은 가격처럼 크게. 나중에 판매 게임은 이 자리에 가격 */}
          <p className="mt-3 text-2xl font-extrabold sm:mt-4">{game.budget}</p>
          {game.tags.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-x-2.5 text-sm text-brand-600">
              {game.tags.map((t) => (
                <span key={t}>#{t}</span>
              ))}
            </p>
          )}

          {/* 휴대폰: 굵은 구분선 다음에 소개 (넓은 화면은 아래 왼쪽 칸) */}
          <div className="-mx-4 mt-5 h-2 bg-gray-100 sm:hidden" />
          <p className="mt-5 text-[17px] leading-relaxed whitespace-pre-line text-gray-800 sm:hidden">{game.summary}</p>

          <GameInfo game={game} variant="detail" className="mt-5 sm:mt-6" />

          <div className="mt-6 hidden sm:block">
            {sourceLink(`원본 보러 가기 (${game.sourceType})`, "py-4 text-lg")}
            <p className="mt-3 text-xs text-gray-500">게임 진행 방법은 원본에서 확인해 주세요. 이 사이트는 요약과 원본 링크만 소개해요.</p>
          </div>
        </div>
      </div>

      <div className={`mt-6 sm:mt-12 ${COLUMNS}`}>
        <section className="hidden sm:block">
          <h2 className="text-xl font-extrabold">소개</h2>
          <p className="mt-4 text-lg leading-relaxed whitespace-pre-line text-gray-800">{game.summary}</p>
        </section>
        <section>
          <h2 className="hidden text-xl font-extrabold sm:block">팁과 후기</h2>
          <p className="rounded-2xl border border-dashed border-gray-300 px-6 py-8 text-center text-gray-500 sm:mt-4">
            팁 댓글과 후기는 로그인 기능과 함께 추가될 예정이에요.
          </p>
        </section>
      </div>

      {/* 휴대폰: 화면 아래에 늘 떠 있는 원본 버튼 (글을 읽다가 바로 누를 수 있게). 글이 끝나면 본문 끝에 멈춘다 */}
      <div className="sticky bottom-0 -mx-4 mt-6 border-t border-gray-200 bg-canvas px-4 py-3 sm:hidden">
        {sourceLink("원본 보러 가기", "py-3.5 text-lg")}
      </div>
    </article>
  );
}
