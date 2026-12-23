'use client';
import React from 'react';
import { motion } from 'motion/react';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import type { MathVerificationReport } from '@/lib/fintable/types';

interface AuditStampSvgProps {
  report: MathVerificationReport;
  documentNumber: string;
  currency: string;
  issueDate?: string;
}

export function AuditStampSvg({
  report,
  documentNumber,
  currency,
  issueDate,
}: AuditStampSvgProps) {
  const isPass = report.isVerified;
  const strokeColor = isPass ? '#047857' : '#B91C1C';
  const fillTint = isPass ? 'rgba(236, 253, 245, 0.90)' : 'rgba(254, 242, 242, 0.92)';
  const titleText = isPass ? 'SPÓJNY MATEMATYCZNIE' : 'BŁĄD DO WERYFIKACJI';
  const subtitleText = isPass
    ? report.hasRoundingAnnotation
      ? 'Σ OK · ZAOKR. JEDN. POTWIERDZONE'
      : 'Σ NETTO + VAT = BRUTTO (Δ 0,00)'
    : Math.abs(report.deltaGross) > 0.005
      ? `WYKRYTO ROZBIEŻNOŚĆ (Δ ${fmtMoney(report.deltaGross)})`
      : Math.abs(report.deltaVat) > 0.005
        ? `RÓŻNICA NA VAT (Δ ${fmtMoney(report.deltaVat)})`
        : Math.abs(report.deltaNet) > 0.005
          ? `RÓŻNICA NA NETTO (Δ ${fmtMoney(report.deltaNet)})`
          : 'NIEZGODNA REGUŁA VAT / POZ.';

  const displayDate = issueDate || new Date().toISOString().slice(0, 10);
  const shortDocNum = documentNumber.length > 18 ? `${documentNumber.slice(0, 16)}…` : documentNumber;

  return (
    <motion.div
      data-testid="document-audit-stamp"
      initial={{ scale: 1.55, opacity: 0, rotate: -12 }}
      animate={{ scale: 1, opacity: 1, rotate: -6 }}
      transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none select-none drop-shadow-sm"
    >
      <svg
        width="256"
        height="112"
        viewBox="0 0 256 112"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`Pieczątka audytu matematycznego: ${titleText}`}
      >
        {/* Outer stamped rectangular seal */}
        <rect
          x="3"
          y="3"
          width="250"
          height="106"
          rx="8"
          fill={fillTint}
          stroke={strokeColor}
          strokeWidth="3"
        />
        {/* Inner double border */}
        <rect
          x="9"
          y="9"
          width="238"
          height="94"
          rx="5"
          stroke={strokeColor}
          strokeWidth="1.25"
          strokeDasharray="4 2"
        />

        {/* Header label */}
        <text
          x="128"
          y="25"
          textAnchor="middle"
          fill={strokeColor}
          fontSize="9"
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="1.4"
        >
          AUDYT MATEMATYCZNY FIN-AI
        </text>

        {/* Divider */}
        <line x1="22" y1="31" x2="234" y2="31" stroke={strokeColor} strokeWidth="0.9" strokeOpacity="0.6" />

        {/* Main verification verdict */}
        <text
          x="128"
          y="53"
          textAnchor="middle"
          fill={strokeColor}
          fontSize="15"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="0.5"
        >
          {titleText}
        </text>

        {/* Sub-status */}
        <text
          x="128"
          y="71"
          textAnchor="middle"
          fill={strokeColor}
          fontSize="9.2"
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {subtitleText}
        </text>

        {/* Divider */}
        <line x1="22" y1="79" x2="234" y2="79" stroke={strokeColor} strokeWidth="0.9" strokeOpacity="0.6" />

        {/* Footer details: doc number, total, date */}
        <text
          x="128"
          y="94"
          textAnchor="middle"
          fill={strokeColor}
          fontSize="8.1"
          fontWeight="600"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {`${shortDocNum} · ${fmtMoney(report.computedTotalGross)} ${currency} · ${displayDate}`}
        </text>
      </svg>
    </motion.div>
  );
}
