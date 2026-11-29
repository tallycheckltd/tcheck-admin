/**
 * Events & badges (2026-11-29) — the name tag's geometry in points, the same numbers the server prints
 * with (server/src/services/events/badgeLayout.ts): keep the two in step.
 */
export const CARD = { w: 252, h: 154 };
export const ROWS = { A4: 5, LETTER: 4 } as const;
export const FRONT = {
  logo: { y: 12.5, w: 96, h: 39 }, logoSmall: { y: 8, w: 76, h: 31 },
  nameBase: 80.5, nameBaseWithRole: 74, twoLineBases: [67, 88] as const, twoLineBasesWithRole: [58, 76.5] as const, roleBase: 92,
  programmeBase: 102.5, programmeBaseWithRole: 108, datesBase: 122, datesBaseWithRole: 125.5, barCentre: 137.5, barHeight: 6, textMax: 236,
};
export const BACK = { qr: { x: 18, y: (CARD.h - 104.9) / 2, size: 104.9 }, text: { x: 143, w: 101 } };

export interface BadgeSettings {
  showLogo: boolean; logoDx: number; nameSize: number; nameColor: string; showProgramme: boolean; programmeLabel: string; showDates: boolean; datesLabel: string; showCompany: boolean; showRole: boolean; barColor: string | null;
}

let canvas: HTMLCanvasElement | null = null;
export function textWidth(text: string, size: number, font = 'bold 100px Arial, "Liberation Sans", Helvetica, sans-serif'): number {
  canvas ??= document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return text.length * size * 0.56;
  ctx.font = font;
  return (ctx.measureText(text).width * size) / 100;
}

export function fitName(name: string, size: number, max = FRONT.textMax, twoLineMax = 20): { lines: string[]; size: number } {
  const width = textWidth;
  for (let s = size; s >= Math.min(18, size); s -= 0.5) if (width(name, s) <= max) return { lines: [name], size: s };
  const words = name.split(' ');
  if (words.length > 1) {
    let best: string[] = [name]; let bestW = Infinity;
    for (let i = 1; i < words.length; i += 1) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const w = Math.max(width(pair[0]!, 10), width(pair[1]!, 10));
      if (w < bestW) { best = pair; bestW = w; }
    }
    for (let s = Math.min(twoLineMax, size); s >= 8; s -= 0.5) if (best.every((l) => width(l, s) <= max)) return { lines: best, size: s };
    return { lines: best, size: 8 };
  }
  for (let s = 18; s >= 7; s -= 0.5) if (width(name, s) <= max) return { lines: [name], size: s };
  return { lines: [name], size: 7 };
}

export function datePieces(line: string): { text: string; raised: boolean }[] {
  const out: { text: string; raised: boolean }[] = [];
  let last = 0;
  for (const m of line.matchAll(/(\d)(st|nd|rd|th)\b/g)) {
    out.push({ text: line.slice(last, m.index! + 1), raised: false }, { text: m[2]!, raised: true });
    last = m.index! + 1 + m[2]!.length;
  }
  if (last < line.length) out.push({ text: line.slice(last), raised: false });
  return out;
}
