"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { FiInfo } from "react-icons/fi";

type Position = {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
};

type Props = {
  text: string;
  label: string;
  children?: ReactNode;
  className?: string;
};

/** Small non-modal explanation: independent button, hover/focus and touch. */
export function InfoTooltip({ text, label, children, className = "" }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const hovered = useRef(false);
  const focused = useRef(false);
  const pinned = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const open = position !== null;

  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);

  const dismiss = useCallback(() => {
    cancelClose();
    pinned.current = false;
    hovered.current = false;
    setPosition(null);
  }, [cancelClose]);

  const show = useCallback(() => {
    cancelClose();
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    if (rect.bottom < 0 || rect.top > viewportHeight) {
      dismiss();
      return;
    }
    const margin = 8;
    const width = Math.min(272, viewportWidth - margin * 2);
    const left = Math.max(
      margin,
      Math.min(rect.left, viewportWidth - width - margin),
    );
    const below = viewportHeight - rect.bottom;
    const above = rect.top;
    const placeBelow = below >= 150 || below >= above;
    setPosition({
      left,
      width,
      ...(placeBelow
        ? { top: Math.max(0, rect.bottom) }
        : { bottom: Math.max(0, viewportHeight - rect.top) }),
      maxHeight: Math.max(32, (placeBelow ? below : above) - margin - 6),
    });
  }, [cancelClose, dismiss]);

  const maybeClose = useCallback(() => {
    cancelClose();
    // Small grace period for the pointer crossing from trigger to popup.
    closeTimer.current = setTimeout(() => {
      if (!hovered.current && !focused.current && !pinned.current) dismiss();
    }, 140);
  }, [cancelClose, dismiss]);

  useEffect(() => {
    if (!open) return;
    let frame = 0;
    const reposition = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(show);
    };
    const onOutside = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !trigger.current?.contains(target) &&
        !bubble.current?.contains(target)
      )
        dismiss();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("keydown", onEscape);
    window.addEventListener("scroll", reposition, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", reposition);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("keydown", onEscape);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open, dismiss, show]);

  useEffect(() => cancelClose, [cancelClose]);

  return (
    <span className="inline-flex shrink-0 items-center align-middle">
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-describedby={id}
        className={`inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center gap-1 rounded-lg px-1 text-rec-text-secondary hover:bg-rec-bg-muted hover:text-rec-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rec-primary)] ${className}`}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse" || event.pointerType === "pen") {
            hovered.current = true;
            show();
          }
        }}
        onPointerLeave={() => {
          hovered.current = false;
          maybeClose();
        }}
        onFocus={() => {
          focused.current = true;
          const element = trigger.current;
          if (element) {
            const rect = element.getBoundingClientRect();
            const visibleAtCenter = document.elementFromPoint(
              rect.left + rect.width / 2,
              rect.top + rect.height / 2,
            );
            // A sticky guide/footer can cover a focused control even when
            // the browser considers it inside the viewport.
            if (!element.contains(visibleAtCenter)) {
              element.scrollIntoView({
                block: "center",
                inline: "nearest",
                behavior: "instant",
              });
            }
          }
          show();
        }}
        onBlur={() => {
          focused.current = false;
          pinned.current = false;
          maybeClose();
        }}
        onClick={() => {
          if (pinned.current) dismiss();
          else {
            pinned.current = true;
            show();
          }
        }}
      >
        {children ?? <FiInfo aria-hidden="true" className="h-4 w-4" />}
      </button>
      {position ? (
        createPortal(
          <span
            ref={bubble}
            className="fixed z-[80] block"
            style={{
              left: position.left,
              width: position.width,
              top: position.top,
              bottom: position.bottom,
              paddingTop: position.top !== undefined ? 6 : 0,
              paddingBottom: position.bottom !== undefined ? 6 : 0,
            }}
            onPointerEnter={() => {
              hovered.current = true;
              cancelClose();
            }}
            onPointerLeave={() => {
              hovered.current = false;
              maybeClose();
            }}
          >
            <span
              id={id}
              role="tooltip"
              data-state="open"
              className="block overflow-y-auto rounded-xl border border-rec-border-default bg-rec-bg-elevated px-3 py-2.5 text-sm leading-relaxed text-rec-text-primary shadow-lg"
              style={{ maxHeight: position.maxHeight }}
            >
              {text}
            </span>
          </span>,
          document.body,
        )
      ) : (
        <span id={id} role="tooltip" data-state="closed" className="sr-only">
          {text}
        </span>
      )}
    </span>
  );
}
