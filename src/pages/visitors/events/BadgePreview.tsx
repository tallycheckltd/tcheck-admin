import { QRCodeSVG } from 'qrcode.react';
import { BACK, CARD, FRONT, datePieces, fitName, textWidth, type BadgeSettings } from './badgeLayout';
import { badgeNo } from './eventsApi';

/** The badge as it prints: front left, back right, the fold down the middle. An example QR, never a real one. */
export function BadgePreview({ settings: s, logo, name, role, company, programme, dates, badgeNumber = 1, side = 'both' }: {
  settings: BadgeSettings; logo: string | null; name: string; role?: string | null; company?: string | null; programme: string; dates: string; badgeNumber?: number; side?: 'both' | 'front';
}) {
  const extra = [s.showRole ? role : null, s.showCompany ? company : null].filter(Boolean).join(' · ') || null;
  const fit = fitName(name || 'Delegate name', s.nameSize, FRONT.textMax, extra ? 17 : 20);
  const two = fit.lines.length === 2;
  const bases = two ? (extra ? FRONT.twoLineBasesWithRole : FRONT.twoLineBases) : [extra ? FRONT.nameBaseWithRole : FRONT.nameBase];
  const L = extra && two ? FRONT.logoSmall : FRONT.logo;
  const cx = CARD.w / 2;
  const serif = 'Constantia, Cambria, Georgia, "Times New Roman", serif';
  const fitSerif = (text: string, size: number) => Math.min(size, (size * FRONT.textMax) / Math.max(1, textWidth(text, size, `bold 100px ${serif}`)));
  const progText = `${s.programmeLabel ? `${s.programmeLabel} ` : ''}${programme || 'Programme'}`;
  const dateText = `${s.datesLabel ? `${s.datesLabel} ` : ''}${dates}`;
  const progSize = fitSerif(progText, extra ? 14 : 16); const dateSize = fitSerif(dateText, extra ? 12.5 : 14);
  const back = fitName(name || 'Delegate name', 12, BACK.text.w, 12);
  const width = side === 'both' ? CARD.w * 2 : CARD.w;
  return (
    <svg viewBox={`-1 -1 ${width + 2} ${CARD.h + 2}`} className="w-full max-w-[560px] rounded-md bg-white shadow-sm ring-1 ring-slate-900/10" role="img" aria-label={`Badge preview for ${name || 'a delegate'}`}>
      <rect x={0} y={0} width={width} height={CARD.h} fill="#fff" stroke="#b4b4b4" strokeWidth={0.6} strokeDasharray="3 2.5" />
      {s.showLogo && logo && <image href={logo} x={(CARD.w - L.w) / 2 + s.logoDx} y={L.y} width={L.w} height={L.h} preserveAspectRatio="xMidYMid meet" />}
      {s.showLogo && !logo && <text x={cx} y={34} textAnchor="middle" fontSize={9} fill="#94a3b8" fontFamily="Arial">Your logo</text>}
      {fit.lines.map((l, i) => <text key={i} x={cx} y={bases[i]} textAnchor="middle" fontSize={fit.size} fontWeight={700} fontFamily='Arial, "Liberation Sans", Helvetica, sans-serif' fill={s.nameColor}>{l}</text>)}
      {extra && <text x={cx} y={FRONT.roleBase} textAnchor="middle" fontSize={Math.min(11.5, (11.5 * FRONT.textMax) / Math.max(1, textWidth(extra, 11.5)))} fontWeight={700} fontFamily="Arial" fill="#333">{extra}</text>}
      {s.showProgramme && <text x={cx} y={extra ? FRONT.programmeBaseWithRole : FRONT.programmeBase} textAnchor="middle" fontSize={progSize} fontWeight={700} fontFamily={serif} fill="#000">{progText}</text>}
      {s.showDates && (
        <text x={cx} y={extra ? FRONT.datesBaseWithRole : FRONT.datesBase} textAnchor="middle" fontSize={dateSize} fontWeight={700} fontFamily={serif} fill="#000">
          {s.datesLabel && <tspan>{s.datesLabel} </tspan>}
          {datePieces(dates).map((p, i, all) => {
            const after = i > 0 && all[i - 1]!.raised;
            return p.raised ? <tspan key={i} fontSize={dateSize * 0.65} dy={-dateSize * 0.33}>{p.text}</tspan> : <tspan key={i} dy={after ? dateSize * 0.33 : 0}>{p.text}</tspan>;
          })}
        </text>
      )}
      {s.barColor && <rect x={0} y={FRONT.barCentre - FRONT.barHeight / 2} width={CARD.w} height={FRONT.barHeight} fill={s.barColor} />}
      {side === 'both' && (
        <g transform={`translate(${CARD.w},0)`}>
          <line x1={0} y1={0} x2={0} y2={CARD.h} stroke="#b4b4b4" strokeWidth={0.6} strokeDasharray="1 3" />
          <g transform={`translate(${BACK.qr.x},${BACK.qr.y})`}><QRCodeSVG value="TCBEXAMPLEEXAMPLEEXAMP" size={BACK.qr.size} level="M" marginSize={0} /></g>
          <g fontFamily="Arial, sans-serif">
            {back.lines.map((l, i) => <text key={i} x={BACK.text.x} y={back.lines.length === 2 ? 33 + i * (back.size + 2) : 41} fontSize={back.size} fontWeight={700} fill="#000">{l}</text>)}
            <text x={BACK.text.x} y={64} fontSize={10} fill="#222">Scan this side</text><text x={BACK.text.x} y={76} fontSize={10} fill="#222">at the barrier</text>
            <text x={BACK.text.x} y={95} fontSize={8.5} fill="#555">Desk code</text><text x={BACK.text.x} y={112} fontSize={18} fontWeight={700} fill="#000">482 913</text>
            <text x={BACK.text.x} y={128} fontSize={8} fill="#555">{(programme || 'Programme').slice(0, 24)}</text><text x={BACK.text.x} y={138.5} fontSize={8} fill="#555">Badge {badgeNo(badgeNumber)}</text>
          </g>
        </g>
      )}
    </svg>
  );
}
