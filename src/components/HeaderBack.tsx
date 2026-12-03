"use client";

import { usePathname } from "next/navigation";
import BackToList from "./BackToList";

// 휴대폰 게임 상세의 머리글: 왼쪽 '← 목록으로', 오른쪽 로고 (시안 detail-mobile).
// 넓은 화면은 본문 위에 '← 목록으로'가 따로 있어서 머리글에는 두지 않는다
export default function HeaderBack() {
  if (!usePathname().startsWith("/games/")) return null;
  return (
    <span className="sm:hidden">
      <BackToList className="text-base" />
    </span>
  );
}
