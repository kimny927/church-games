"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LIST_SEARCH_KEY } from "@/lib/search-url";

// 상세의 '← 목록으로': 목록에서 마지막으로 쓴 검색어·필터로 돌아간다 (GameBrowser가 sessionStorage에 남김).
// 서버 화면은 "/"로 그리고 브라우저에서 바꾼다 (sessionStorage는 서버에서 못 읽음). 처음 들어온 사람은 "/"
export default function BackToList({ className = "text-sm" }: { className?: string }) {
  const [search, setSearch] = useState("");
  useEffect(() => {
    const saved = sessionStorage.getItem(LIST_SEARCH_KEY) ?? "";
    if (saved.startsWith("?")) setSearch(saved);
  }, []);
  return <Link href={`/${search}`} className={`text-brand-600 ${className}`}>← 목록으로</Link>;
}
