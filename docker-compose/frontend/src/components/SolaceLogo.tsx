
interface LogoProps {
  height?: number;
}

export function SolaceLogo({ height = 44 }: LogoProps) {
  // 12 four-pointed EU-style stars arranged around the O emblem (cx=92, cy=48, r=36)
  const stars = Array.from({ length: 12 }, (_, idx) => {
    const angle = (idx * 30 - 90) * (Math.PI / 180);
    const cx = 92 + 37 * Math.cos(angle);
    const cy = 48 + 37 * Math.sin(angle);
    return { cx, cy, idx };
  });

  return (
    <svg
      height={height}
      viewBox="0 0 375 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="SOLACE+ Logo"
    >
      <defs>
        <linearGradient id="solace-lung-grad" x1="68" y1="26" x2="116" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#12A17E" />
          <stop offset="100%" stopColor="#0B7D95" />
        </linearGradient>
        <linearGradient id="solace-word-grad" x1="142" y1="20" x2="365" y2="75" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E8B94" />
          <stop offset="55%" stopColor="#0B7D95" />
          <stop offset="100%" stopColor="#086B9C" />
        </linearGradient>
      </defs>

      {/* Letter S */}
      <text
        x="8"
        y="69"
        fill="#129E7D"
        fontFamily="'Open Sans', Calibri, sans-serif"
        fontSize="60"
        fontWeight="600"
      >
        S
      </text>

      {/* 12 Four-pointed Gold Stars */}
      {stars.map(({ cx, cy, idx }) => (
        <path
          key={idx}
          d={`M ${cx} ${cy - 5.2} L ${cx + 1.5} ${cy - 1.5} L ${cx + 5.2} ${cy} L ${cx + 1.5} ${cy + 1.5} L ${cx} ${cy + 5.2} L ${cx - 1.5} ${cy + 1.5} L ${cx - 5.2} ${cy} L ${cx - 1.5} ${cy - 1.5} Z`}
          fill="#F2C811"
        />
      ))}

      {/* Outer Ring for O */}
      <circle cx="92" cy="48" r="26" stroke="#0B7D95" strokeWidth="5.5" fill="#FFFFFF" />

      {/* Stylized Lungs inside O */}
      {/* Trachea */}
      <path
        d="M92 28 V40 M92 40 L86 45 M92 40 L98 45"
        stroke="url(#solace-lung-grad)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Left Lung */}
      <path
        d="M89 36 C81 36 74 44 74 55 C74 60 77 63 82 62 C86 61 89 59 89 55 Z"
        fill="url(#solace-lung-grad)"
      />
      {/* Right Lung */}
      <path
        d="M95 36 C103 36 110 44 110 55 C110 60 107 63 102 62 C98 61 95 59 95 55 Z"
        fill="url(#solace-lung-grad)"
      />
      {/* White Awareness Ribbon over Right Lung */}
      <path
        d="M100 59 L104.5 51 C106 48.5 105 46 102.5 46 C100 46 99 48.5 100.5 51 L105 59"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />

      {/* L A C E + */}
      <text
        x="140"
        y="69"
        fill="url(#solace-word-grad)"
        fontFamily="'Open Sans', Calibri, sans-serif"
        fontSize="60"
        fontWeight="600"
        letterSpacing="5"
      >
        LACE+
      </text>
    </svg>
  );
}

export function EuFundingFooter() {
  return (
    <footer className="solace-footer">
      <div className="solace-footer-inner">
        <svg
          width="36"
          height="24"
          viewBox="0 0 36 24"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="European Union Flag"
          style={{ flexShrink: 0, borderRadius: "2px" }}
        >
          <rect width="36" height="24" fill="#003399" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * 30 - 90) * (Math.PI / 180);
            const x = 18 + 7.5 * Math.cos(a);
            const y = 12 + 7.5 * Math.sin(a);
            return <circle key={i} cx={x} cy={y} r="1.15" fill="#FFCC00" />;
          })}
        </svg>
        <span>
          This project is co-funded under the EU4Health Programme 2021–2027 under
          grant agreement no. 101314323
        </span>
      </div>
    </footer>
  );
}
