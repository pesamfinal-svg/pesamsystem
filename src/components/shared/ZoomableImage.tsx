// src/components/biuro/ZoomableImage.tsx
'use client';

import React, { useEffect, useRef, useState } from 'react';

interface ZoomableImageProps {
  src: string;
  alt: string;
  className?: string;
}

const MIN_SCALE = 1;
const MAX_SCALE = 6;

export default function ZoomableImage({ src, alt, className = '' }: ZoomableImageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const scaleRef = useRef(scale);
  const offsetRef = useRef(offset);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  scaleRef.current = scale;
  offsetRef.current = offset;

  // Reset zoomu przy zmianie dokumentu
  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, [src]);

  // Płynne przybliżanie kółkiem myszy w kierunku kursora (non-passive, aby zablokować scroll tła)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const currentScale = scaleRef.current;
      const currentOffset = offsetRef.current;
      const zoomFactor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, currentScale * zoomFactor));

      if (nextScale <= 1.01) {
        setScale(1);
        setOffset({ x: 0, y: 0 });
        return;
      }

      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left - rect.width / 2;
      const cursorY = e.clientY - rect.top - rect.height / 2;
      const ratio = nextScale / currentScale;

      const nextX = cursorX - (cursorX - currentOffset.x) * ratio;
      const nextY = cursorY - (cursorY - currentOffset.y) * ratio;

      setScale(nextScale);
      setOffset({ x: nextX, y: nextY });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scaleRef.current <= 1) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offsetRef.current.x,
      origY: offsetRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({
      x: dragStartRef.current.origX + dx,
      y: dragStartRef.current.origY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (scaleRef.current > 1.05) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cursorX = e.clientX - rect.left - rect.width / 2;
    const cursorY = e.clientY - rect.top - rect.height / 2;
    const targetScale = 2.5;
    setScale(targetScale);
    setOffset({
      x: cursorX - cursorX * targetScale,
      y: cursorY - cursorY * targetScale,
    });
  };

  const stepZoom = (delta: number) => {
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scaleRef.current + delta));
    setScale(next);
    if (next <= 1.01) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    }
  };

  const resetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      className={`relative w-full h-full overflow-hidden flex items-center justify-center select-none touch-none ${
        scale > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
      } ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
          transformOrigin: 'center center',
          transition: isDragging ? 'none' : 'transform 80ms ease-out',
        }}
        className="max-w-full max-h-full object-contain rounded shadow pointer-events-none"
      />

      {/* Podpowiedź + pasek szybkiego zoomu */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute bottom-3 right-3 flex items-center gap-1 bg-slate-900/85 backdrop-blur text-white px-2 py-1.5 rounded-xl border border-slate-700/80 shadow-lg text-[11px] font-bold"
      >
        <button
          type="button"
          onClick={() => stepZoom(-0.5)}
          disabled={scale <= 1}
          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 cursor-pointer flex items-center justify-center"
          title="Oddal"
        >
          −
        </button>
        <button
          type="button"
          onClick={resetZoom}
          className="px-2 h-6 rounded-lg hover:bg-slate-700 cursor-pointer font-mono min-w-[48px] text-center"
          title="Resetuj powiększenie (100%)"
        >
          {Math.round(scale * 100)}%
        </button>
        <button
          type="button"
          onClick={() => stepZoom(0.5)}
          disabled={scale >= MAX_SCALE}
          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 cursor-pointer flex items-center justify-center"
          title="Przybliż"
        >
          +
        </button>
      </div>

      {scale === 1 && (
        <div className="absolute bottom-3 left-3 pointer-events-none hidden sm:block bg-slate-900/70 backdrop-blur text-slate-200 px-2.5 py-1 rounded-lg text-[10px] font-semibold">
          🖱️ Kółko myszy: przybliż · 2× klik: zoom · Przeciągnij: przesuń
        </div>
      )}
    </div>
  );
}
