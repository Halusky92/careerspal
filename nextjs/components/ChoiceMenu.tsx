"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

const hiddenStyle: CSSProperties = {
  position: "fixed",
  top: 0,
  left: 0,
  visibility: "hidden",
  zIndex: 80,
};

export default function ChoiceMenu({
  open,
  anchorRef,
  onClose,
  className,
  maxHeight = 288,
  children,
}: {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  className?: string;
  maxHeight?: number;
  children: ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [style, setStyle] = useState<CSSProperties>(hiddenStyle);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = anchorRef.current;
      const menu = menuRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const view = window.visualViewport;
      const viewTop = view?.offsetTop ?? 0;
      const viewLeft = view?.offsetLeft ?? 0;
      const viewWidth = view?.width ?? window.innerWidth;
      const viewHeight = view?.height ?? window.innerHeight;
      const viewBottom = viewTop + viewHeight;
      const viewRight = viewLeft + viewWidth;
      const gap = 4;
      const margin = 8;
      const width = Math.min(Math.max(rect.width, 0), Math.max(0, viewWidth - margin * 2));
      let left = rect.left;
      if (left + width > viewRight - margin) left = viewRight - margin - width;
      if (left < viewLeft + margin) left = viewLeft + margin;
      const spaceBelow = viewBottom - rect.bottom - margin;
      const spaceAbove = rect.top - viewTop - margin;
      const openUp = spaceBelow < Math.min(maxHeight, 160) && spaceAbove > spaceBelow;
      const available = Math.max(96, (openUp ? spaceAbove : spaceBelow) - gap);
      const cap = Math.min(maxHeight, available);
      const height = Math.min(menu?.scrollHeight || cap, cap);
      let top = openUp ? rect.top - gap - height : rect.bottom + gap;
      if (top < viewTop + margin) top = viewTop + margin;
      if (top + height > viewBottom - margin) top = Math.max(viewTop + margin, viewBottom - margin - height);
      setStyle({
        position: "fixed",
        top,
        left,
        width,
        maxHeight: cap,
        overflowY: "auto",
        overscrollBehavior: "contain",
        zIndex: 80,
        visibility: "visible",
      });
    };
    place();
    const frame = window.requestAnimationFrame(place);
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      closeRef.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, anchorRef, maxHeight]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={menuRef}
      data-cp-choice-menu=""
      className={["cp-choice-menu", className].filter(Boolean).join(" ")}
      style={style}
    >
      {children}
    </div>,
    document.body,
  );
}
