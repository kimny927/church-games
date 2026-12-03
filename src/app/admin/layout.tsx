import type { Metadata } from "next";

// 관리자 화면은 검색엔진에 노출하지 않는다
export const metadata: Metadata = {
  title: "관리자 | 교회 수련회 게임 모음",
  robots: { index: false, follow: false },
};

// 폭과 메뉴는 아래에서 정한다: 로그인·비밀번호 변경은 각 페이지가 좁은 한 칸, 로그인 뒤 화면은 (panel)/layout.tsx
export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
