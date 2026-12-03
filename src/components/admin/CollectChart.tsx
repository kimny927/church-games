"use client";

import { useState } from "react";
import { niceTicks, shortDay, type Bucket } from "@/lib/collect-history";

// 수집 기록 그래프: 날(또는 주)마다 수동·자동 개수를 쌓은 막대. x = 날짜, y = 개수
// 막대를 누르거나 마우스를 올리면 위 줄에 그날 숫자가 나온다 (휴대폰은 hover가 없어서 툴팁 대신 고정 줄)
// 색은 dataviz 기본 팔레트 1·2번(파랑·주황, 색약 구분 검증된 순서). 색만으로 구분하지 않게 범례·숫자 줄·표를 같이 둔다
const COLOR = { manual: "#2a78d6", auto: "#eb6834" };
const LABEL = { manual: "수동 등록", auto: "자동 수집" };
const PLOT_H = 160; // px

function rangeText(b: Bucket) {
  return b.from === b.to ? shortDay(b.from) : `${shortDay(b.from)}~${shortDay(b.to)}`;
}

export default function CollectChart({ buckets, unit }: { buckets: Bucket[]; unit: "day" | "week" }) {
  const [active, setActive] = useState<number | null>(null);
  const totals = buckets.reduce((s, b) => ({ manual: s.manual + b.manual, auto: s.auto + b.auto }), { manual: 0, auto: 0 });
  const ticks = niceTicks(Math.max(0, ...buckets.map((b) => b.manual + b.auto)));
  const top = ticks[ticks.length - 1];
  const h = (n: number) => (n / top) * PLOT_H;
  // x축 글자는 5개 안팎만 (전부 쓰면 겹침). 처음·끝은 꼭
  const labelEvery = Math.max(1, Math.ceil(buckets.length / 5));
  const showLabel = (i: number) => i === 0 || i === buckets.length - 1 || (i % labelEvery === 0 && buckets.length - 1 - i >= labelEvery / 2);
  const cur = active === null ? null : buckets[active];

  return (
    <figure className="space-y-2">
      {/* 범례 + 지금 보고 있는 막대의 숫자 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {(["manual", "auto"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm" style={{ background: COLOR[k] }} aria-hidden />
            {LABEL[k]} <b className="tabular-nums">{totals[k]}</b>
          </span>
        ))}
      </div>
      <p className="h-5 text-sm text-gray-600 tabular-nums" aria-live="polite">
        {cur
          ? `${rangeText(cur)} · 수동 ${cur.manual} · 자동 ${cur.auto} · 합계 ${cur.manual + cur.auto}`
          : `막대를 누르면 ${unit === "week" ? "그 주" : "그날"} 개수가 보여요`}
      </p>

      {/* pt-2: 맨 위 눈금 숫자가 반 줄 위로 나오므로 위 글자와 겹치지 않게 */}
      <div className="flex gap-1 pt-2">
        {/* y축 눈금 글자. bottom으로 선 높이에 놓고 아래로 반 칸(translate-y-1/2) 내려 글자 가운데를 선에 맞춘다 */}
        <div className="relative w-6 shrink-0 text-right text-[10px] leading-none text-gray-500 tabular-nums" style={{ height: PLOT_H }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: h(t) }}>
              {t}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: PLOT_H }} onMouseLeave={() => setActive(null)}>
            {/* 눈금선 (흐리게) */}
            {ticks.map((t) => (
              <div key={t} className={`absolute inset-x-0 border-t ${t === 0 ? "border-gray-400" : "border-gray-100"}`} style={{ bottom: h(t) }} />
            ))}
            <div className="absolute inset-0 flex items-end">
              {buckets.map((b, i) => (
                <button
                  key={b.from}
                  type="button"
                  aria-label={`${rangeText(b)} 수동 ${b.manual}개, 자동 ${b.auto}개`}
                  aria-pressed={active === i}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                  className={`flex h-full min-w-0 flex-1 flex-col-reverse items-center outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${active === i ? "bg-gray-100" : ""}`}
                >
                  {/* 아래 수동, 위 자동. 조각 사이 2px 흰 틈, 맨 위만 둥글게 */}
                  {b.manual > 0 && (
                    <span
                      className={`block w-[70%] max-w-6 ${b.auto === 0 ? "rounded-t" : ""}`}
                      style={{ height: h(b.manual), background: COLOR.manual }}
                    />
                  )}
                  {b.auto > 0 && (
                    <span
                      className={`block w-[70%] max-w-6 rounded-t ${b.manual > 0 ? "mb-[2px]" : ""}`}
                      style={{ height: Math.max(0, h(b.auto) - (b.manual > 0 ? 2 : 0)), background: COLOR.auto }}
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
          {/* x축 날짜 */}
          <div className="relative mt-1 h-4 text-[10px] text-gray-500">
            {buckets.map((b, i) =>
              showLabel(i) ? (
                <span
                  key={b.from}
                  className={`absolute whitespace-nowrap ${i === 0 ? "" : i === buckets.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`}
                  style={{ left: `${((i + (i === 0 ? 0 : i === buckets.length - 1 ? 1 : 0.5)) / buckets.length) * 100}%` }}
                >
                  {shortDay(b.from)}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>
      {unit === "week" && <figcaption className="text-xs text-gray-500">기간이 길어서 막대 하나가 7일이에요.</figcaption>}

      {/* 표로 보기: 색을 구분하기 어려울 때·정확한 숫자가 필요할 때 */}
      <details className="text-sm">
        <summary className="cursor-pointer text-gray-600">표로 보기</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-xs text-gray-500">
            <tr>
              <th className="py-1 font-normal">{unit === "week" ? "기간" : "날짜"}</th>
              <th className="py-1 text-right font-normal">수동</th>
              <th className="py-1 text-right font-normal">자동</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {buckets
              .filter((b) => b.manual + b.auto > 0)
              .reverse()
              .map((b) => (
                <tr key={b.from}>
                  <td className="py-1">{rangeText(b)}</td>
                  <td className="py-1 text-right">{b.manual}</td>
                  <td className="py-1 text-right">{b.auto}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="mt-1 text-xs text-gray-500">표에 없는 날은 0개예요.</p>
      </details>
    </figure>
  );
}
