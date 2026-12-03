import type { Metadata } from "next";
import Footer from "@/components/Footer";
import HeaderBack from "@/components/HeaderBack";
import SiteLogo from "@/components/SiteLogo";
import "./globals.css";

export const metadata: Metadata = {
  title: "교회 수련회 게임 모음",
  description: "수련회·청년부 모임에서 쓸 수 있는 게임을 모아 소개합니다.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-canvas text-gray-900 antialiased">
        {/* 휴대폰은 시안처럼 머리글 아래 선 없이 바로 검색 칸, 넓은 화면은 선으로 나눈다 */}
        <header className="border-gray-200 sm:border-b">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
            {/* 휴대폰 게임 상세에서만 왼쪽에 '← 목록으로'가 들어가고 로고는 오른쪽으로 */}
            <HeaderBack />
            <SiteLogo />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pt-2 pb-6 sm:px-6 sm:pt-6">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
