"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// 머리글 로고. 관리자 화면(/admin…)에서는 옆에 작은 '관리자' 표시를 붙인다 (시안).
// 머리글은 루트 레이아웃이 모든 페이지에 같이 쓰므로, 지금 주소를 보는 이 부분만 클라이언트 컴포넌트로 뗐다
export default function SiteLogo() {
  const admin = usePathname().startsWith("/admin");
  return (
    <Link href="/" className="text-lg font-extrabold text-brand-600">
      수련회 게임 모음
      {admin && <span className="ml-1.5 text-sm font-medium text-gray-600">관리자</span>}
    </Link>
  );
}
