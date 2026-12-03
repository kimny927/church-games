"use client";

import { usePathname } from "next/navigation";
import NavLink from "@/components/ui/NavLink";

export type CollectBadge = { text: string; on: boolean };

type Props = {
  role?: string | null;
  pending: number;
  collect?: CollectBadge;
  variant: "cards" | "sidebar"; // cards: 휴대폰 홈의 메뉴 카드, sidebar: 넓은 화면 왼쪽 메뉴
};

// 관리자 메뉴 목록은 여기 한 곳에만 둔다 (홈 카드와 사이드바가 같이 씀)
export default function AdminNav({ role, pending, collect, variant }: Props) {
  const pathname = usePathname();
  const items = [
    { href: "/admin/games/new", label: "게임 등록", arrow: "+" },
    { href: "/admin/moderation", label: "게임 심의", badge: pending > 0 ? <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">대기 {pending}</span> : null },
    {
      href: "/admin/collect",
      label: "자동 수집",
      badge: collect ? (
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${collect.on ? "bg-brand-100 text-brand-800" : "bg-gray-100 text-gray-600"}`}>{collect.text}</span>
      ) : null,
    },
    { href: "/admin/history", label: "수집 기록" },
    ...(role === "owner" ? [{ href: "/admin/admins", label: "관리자 관리" }] : []),
  ];

  // 휴대폰 홈: 한 상자 안에 줄로 나눈 메뉴 목록 (시안 A)
  if (variant === "cards") {
    return (
      <nav className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200" aria-label="관리자 메뉴">
        {items.map((it) => (
          <NavLink key={it.href} href={it.href} className="flex items-center gap-2 px-4 py-3.5 text-base hover:bg-gray-50">
            <span className="flex-1">{it.label}</span>
            {it.badge}
            <span className="text-gray-400" aria-hidden>›</span>
          </NavLink>
        ))}
      </nav>
    );
  }

  // 지금 화면 강조: /admin/moderation/abc 도 '게임 심의'. 게임 수정(/admin/games/…/edit)은 심의에서 들어가므로 '게임 심의'
  const active = (href: string) =>
    href === "/admin/moderation"
      ? pathname.startsWith(href) || /^\/admin\/games\/[^/]+\/edit/.test(pathname)
      : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <nav aria-label="관리자 메뉴">
      <ul className="space-y-1">
        <li>
          <NavLink
            href="/admin"
            aria-current={pathname === "/admin" ? "page" : undefined}
            className={`flex items-center rounded-xl px-3 py-2.5 text-[15px] ${pathname === "/admin" ? "bg-brand-50 font-bold text-brand-700" : "text-gray-700 hover:bg-gray-50"}`}
          >
            관리자 홈
          </NavLink>
        </li>
        {items.map((it) => {
          const on = active(it.href);
          return (
            <li key={it.href}>
              <NavLink
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-[15px] ${on ? "bg-brand-50 font-bold text-brand-700" : "text-gray-700 hover:bg-gray-50"}`}
              >
                <span className="flex-1">{it.label}</span>
                {it.badge}
                {/* 시안: 넓은 화면 메뉴의 '게임 등록' 오른쪽 초록 + */}
                {it.arrow && <span className="text-lg leading-none text-brand-600" aria-hidden>{it.arrow}</span>}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
