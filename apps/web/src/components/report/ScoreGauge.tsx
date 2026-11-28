import { scoreBand } from '@reposcope/shared';
import { scoreColor } from '@/lib/scoreColor';

// Ring gauge. The number and band label carry the meaning; color only reinforces it.
export function ScoreGauge({
  score,
  size = 168,
  showBand = true,
}: {
  score: number;
  size?: number;
  showBand?: boolean;
}) {
  const band = scoreBand(score);
  const stroke = size * 0.09;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(100, score)) / 100;
  const c = size / 2;

  return (
    <figure
      className="flex flex-col items-center gap-2"
      aria-label={`Health score ${score} out of 100, ${band.label}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={c} cy={c} r={radius} fill="none" stroke="#EDF0EE" strokeWidth={stroke} />
        <circle
          cx={c}
          cy={c}
          r={radius}
          fill="none"
          stroke={scoreColor(score)}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference * progress} ${circumference}`}
          transform={`rotate(-90 ${c} ${c})`}
        />
        <text
          x={c}
          y={c + size * 0.045}
          textAnchor="middle"
          fontFamily="var(--font-space-grotesk), sans-serif"
          fontWeight={700}
          fontSize={size * 0.3}
          fill="#12161A"
        >
          {score}
        </text>
        <text x={c} y={c + size * 0.21} textAnchor="middle" fontSize={size * 0.09} fill="#5B6268">
          of 100
        </text>
      </svg>
      {showBand && <figcaption className="text-sm font-semibold text-ink">{band.label}</figcaption>}
    </figure>
  );
}
