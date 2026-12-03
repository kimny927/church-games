"use client";

import { useActionState, useState } from "react";
import { setSchedule } from "@/app/admin/(panel)/collect/actions";
import SubmitButton from "@/components/ui/SubmitButton";
import {
  AI_CALLS_PER_RUN,
  EVERY_DAYS_MAX,
  EVERY_DAYS_MIN,
  estimateMonthly,
  GAMES_PER_RUN,
  scheduleLabel,
  type CollectSchedule as Schedule,
} from "@/lib/collect-schedule";
import ActionMessage from "./ActionMessage";

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DAYS = Array.from({ length: EVERY_DAYS_MAX - EVERY_DAYS_MIN + 1 }, (_, i) => EVERY_DAYS_MIN + i);
const DAY_NOTE: Record<number, string> = { 1: " (매일)", 7: " (일주일)", 14: " (2주)" };

// 수집 시각·주기 설정. 고르는 동안 비용 경고가 바로 바뀌고, 저장 전에 한 번 확인한다
export default function CollectSchedule({ schedule }: { schedule: Schedule }) {
  const [state, action] = useActionState(setSchedule, null);
  const [runHour, setRunHour] = useState(schedule.runHour);
  const [everyDays, setEveryDays] = useState(schedule.everyDays);
  const changed = runHour !== schedule.runHour || everyDays !== schedule.everyDays;
  const month = estimateMonthly(everyDays);
  const frequent = everyDays < 7; // 일주일보다 자주면 눈에 띄게

  const confirmSave = (e: React.FormEvent) => {
    const label = scheduleLabel({ runHour, everyDays });
    if (!confirm(`${label}에 수집하도록 바꿀까요?\nAI 비용이 청구될 수 있어요 (한 달 최대 AI 호출 ${month.aiCalls}번).`)) e.preventDefault();
  };

  return (
    <form action={action} onSubmit={confirmSave} className="space-y-3">
      <div className="grid grid-cols-2 gap-2 text-sm">
        <label className="space-y-1">
          <span className="block text-gray-600">시각</span>
          <select name="runHour" value={runHour} onChange={(e) => setRunHour(Number(e.target.value))} className="w-full rounded border px-2 py-2">
            {HOURS.map((h) => (
              <option key={h} value={h}>{String(h).padStart(2, "0")}시</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-gray-600">주기</span>
          <select name="everyDays" value={everyDays} onChange={(e) => setEveryDays(Number(e.target.value))} className="w-full rounded border px-2 py-2">
            {DAYS.map((d) => (
              <option key={d} value={d}>{d}일마다{DAY_NOTE[d] ?? ""}</option>
            ))}
          </select>
        </label>
      </div>

      <div
        role="note"
        className={`space-y-1 rounded p-3 text-sm ${frequent ? "border border-amber-300 bg-amber-50 text-amber-900" : "bg-gray-50 text-gray-700"}`}
      >
        <p className="font-semibold">
          {frequent && "⚠️ "}한 달에 최대 {month.runs}번 실행, AI(Claude Haiku) 호출 최대 {month.aiCalls}번
        </p>
        <p>
          실행 1번에 AI를 최대 {AI_CALLS_PER_RUN}번 불러요. 1번은 1센트 아래지만 Anthropic 계정에 청구돼요.
          자주 돌릴수록 심의할 게임도 늘어요 (1번에 최대 {GAMES_PER_RUN}개, 한 달 최대 {month.games}개).
        </p>
      </div>

      <SubmitButton
        pendingText="저장 중…"
        disabled={!changed}
        className="w-full rounded border border-brand-600 py-2 font-semibold text-brand-600 disabled:border-gray-300 disabled:text-gray-400"
      >
        시각·주기 저장
      </SubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}
