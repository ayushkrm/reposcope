import { scoreBand } from '@reposcope/shared';

// A flat, shields.io-style badge. Hand-built so the API has no image dependency.

const CHAR_WIDTH = 6.5; // rough average for 11px Verdana; close enough for short labels
const PADDING = 10;

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function textWidth(text: string): number {
  return Math.round(text.length * CHAR_WIDTH + PADDING * 2);
}

export function renderBadge(score: number | null, label = 'repo health'): string {
  const band = scoreBand(score);
  const value = score === null ? 'not analyzed' : `${score}/100`;
  const labelWidth = textWidth(label);
  const valueWidth = textWidth(value);
  const width = labelWidth + valueWidth;
  const safeLabel = escapeXml(label);
  const safeValue = escapeXml(value);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${safeLabel}: ${safeValue}">
<title>${safeLabel}: ${safeValue}</title>
<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
<clipPath id="r"><rect width="${width}" height="20" rx="3" fill="#fff"/></clipPath>
<g clip-path="url(#r)">
<rect width="${labelWidth}" height="20" fill="#555"/>
<rect x="${labelWidth}" width="${valueWidth}" height="20" fill="${band.color}"/>
<rect width="${width}" height="20" fill="url(#s)"/>
</g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
<text x="${labelWidth / 2}" y="14">${safeLabel}</text>
<text x="${labelWidth + valueWidth / 2}" y="14">${safeValue}</text>
</g>
</svg>`;
}
