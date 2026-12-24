import React from "react";

interface SynnioLogoProps {
  size?: number;
  showText?: boolean;
}

export const SynnioLogo: React.FC<SynnioLogoProps> = ({
  size = 24,
  showText = true,
}) => (
  <span className="inline-flex items-center gap-2.5 select-none">
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="synnioGold" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f4d898" />
          <stop offset="55%" stopColor="#e7bd64" />
          <stop offset="100%" stopColor="#c8913f" />
        </linearGradient>
      </defs>
      {/* Three slanted gold bars matching the brief */}
      <path d="M4 25L10.5 7H14.5L8 25H4Z" fill="url(#synnioGold)" />
      <path d="M12.5 25L19 7H23L16.5 25H12.5Z" fill="url(#synnioGold)" opacity="0.92" />
      <path d="M21 25L27.5 7H31L24.5 25H21Z" fill="url(#synnioGold)" opacity="0.72" />
    </svg>
    {showText && (
      <span
        className="font-medium tracking-[-0.02em] text-[#f5f4f7]"
        style={{ fontSize: "max(15px, calc(18 * var(--u)))" }}
      >
        Synnoia
      </span>
    )}
  </span>
);
