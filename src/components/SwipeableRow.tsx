import React, { useRef, useState } from 'react';

interface SwipeAction {
  label: string;
  onTrigger: () => void;
  tone: 'emerald' | 'amber' | 'rose' | 'indigo';
}

interface SwipeableRowProps {
  enabled?: boolean;
  leftAction?: SwipeAction; // Revealed when swiping right
  rightAction?: SwipeAction; // Revealed when swiping left
  children: React.ReactNode;
}

const TONE_CLASSES: Record<SwipeAction['tone'], string> = {
  emerald: 'bg-emerald-600 text-white',
  amber: 'bg-amber-600 text-white',
  rose: 'bg-rose-600 text-white',
  indigo: 'bg-indigo-600 text-white',
};

export function SwipeableRow({
  enabled = true,
  leftAction,
  rightAction,
  children,
}: SwipeableRowProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lockedHorizontalRef = useRef(false);

  const THRESHOLD = 72;
  const MAX_DRAG = 112;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!enabled || (!leftAction && !rightAction)) return;
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    lockedHorizontalRef.current = false;
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!enabled || startXRef.current === null || startYRef.current === null) return;
    const dx = e.touches[0].clientX - startXRef.current;
    const dy = e.touches[0].clientY - startYRef.current;

    if (!lockedHorizontalRef.current) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        startXRef.current = null;
        setDragging(false);
        setOffsetX(0);
        return;
      }
      if (Math.abs(dx) > 10) {
        lockedHorizontalRef.current = true;
      }
    }

    if (lockedHorizontalRef.current) {
      if (dx > 0 && !leftAction) {
        setOffsetX(0);
        return;
      }
      if (dx < 0 && !rightAction) {
        setOffsetX(0);
        return;
      }
      const clamped = Math.max(-MAX_DRAG, Math.min(MAX_DRAG, dx));
      setOffsetX(clamped);
    }
  };

  const handleTouchEnd = () => {
    if (!enabled) return;
    setDragging(false);
    if (offsetX >= THRESHOLD && leftAction) {
      leftAction.onTrigger();
    } else if (offsetX <= -THRESHOLD && rightAction) {
      rightAction.onTrigger();
    }
    setOffsetX(0);
    startXRef.current = null;
    startYRef.current = null;
    lockedHorizontalRef.current = false;
  };

  return (
    <div className="relative overflow-hidden rounded-2xl">
      {/* Revealed action backgrounds */}
      {enabled && (leftAction || rightAction) && (
        <div className="absolute inset-0 flex items-center justify-between">
          {leftAction ? (
            <div
              className={`h-full flex items-center px-5 text-xs font-semibold transition-opacity ${
                TONE_CLASSES[leftAction.tone]
              } ${offsetX > 16 ? 'opacity-100' : 'opacity-0'}`}
              style={{ width: '50%' }}
            >
              {leftAction.label}
            </div>
          ) : (
            <div />
          )}
          {rightAction ? (
            <div
              className={`h-full flex items-center justify-end px-5 text-xs font-semibold transition-opacity ${
                TONE_CLASSES[rightAction.tone]
              } ${offsetX < -16 ? 'opacity-100' : 'opacity-0'}`}
              style={{ width: '50%' }}
            >
              {rightAction.label}
            </div>
          ) : (
            <div />
          )}
        </div>
      )}

      {/* Foreground card */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="relative z-10"
      >
        {children}
      </div>
    </div>
  );
}
