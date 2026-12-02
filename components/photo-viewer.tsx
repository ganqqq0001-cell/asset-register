"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";

export type ViewerPhoto = { title: string; src: string };

export function PhotoViewer({ photos, initialIndex, onClose }: {
  photos: ViewerPhoto[];
  initialIndex: number;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const [index, setIndex] = useState(initialIndex);
  const [zoomWidth, setZoomWidth] = useState<number>();
  const photo = photos[index];

  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    modal.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      modal.close();
      document.body.style.overflow = previousOverflow;
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const area = stage.current;
    if (!area) return;
    area.scrollLeft = zoomWidth ? (area.scrollWidth - area.clientWidth) / 2 : 0;
    area.scrollTop = zoomWidth ? (area.scrollHeight - area.clientHeight) / 2 : 0;
  }, [zoomWidth]);

  function move(offset: number) {
    const next = index + offset;
    if (next < 0 || next >= photos.length) return;
    setIndex(next);
    setZoomWidth(undefined);
  }

  function toggleZoom() {
    setZoomWidth(zoomWidth ? undefined : (image.current?.offsetWidth || 1) * 2);
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (zoomWidth || photos.length < 2 || event.button !== 0 || !event.isPrimary) {
      gesture.current = null;
      return;
    }
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    gesture.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.3) move(dx < 0 ? 1 : -1);
  }

  if (!photo) return null;

  return <dialog ref={dialog} className="photo-viewer" aria-labelledby="photo-viewer-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onKeyDown={(event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }}>
    <header className="photo-viewer-header">
      <div><h2 id="photo-viewer-title">{photo.title}</h2>
        <p className="photo-viewer-page" aria-live="polite">{index + 1} / {photos.length}</p>
      </div>
      <button type="button" className="viewer-button" aria-label="關閉照片" autoFocus onClick={onClose}><X size={23} /></button>
    </header>
    <div ref={stage} className={`photo-viewer-stage${zoomWidth ? " is-zoomed" : ""}`}
      onPointerDown={pointerDown} onPointerUp={pointerUp} onPointerCancel={() => { gesture.current = null; }}>
      <div className="photo-viewer-image">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={image} key={index} src={photo.src} alt={photo.title} draggable={false} style={zoomWidth ? { width: zoomWidth } : undefined} />
      </div>
    </div>
    <footer className="photo-viewer-footer">
      <div className="photo-viewer-controls">
        <button type="button" className="viewer-button" aria-label="上一張照片" disabled={index === 0} onClick={() => move(-1)}><ChevronLeft size={24} /></button>
        <button type="button" className="viewer-button viewer-zoom" onClick={toggleZoom}>
          {zoomWidth ? <ZoomOut size={19} /> : <ZoomIn size={19} />}{zoomWidth ? "縮小" : "再放大"}
        </button>
        <button type="button" className="viewer-button" aria-label="下一張照片" disabled={index === photos.length - 1} onClick={() => move(1)}><ChevronRight size={24} /></button>
      </div>
      <p>{zoomWidth ? "滑動可查看放大的細節" : photos.length > 1 ? "左右滑動切換照片" : ""}</p>
    </footer>
  </dialog>;
}
