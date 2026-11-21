import { scoreBand } from '@reposcope/shared';

// Semicircle gauge. The number and band label carry the meaning; color only reinforces it.
export function ScoreGauge({ score, size = 200 }: { score: number; size?: number }) {
  const band = scoreBand(score);
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = Math.PI * radius; // half circle
  const progress = Math.max(0, Math.min(100, score)) / 100;
  const cx = size / 2;
  const cy = size / 2;
  const arc = `M ${stroke / 2} ${cy} A ${radius} ${radius} 0 0 1 ${size - stroke / 2} ${cy}`;

  return (
    <figure
      className="flex flex-col items-center"
      aria-label={`Health score ${score} out of 100, ${band.label}`}
    >
      <svg
        width={size}
        height={size / 2 + stroke}
        viewBox={`0 0 ${size} ${size / 2 + stroke}`}
        aria-hidden
      >
        <path d={arc} fill="none" stroke="#1e293b" strokeWidth={stroke} strokeLinecap="round" />
        <path
          d={arc}
          fill="none"
          stroke={band.color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference * progress} ${circumference}`}
        />
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          className="fill-slate-100"
          fontSize={size / 4}
          fontWeight={700}
        >
          {score}
        </text>
      </svg>
      <figcaption className="mt-1 text-sm text-slate-300">
        {band.label} <span className="text-slate-500">/ 100</span>
      </figcaption>
    </figure>
  );
}
