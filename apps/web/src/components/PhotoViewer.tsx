'use client';

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { Icon, IconButton } from '@/components/ui';
import { photoLabel, type ItemPhoto } from '@/lib/validations/photo';

const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;
/** How far down a finger must move to close the photo. */
const SWIPE_CLOSE = 100;

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(1, zoom));

type Point = { x: number; y: number };

function distance([a, b]: Point[]): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** One photo, full screen. A zoomed photo scrolls, so keys and wheels work. */
export function PhotoViewer({
  photo,
  onClose,
  onDelete,
  onExpired,
}: {
  photo: ItemPhoto;
  onClose: () => void;
  onDelete?: () => void;
  /** The link has stopped working and the photo needs a new one. */
  onExpired: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Point; pinch?: [number, number] }>(undefined);
  const previousZoom = useRef(1);
  const [zoom, setZoom] = useState(1);
  const [ratio, setRatio] = useState(1);
  const label = photoLabel(photo.type);

  // The browser's own dialog keeps focus inside and closes on Escape. It gives
  // focus back only if it closes before React removes it, so not useEffect.
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // Keep the same spot in the middle while the photo grows or shrinks.
  useLayoutEffect(() => {
    const view = viewRef.current!;
    const change = zoom / previousZoom.current;
    previousZoom.current = zoom;
    const { width, height } = imageRef.current!.getBoundingClientRect();
    const scrollFor = (scroll: number, viewSize: number, imageSize: number) => {
      // A photo smaller than the view has empty space before it.
      const space = (size: number) => Math.max(0, (viewSize - size) / 2);
      const spot = scroll + viewSize / 2 - space(imageSize / change);
      return space(imageSize) + spot * change - viewSize / 2;
    };
    view.scrollTo(
      scrollFor(view.scrollLeft, view.clientWidth, width),
      scrollFor(view.scrollTop, view.clientHeight, height),
    );
  }, [zoom]);

  const onPointerDown = (event: PointerEvent) => {
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    const points = [...pointers.current.values()];
    gesture.current =
      points.length === 2
        ? { start: point, pinch: [distance(points), zoom] }
        : { start: point };
  };
  const onPointerMove = (event: PointerEvent) => {
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    const pinch = gesture.current?.pinch;
    if (pinch && pointers.current.size === 2) {
      const [startDistance, startZoom] = pinch;
      const now = distance([...pointers.current.values()]);
      setZoom(clampZoom((startZoom * now) / startDistance));
    } else if (pointers.current.size === 1) {
      viewRef.current!.scrollBy(last.x - point.x, last.y - point.y);
    }
  };
  const onPointerEnd = (event: PointerEvent) => {
    if (!pointers.current.delete(event.pointerId)) return;
    const { start, pinch } = gesture.current!;
    const down = event.clientY - start.y;
    const isSwipe =
      event.type === 'pointerup' && event.pointerType === 'touch' && !pinch;
    if (
      isSwipe &&
      zoom === 1 &&
      down > SWIPE_CLOSE &&
      down > 2 * Math.abs(event.clientX - start.x)
    ) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="cv-viewer"
      data-theme="dark"
      aria-label={`${label} photo`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <IconButton icon="x" label="Close photo" onClick={onClose} />
        <b>{label}</b>
        {onDelete && (
          <IconButton
            icon="trash-2"
            label="Delete photo"
            data-needs-connection=""
            onClick={onDelete}
          />
        )}
        <a
          className="cv-iconbtn"
          href={photo.downloadUrl}
          aria-label="Save to phone"
        >
          <Icon name="download" />
        </a>
      </header>
      <div
        ref={viewRef}
        className="cv-viewer__view"
        role="group"
        aria-label="Photo. Scroll to move when zoomed in."
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={onPointerEnd}
        onDoubleClick={() => setZoom(zoom === 1 ? 2 : 1)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- private photo, not for the image optimizer */}
        <img
          ref={imageRef}
          src={photo.url}
          alt={`${label} photo`}
          draggable={false}
          style={{ '--ratio': ratio, '--zoom': zoom } as CSSProperties}
          onLoad={({ currentTarget: image }) =>
            setRatio(image.naturalWidth / image.naturalHeight)
          }
          onError={onExpired}
        />
      </div>
      <div className="cv-viewer__zoom">
        <IconButton
          icon="minus"
          label="Zoom out"
          disabled={zoom <= 1}
          onClick={() => setZoom(clampZoom(zoom - ZOOM_STEP))}
        />
        <span role="status">{Math.round(zoom * 100)}%</span>
        <IconButton
          icon="plus"
          label="Zoom in"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => setZoom(clampZoom(zoom + ZOOM_STEP))}
        />
      </div>
    </dialog>
  );
}
