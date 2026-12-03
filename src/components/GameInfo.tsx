import type { Game } from "@/lib/types";

// 게임 세부 정보 표. 사용자 상세 페이지와 관리자 심의 카드가 같이 써서 보여 주는 항목이 어긋나지 않게 한다
// showEmpty: 관리자는 비어 있는 칸도 '—'로 봐야 무엇이 빠졌는지 안다
// variant="detail": 사용자 상세(시안). 줄로 나눈 표이고, 위에 따로 보여 주는 게임 유형(배지)·예산(가격 자리)은 빼고,
//   소요 시간은 휴대폰에서 이름 아래 한 줄에 이미 있어 넓은 화면에서만 보인다
type Row = { label: string; value?: string; key: "verse" | "gameTypes" | "ages" | "duration" | "groupSize" | "budget" | "supplies" };

export default function GameInfo({
  game,
  showEmpty = false,
  variant = "compact",
  className = "",
}: {
  game: Game;
  showEmpty?: boolean;
  variant?: "compact" | "detail";
  className?: string;
}) {
  const rows: Row[] = [
    { key: "verse", label: "관련 말씀", value: game.verse },
    { key: "gameTypes", label: "게임 유형", value: game.gameTypes.join(", ") },
    { key: "ages", label: "대상 나이", value: game.ages.join(", ") },
    { key: "duration", label: "소요 시간", value: game.duration },
    { key: "groupSize", label: "인원", value: game.groupSize },
    { key: "budget", label: "예산", value: game.budget },
    { key: "supplies", label: "준비물", value: game.supplies },
  ];
  const shown = rows.filter((r) => r.value || showEmpty);

  if (variant === "detail") {
    return (
      <dl className={`border-t border-gray-200 text-[15px] ${className}`}>
        {shown
          .filter((r) => r.key !== "gameTypes" && r.key !== "budget")
          .map((r) => (
            <div key={r.key} className={`grid-cols-[6.5rem_1fr] border-b border-gray-200 py-3.5 ${r.key === "duration" ? "hidden sm:grid" : "grid"}`}>
              <dt className="text-gray-500">{r.label}</dt>
              <dd className="text-gray-900">{r.value || "—"}</dd>
            </div>
          ))}
      </dl>
    );
  }

  return (
    <dl className={`grid grid-cols-[6rem_1fr] gap-y-2 text-sm ${className}`}>
      {shown.map((r) => (
        <div key={r.key} className="contents">
          <dt className="font-semibold text-gray-600">{r.label}</dt>
          <dd className={r.value ? "" : "text-gray-400"}>{r.value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
