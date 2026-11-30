import { useRef, useState } from 'react';
import type { CSSProperties, PointerEvent, ReactNode, RefObject } from 'react';

type Point = { x: number; y: number };

export function ToyButton({ children, label, className, style, dropZone, add }: {
  children: ReactNode;
  label: string;
  className: string;
  style?: CSSProperties;
  dropZone: RefObject<HTMLElement | null>;
  add: () => void;
}) {
  const gesture = useRef<{ id: number; start: Point; moved: boolean } | null>(null);
  const ignoreClick = useRef(false);
  const [preview, setPreview] = useState<Point | null>(null);

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    ignoreClick.current = false;
    gesture.current = { id: event.pointerId, start: { x: event.clientX, y: event.clientY }, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    if (!active.moved && Math.hypot(event.clientX - active.start.x, event.clientY - active.start.y) < 9) return;
    active.moved = true;
    setPreview({ x: event.clientX, y: event.clientY });
    if (event.clientY < 48) window.scrollBy(0, -13);
    if (event.clientY > window.innerHeight - 48) window.scrollBy(0, 13);
  }

  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    gesture.current = null;
    ignoreClick.current = active.moved || cancelled;
    setPreview(null);
    if (!cancelled && active.moved && dropZone.current?.contains(document.elementFromPoint(event.clientX, event.clientY))) add();
  }

  return (
    <>
      <button type="button" aria-label={label} className={`junior-toy ${className}`} style={style}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish}
        onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)}
        onClick={(event) => { if (event.detail === 0 || !ignoreClick.current) add(); }}>
        {children}
      </button>
      {preview && <div className={`junior-toy junior-drag-preview ${className}`}
        style={{ ...style, left: preview.x, top: preview.y }} aria-hidden="true">{children}</div>}
    </>
  );
}
