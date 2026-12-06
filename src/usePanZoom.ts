import { useCallback, useEffect, useRef, useState } from "react";

export interface View {
  x: number;
  y: number;
  scale: number;
}

const IDENTITY: View = { x: 0, y: 0, scale: 1 };
const MIN_SCALE = 0.5;
const MAX_SCALE = 8;
const ZOOM_SPEED = 0.002;
/** How far the pointer must move before a press becomes a drag rather than a click. */
const DRAG_THRESHOLD = 4;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Figma-style navigation: the wheel zooms around the cursor and a left-button drag pans.
 * A press that does not move past DRAG_THRESHOLD stays an ordinary click.
 *
 * `viewportRef` goes on a positioned element that fills the screen,
 * `contentRef` on its child that receives the transform (with transform-origin at its centre).
 */
export function usePanZoom() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View>(IDENTITY);
  const [view, setViewState] = useState<View>(IDENTITY);
  const [dragging, setDragging] = useState(false);

  const setView = useCallback((next: View) => {
    viewRef.current = next;
    setViewState(next);
  }, []);

  /**
   * Keeps the zoom level and places the content for a fresh start. Along each axis it is
   * centred if it fits in the viewport, otherwise its start edge (left or top) goes to the
   * viewport's edge. Call after the content has its new layout size.
   */
  const placeAtStart = useCallback(() => {
    const { scale } = viewRef.current;
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) {
      setView({ scale, x: 0, y: 0 });
      return;
    }
    // Content is laid out centred and scaled around its centre, so offset 0 keeps it centred;
    // aligning the start edge moves it by (scale - 1) * size / 2 - layout offset.
    function offset(size: number, layoutOffset: number, viewportSize: number) {
      return size * scale <= viewportSize ? 0 : (scale - 1) * size / 2 - layoutOffset;
    }
    setView({
      scale,
      x: offset(content.offsetWidth, content.offsetLeft, viewport.clientWidth),
      y: offset(content.offsetHeight, content.offsetTop, viewport.clientHeight),
    });
  }, [setView]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    let press: { id: number; x: number; y: number; start: View; moved: boolean } | null = null;
    let suppressClick = false;

    function onWheel(event: WheelEvent) {
      const content = contentRef.current;
      if (!content || !viewport) return;
      event.preventDefault();

      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
      const current = viewRef.current;
      const scale = clamp(current.scale * Math.exp(-delta * ZOOM_SPEED), MIN_SCALE, MAX_SCALE);

      // The content's untransformed centre on screen (offsets ignore transforms);
      // the transform is applied around it.
      const viewportRect = viewport.getBoundingClientRect();
      const originX = viewportRect.left + content.offsetLeft + content.offsetWidth / 2;
      const originY = viewportRect.top + content.offsetTop + content.offsetHeight / 2;
      // Keep the content point under the cursor in place.
      const pointX = (event.clientX - originX - current.x) / current.scale;
      const pointY = (event.clientY - originY - current.y) / current.scale;
      setView({
        scale,
        x: event.clientX - originX - pointX * scale,
        y: event.clientY - originY - pointY * scale,
      });
    }

    function onPointerDown(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, start: viewRef.current, moved: false };
    }

    function onPointerMove(event: PointerEvent) {
      if (!press || event.pointerId !== press.id || !viewport) return;
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (!press.moved) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        press.moved = true;
        viewport.setPointerCapture(press.id);
        window.getSelection()?.removeAllRanges();
        setDragging(true);
      }
      setView({ ...press.start, x: press.start.x + dx, y: press.start.y + dy });
    }

    function onPointerEnd(event: PointerEvent) {
      if (!press || event.pointerId !== press.id) return;
      if (press.moved) {
        // The click that follows a drag must not reveal an answer.
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 0);
        setDragging(false);
      }
      press = null;
    }

    function onClickCapture(event: MouseEvent) {
      if (!suppressClick) return;
      suppressClick = false;
      event.stopPropagation();
      event.preventDefault();
    }

    viewport.addEventListener("wheel", onWheel, { passive: false });
    viewport.addEventListener("pointerdown", onPointerDown);
    viewport.addEventListener("pointermove", onPointerMove);
    viewport.addEventListener("pointerup", onPointerEnd);
    viewport.addEventListener("pointercancel", onPointerEnd);
    viewport.addEventListener("click", onClickCapture, true);
    return () => {
      viewport.removeEventListener("wheel", onWheel);
      viewport.removeEventListener("pointerdown", onPointerDown);
      viewport.removeEventListener("pointermove", onPointerMove);
      viewport.removeEventListener("pointerup", onPointerEnd);
      viewport.removeEventListener("pointercancel", onPointerEnd);
      viewport.removeEventListener("click", onClickCapture, true);
    };
  }, [setView]);

  return { viewportRef, contentRef, view, dragging, placeAtStart };
}
