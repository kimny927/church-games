// 서버·브라우저 어디서 그려도 같은 문자열이 나오도록 시간대를 고정한다
export const formatDateTime = (d: Date) =>
  new Date(d).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });

// 자동 수집 다음 실행: "12/9(수) 06:00" (KST, 정각만)
export function formatRunAt(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.month}/${p.day}(${p.weekday}) ${p.hour}:00`;
}

// 관리자 홈 요약 카드: "12월 9일(수) 06:00" (KST, 정각만)
export function formatRunAtLong(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.month}월 ${p.day}일(${p.weekday}) ${p.hour}:00`;
}
