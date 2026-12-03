"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";

// 사이드바(넓은 화면)와 홈(휴대폰)의 로그아웃 버튼이 같이 쓴다
export async function logout() {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/admin/login");
}
