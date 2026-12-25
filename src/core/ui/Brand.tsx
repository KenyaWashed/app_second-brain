// Tên app ở góc trái top bar: logo, chữ KENYAWASHED và nhãn. Màn hình hẹp thì chỉ còn logo.

/** Logo gốc của Kenyawashed, vẽ theo màu chữ hiện tại. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="80 130 350 250" className={className} aria-hidden="true">
      <g fill="currentColor">
        <polygon points="93,148 385,148 377,172 101,172" />
        <polygon points="107,180 371,180 273,340 205,340" />
        <polygon points="363,198 419,210 409,272 313,310 323,290 391,260 397,228 357,220" />
        <polygon points="179,348 299,348 313,364 165,364" />
      </g>
      <g fill="var(--bg)">
        <polygon points="183,188 195,188 233,334 225,334" />
        <polygon points="241,188 253,188 253,334 245,334" />
        <polygon points="299,188 311,188 273,334 265,334" />
      </g>
    </svg>
  );
}

export default function Brand() {
  return (
    <>
      <Logo className="h-7 w-[39px] shrink-0" />
      <span className="hidden text-[17px] font-medium leading-none tracking-[0.14em] sm:inline">KENYAWASHED</span>
      <span className="hidden bg-mute px-1.5 py-1 font-mono text-[10px] font-semibold leading-none tracking-[0.1em] text-bg xl:inline">SECOND BRAIN</span>
    </>
  );
}
