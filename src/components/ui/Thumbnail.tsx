"use client";

import { useEffect, useRef, useState } from "react";

// 게임 썸네일. 원본 사이트의 이미지를 그대로 불러온다 (저장하지 않음)
// - 외부 주소라 만료(인스타그램)·차단(referer 확인)될 수 있어서, 없거나 깨지면 기본 모양
//   - placeholder를 주면 시안의 기본 모양: 게임마다 다른 파스텔 바탕 + 출처 아이콘 (사용자 목록)
//   - 아니면 회색 상자 + fallback 글자 (관리자 화면 등)
// - next/image 최적화는 Workers에서 따로 설정이 필요해서 일반 img를 쓴다
type Props = {
  src?: string;
  fallback: string;
  placeholder?: { source: string; seed: string }; // source: 게임 출처(블로그·유튜브·인스타그램·기타), seed: 바탕색을 고를 값(게임 id)
  className?: string;
};

export default function Thumbnail({ src, fallback, placeholder, className = "" }: Props) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const ref = useRef<HTMLImageElement>(null);

  // 서버에서 그린 img는 React가 붙기 전에 이미 실패했을 수 있다 (그러면 onError를 놓친다). 붙은 뒤 한 번 더 본다
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0 && src) setFailedSrc(src);
  }, [src]);

  if (!src || failedSrc === src) {
    if (placeholder) return <SourcePlaceholder {...placeholder} className={className} />;
    return <div className={`flex items-center justify-center bg-gray-100 text-sm font-medium text-gray-500 ${className}`}>{fallback}</div>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer" // 네이버 이미지처럼 다른 사이트에서 불러오면 막는 곳 대비
      onError={() => setFailedSrc(src)}
      className={`bg-gray-100 object-cover ${className}`}
    />
  );
}

// 바탕색 7가지 (globals.css의 thumb-1~7). Tailwind가 클래스를 찾을 수 있게 이름을 다 적는다
const BACKGROUNDS = ["bg-thumb-1", "bg-thumb-2", "bg-thumb-3", "bg-thumb-4", "bg-thumb-5", "bg-thumb-6", "bg-thumb-7"];

// 같은 게임은 늘 같은 색이 되게 id로 고른다 (서버·브라우저가 같은 값을 내야 화면이 어긋나지 않음)
function pickBackground(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return BACKGROUNDS[h % BACKGROUNDS.length];
}

// 아이콘 크기는 상자 폭의 비율이라 휴대폰 작은 썸네일과 넓은 화면 큰 카드에서 같은 모양이 된다
function SourcePlaceholder({ source, seed, className }: { source: string; seed: string; className: string }) {
  return (
    <div className={`flex items-center justify-center ${pickBackground(seed)} ${className}`} role="img" aria-label={`${source} 게임`}>
      {source === "유튜브" ? (
        <span className="flex aspect-[1.45] w-[27%] items-center justify-center rounded-[22%] bg-white">
          <svg viewBox="0 0 10 10" className="w-[36%] fill-youtube" aria-hidden><path d="M1 0.5 L9.5 5 L1 9.5 Z" /></svg>
        </span>
      ) : source === "인스타그램" ? (
        <span className="flex aspect-square w-[24%] items-center justify-center rounded-[26%] bg-white">
          <svg viewBox="0 0 20 20" className="w-[64%]" aria-hidden>
            <circle cx="9.5" cy="10.5" r="5.8" className="fill-none stroke-instagram" strokeWidth="2.6" />
            <circle cx="16" cy="4" r="1.7" className="fill-instagram" />
          </svg>
        </span>
      ) : (
        // 블로그·기타: 글 문서 모양
        <span className="flex aspect-square w-[22%] items-center justify-center rounded-[16%] bg-white">
          <svg viewBox="0 0 20 20" className="w-[70%]" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M3 5 H17" className="stroke-gray-400" />
            <path d="M3 10 H13" className="stroke-gray-300" />
            <path d="M3 15 H17" className="stroke-gray-300" />
          </svg>
        </span>
      )}
    </div>
  );
}
