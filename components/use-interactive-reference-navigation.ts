"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { decodeHashAnchor, extractHashHrefFromTarget } from "@/lib/hash-anchor.mjs";

export interface DebouncedAnnouncementOptions {
  /** Message to announce after `delayMs` when `trigger` changes. */
  message: string;
  /** Value whose change triggers scheduling a debounced announcement (for example, `filterResult`). */
  trigger: unknown;
  /** Optional ref gating whether debounced announcements are active (for example, `hasInteractedRef`). */
  enabledRef?: RefObject<boolean>;
  /** Debounce delay in milliseconds. Defaults to 250. */
  delayMs?: number;
}

export interface UseInteractiveReferenceNavigationOptions {
  /** Returns true when `anchor` is currently hidden by active filters. */
  isAnchorHidden: (anchor: string) => boolean;
  /** Called when navigating to a hidden anchor so the caller can clear filters and reveal it. */
  onRevealHiddenAnchor: (anchor: string) => void;
  /** When true, checks `window.location.hash` on mount and reveals if hidden. Defaults to false. */
  checkInitialHash?: boolean;
  /** Optional mapper from the matched anchor element to the element that should be scrolled into view. */
  resolveScrollTarget?: (element: HTMLElement) => HTMLElement | null;
  /** `ScrollIntoViewOptions.block` value used when scrolling to a revealed anchor. Defaults to `"start"`. */
  scrollBlock?: ScrollLogicalPosition;
  /** When true, passes `behavior: "smooth"` unless `prefers-reduced-motion: reduce` matches. Defaults to false. */
  respectReducedMotionSmooth?: boolean;
  /** Optional debounced polite live-region announcement configuration for filter updates. */
  debouncedAnnouncement?: DebouncedAnnouncementOptions;
}

export interface InteractiveReferenceNavigationResult {
  liveAnnouncement: string;
  announce: (message: string) => void;
  hasPendingScroll: () => boolean;
  flushPendingScroll: () => boolean;
}

export function useInteractiveReferenceNavigation({
  isAnchorHidden,
  onRevealHiddenAnchor,
  checkInitialHash = false,
  resolveScrollTarget,
  scrollBlock = "start",
  respectReducedMotionSmooth = false,
  debouncedAnnouncement,
}: UseInteractiveReferenceNavigationOptions): InteractiveReferenceNavigationResult {
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const pendingScrollAnchorRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const announceRafRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const optionsRef = useRef({
    isAnchorHidden,
    onRevealHiddenAnchor,
    resolveScrollTarget,
    scrollBlock,
    respectReducedMotionSmooth,
  });

  useEffect(() => {
    optionsRef.current = {
      isAnchorHidden,
      onRevealHiddenAnchor,
      resolveScrollTarget,
      scrollBlock,
      respectReducedMotionSmooth,
    };
  });

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (announceRafRef.current !== null) {
        cancelAnimationFrame(announceRafRef.current);
        announceRafRef.current = null;
      }
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, []);

  const announce = useCallback((message: string) => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (announceRafRef.current !== null) {
      cancelAnimationFrame(announceRafRef.current);
      announceRafRef.current = null;
    }
    setLiveAnnouncement("");
    announceRafRef.current = requestAnimationFrame(() => {
      announceRafRef.current = null;
      setLiveAnnouncement(message);
    });
  }, []);

  const hasPendingScroll = useCallback(() => pendingScrollAnchorRef.current !== null, []);

  const flushPendingScroll = useCallback(() => {
    const targetId = pendingScrollAnchorRef.current;
    if (!targetId) return false;
    if (optionsRef.current.isAnchorHidden(targetId)) {
      return false;
    }

    pendingScrollAnchorRef.current = null;
    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }

    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const target = document.getElementById(targetId);
      if (!target) return;

      const {
        resolveScrollTarget: resolveTarget,
        scrollBlock: block,
        respectReducedMotionSmooth: useReducedMotionSmooth,
      } = optionsRef.current;
      const scrollTarget = resolveTarget ? resolveTarget(target) : target;
      if (!scrollTarget) return;

      if (useReducedMotionSmooth) {
        const prefersReducedMotion =
          typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        scrollTarget.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block,
        });
      } else {
        scrollTarget.scrollIntoView({ block });
      }
    });

    return true;
  }, []);

  const hasDebouncedAnnouncement = debouncedAnnouncement !== undefined;
  const debouncedMessage = debouncedAnnouncement?.message;
  const debouncedTrigger = debouncedAnnouncement?.trigger;
  const debouncedEnabledRef = debouncedAnnouncement?.enabledRef;
  const debouncedDelayMs = debouncedAnnouncement?.delayMs ?? 250;

  useEffect(() => {
    if (!hasDebouncedAnnouncement || debouncedMessage === undefined) return;
    if (debouncedEnabledRef && !debouncedEnabledRef.current) return;

    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    debounceTimerRef.current = setTimeout(() => {
      setLiveAnnouncement(debouncedMessage);
      debounceTimerRef.current = null;
    }, debouncedDelayMs);

    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [
    hasDebouncedAnnouncement,
    debouncedMessage,
    debouncedTrigger,
    debouncedEnabledRef,
    debouncedDelayMs,
  ]);

  useEffect(() => {
    function revealAnchorIfHidden(rawHash: string) {
      const anchor = decodeHashAnchor(rawHash);
      if (!anchor) return;
      if (optionsRef.current.isAnchorHidden(anchor)) {
        pendingScrollAnchorRef.current = anchor;
        optionsRef.current.onRevealHiddenAnchor(anchor);
      }
    }

    function handleHashChange() {
      revealAnchorIfHidden(window.location.hash);
    }

    function handleDocumentClick(event: MouseEvent) {
      const href = extractHashHrefFromTarget(event.target);
      if (!href) return;
      revealAnchorIfHidden(href);
    }

    if (checkInitialHash) {
      revealAnchorIfHidden(window.location.hash);
    }
    window.addEventListener("hashchange", handleHashChange);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [checkInitialHash]);

  return {
    liveAnnouncement,
    announce,
    hasPendingScroll,
    flushPendingScroll,
  };
}
