"use client";

import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { usePathname } from "next/navigation";
import { DocsLayout, type DocsLayoutProps } from "fumadocs-ui/layouts/docs";
import {
  Sidebar,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
  type SidebarProps,
} from "fumadocs-ui/layouts/docs/slots/sidebar";

const MOBILE_DRAWER_ID = "nd-sidebar-mobile";
const DESKTOP_SIDEBAR_ID = "nd-sidebar";
const DESKTOP_SIDEBAR_PANEL_SELECTOR = "[data-sidebar-panel]";
const SIDEBAR_COLLAPSE_TRIGGER_SELECTOR = "button[data-collapsed]";
const RADIX_POPPER_SELECTOR = "[data-radix-popper-content-wrapper]";
const CHANNEL_MENU_SELECTOR = "[data-channel-menu]";
const SKIP_INERT_TAGS = new Set(["SCRIPT", "STYLE", "LINK", "META", "TEMPLATE"]);

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary",
  "iframe",
  "[contenteditable]:not([contenteditable='false'])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

const DEFAULT_DIALOG_LABEL = "Navigation sidebar";
const DEFAULT_COLLAPSE_SIDEBAR_LABEL = "Collapse navigation sidebar";
const DEFAULT_EXPAND_SIDEBAR_LABEL = "Expand navigation sidebar";

interface DesktopSidebarLabels {
  collapseSidebarLabel: string;
  expandSidebarLabel: string;
}

const MobileDrawerDialogLabelContext = createContext<string>(DEFAULT_DIALOG_LABEL);
const DesktopSidebarLabelsContext = createContext<DesktopSidebarLabels>({
  collapseSidebarLabel: DEFAULT_COLLAPSE_SIDEBAR_LABEL,
  expandSidebarLabel: DEFAULT_EXPAND_SIDEBAR_LABEL,
});

export interface AccessibleDocsLayoutProps extends DocsLayoutProps {
  dialogLabel?: string;
  collapseSidebarLabel?: string;
  expandSidebarLabel?: string;
}

interface InertRecord {
  element: HTMLElement;
  hadInertAttribute: boolean;
  previousInert: boolean;
}

function isElementVisible(element: HTMLElement): boolean {
  if (element.hidden) return false;
  if (typeof element.closest === "function" && element.closest("[hidden], [inert]")) {
    return false;
  }
  const view = element.ownerDocument?.defaultView;
  if (view && typeof view.getComputedStyle === "function") {
    const style = view.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }
  }
  return true;
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((element) => isElementVisible(element));
}

function findDrawerOverlay(drawer: HTMLElement): HTMLElement | null {
  const prev = drawer.previousElementSibling;
  if (prev && prev.tagName === "DIV" && prev.hasAttribute("data-state")) {
    return prev as HTMLElement;
  }
  return null;
}

function hasOpenNestedPopover(drawer: HTMLElement, doc: Document): boolean {
  if (drawer.querySelector(CHANNEL_MENU_SELECTOR)) {
    return true;
  }
  const openPopper =
    doc.querySelector(`${RADIX_POPPER_SELECTOR} [data-state="open"]`) ??
    doc.querySelector(RADIX_POPPER_SELECTOR);
  return Boolean(openPopper);
}

function isInsideRadixPopper(node: EventTarget | null): boolean {
  if (!node || typeof (node as Element).closest !== "function") {
    return false;
  }
  return Boolean((node as Element).closest(RADIX_POPPER_SELECTOR));
}

function applyBackgroundInert(drawer: HTMLElement, doc: Document): InertRecord[] {
  const records: InertRecord[] = [];
  const overlay = findDrawerOverlay(drawer);
  let current: HTMLElement | null = drawer;

  while (current && current !== doc.body) {
    const parent: HTMLElement | null = current.parentElement;
    if (!parent) break;

    for (const child of Array.from(parent.children)) {
      const sibling = child as HTMLElement;
      if (sibling === current || sibling === overlay) continue;
      if (SKIP_INERT_TAGS.has(sibling.tagName)) continue;
      if (typeof sibling.matches === "function" && sibling.matches(RADIX_POPPER_SELECTOR)) {
        continue;
      }

      const hadInertAttribute = sibling.hasAttribute("inert");
      const previousInert = Boolean(sibling.inert);
      records.push({ element: sibling, hadInertAttribute, previousInert });

      if (!previousInert) {
        sibling.inert = true;
      }
      if (!hadInertAttribute) {
        sibling.setAttribute("inert", "");
      }
    }

    current = parent;
  }

  return records;
}

function restoreBackgroundInert(records: InertRecord[]): void {
  for (const { element, hadInertAttribute, previousInert } of records) {
    if (!previousInert) {
      element.inert = false;
    }
    if (!hadInertAttribute) {
      element.removeAttribute("inert");
    }
  }
}

export interface MobileDrawerAccessibilityOptions {
  drawer: HTMLElement;
  doc: Document;
  dialogLabel: string;
  onClose: () => void;
  shouldRestoreFocus?: () => boolean;
}

export function attachMobileDrawerAccessibility({
  drawer,
  doc,
  dialogLabel,
  onClose,
  shouldRestoreFocus,
}: MobileDrawerAccessibilityOptions): () => void {
  const previousActiveElement =
    doc.activeElement && typeof (doc.activeElement as HTMLElement).focus === "function"
      ? (doc.activeElement as HTMLElement)
      : null;

  const previousRole = drawer.getAttribute("role");
  const previousAriaModal = drawer.getAttribute("aria-modal");
  const previousAriaLabel = drawer.getAttribute("aria-label");
  const previousTabIndex = drawer.getAttribute("tabindex");

  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-modal", "true");
  drawer.setAttribute("aria-label", dialogLabel);

  const inertRecords = applyBackgroundInert(drawer, doc);

  function focusDrawerInitialElement(): void {
    const focusables = getFocusableElements(drawer);
    if (focusables.length > 0) {
      focusables[0].focus();
      return;
    }
    if (!drawer.hasAttribute("tabindex")) {
      drawer.setAttribute("tabindex", "-1");
    }
    drawer.focus();
  }

  focusDrawerInitialElement();

  let disposed = false;
  let rafId: number | null = null;
  const view = doc.defaultView;
  if (
    view &&
    typeof view.requestAnimationFrame === "function" &&
    (!doc.activeElement || !drawer.contains(doc.activeElement))
  ) {
    rafId = view.requestAnimationFrame(() => {
      rafId = null;
      if (!disposed && (!doc.activeElement || !drawer.contains(doc.activeElement))) {
        focusDrawerInitialElement();
      }
    });
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      if (event.defaultPrevented || hasOpenNestedPopover(drawer, doc)) {
        return;
      }
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    if (isInsideRadixPopper(doc.activeElement)) {
      return;
    }

    const focusables = getFocusableElements(drawer);
    if (focusables.length === 0) {
      event.preventDefault();
      if (!drawer.hasAttribute("tabindex")) {
        drawer.setAttribute("tabindex", "-1");
      }
      drawer.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = doc.activeElement as HTMLElement | null;

    if (!active || !drawer.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  doc.addEventListener("keydown", handleKeyDown);

  return () => {
    disposed = true;
    if (rafId !== null && view && typeof view.cancelAnimationFrame === "function") {
      view.cancelAnimationFrame(rafId);
    }

    doc.removeEventListener("keydown", handleKeyDown);
    restoreBackgroundInert(inertRecords);

    if (previousRole === null) drawer.removeAttribute("role");
    else drawer.setAttribute("role", previousRole);

    if (previousAriaModal === null) drawer.removeAttribute("aria-modal");
    else drawer.setAttribute("aria-modal", previousAriaModal);

    if (previousAriaLabel === null) drawer.removeAttribute("aria-label");
    else drawer.setAttribute("aria-label", previousAriaLabel);

    if (previousTabIndex === null) drawer.removeAttribute("tabindex");
    else drawer.setAttribute("tabindex", previousTabIndex);

    const canRestoreFocus = shouldRestoreFocus ? shouldRestoreFocus() : true;
    if (canRestoreFocus && previousActiveElement && previousActiveElement.isConnected) {
      previousActiveElement.focus();
    }
  };
}

function MobileDrawerAccessibilityController() {
  const { open, setOpen, mode } = useSidebar();
  const pathname = usePathname() ?? "";
  const dialogLabel = useContext(MobileDrawerDialogLabelContext);

  const isDrawerOpen = mode === "drawer" && open;
  const modeRef = useRef(mode);
  const pathnameRef = useRef(pathname);
  const setOpenRef = useRef(setOpen);

  useEffect(() => {
    modeRef.current = mode;
    pathnameRef.current = pathname;
    setOpenRef.current = setOpen;
  });

  useEffect(() => {
    if (!isDrawerOpen) return;

    const drawer = document.getElementById(MOBILE_DRAWER_ID);
    if (!drawer) return;

    const openedPathname = pathnameRef.current;

    return attachMobileDrawerAccessibility({
      drawer,
      doc: document,
      dialogLabel,
      onClose: () => setOpenRef.current(false),
      shouldRestoreFocus: () =>
        modeRef.current === "drawer" && pathnameRef.current === openedPathname,
    });
  }, [isDrawerOpen, dialogLabel]);

  return null;
}

function setElementInert(element: HTMLElement | null, inert: boolean): void {
  if (!element) return;
  if (inert) {
    element.inert = true;
    if (!element.hasAttribute("inert")) {
      element.setAttribute("inert", "");
    }
  } else {
    element.inert = false;
    if (element.hasAttribute("inert")) {
      element.removeAttribute("inert");
    }
  }
}

function getCollapseTriggers(
  sidebar: HTMLElement | null,
  panel: HTMLElement | null,
): HTMLElement[] {
  const triggers: HTMLElement[] = [];
  if (sidebar) {
    triggers.push(
      ...Array.from(sidebar.querySelectorAll<HTMLElement>(SIDEBAR_COLLAPSE_TRIGGER_SELECTOR)),
    );
  }
  if (panel) {
    triggers.push(
      ...Array.from(panel.querySelectorAll<HTMLElement>(SIDEBAR_COLLAPSE_TRIGGER_SELECTOR)),
    );
  }
  return triggers;
}

export interface DesktopSidebarAccessibilityOptions {
  sidebar: HTMLElement;
  panel: HTMLElement | null;
  doc: Document;
  collapsed: boolean;
  hovered: boolean;
  collapseLabel: string;
  expandLabel: string;
}

export function syncDesktopSidebarAccessibility({
  sidebar,
  panel,
  doc,
  collapsed,
  hovered,
  collapseLabel,
  expandLabel,
}: DesktopSidebarAccessibilityOptions): void {
  const sidebarVisible = !collapsed || hovered;
  const visibleContainer = sidebarVisible ? sidebar : panel;
  const hiddenContainer = sidebarVisible ? panel : sidebar;

  // Clear inert on the visible container before transferring focus into it.
  setElementInert(visibleContainer, false);

  const activeElement = doc.activeElement;
  if (hiddenContainer && activeElement && hiddenContainer.contains(activeElement)) {
    const targetTrigger = visibleContainer?.querySelector<HTMLElement>(
      SIDEBAR_COLLAPSE_TRIGGER_SELECTOR,
    );
    if (targetTrigger && typeof targetTrigger.focus === "function") {
      targetTrigger.focus();
    }
  }

  setElementInert(hiddenContainer, true);

  const expandedValue = collapsed ? "false" : "true";
  const label = collapsed ? expandLabel : collapseLabel;

  for (const trigger of getCollapseTriggers(sidebar, panel)) {
    trigger.setAttribute("aria-controls", DESKTOP_SIDEBAR_ID);
    trigger.setAttribute("aria-expanded", expandedValue);
    trigger.setAttribute("aria-label", label);
  }
}

export function clearDesktopSidebarAccessibility(
  sidebar: HTMLElement | null,
  panel: HTMLElement | null,
): void {
  setElementInert(sidebar, false);
  setElementInert(panel, false);

  for (const trigger of getCollapseTriggers(sidebar, panel)) {
    trigger.removeAttribute("aria-controls");
    trigger.removeAttribute("aria-expanded");
  }
}

function DesktopSidebarAccessibilityController() {
  const { mode, collapsed } = useSidebar();
  const { collapseSidebarLabel, expandSidebarLabel } = useContext(DesktopSidebarLabelsContext);
  const isDesktopMode = mode === "full";

  const stateRef = useRef({
    collapsed,
    collapseSidebarLabel,
    expandSidebarLabel,
  });

  useEffect(() => {
    stateRef.current = {
      collapsed,
      collapseSidebarLabel,
      expandSidebarLabel,
    };
  });

  const syncFromDom = () => {
    const sidebar = document.getElementById(DESKTOP_SIDEBAR_ID);
    if (!sidebar) return;
    const panel = document.querySelector<HTMLElement>(DESKTOP_SIDEBAR_PANEL_SELECTOR);
    const attrCollapsed = sidebar.getAttribute("data-collapsed");
    const isCollapsed =
      attrCollapsed !== null ? attrCollapsed === "true" : stateRef.current.collapsed;
    const isHovered = sidebar.getAttribute("data-hovered") === "true";

    syncDesktopSidebarAccessibility({
      sidebar,
      panel,
      doc: document,
      collapsed: isCollapsed,
      hovered: isHovered,
      collapseLabel: stateRef.current.collapseSidebarLabel,
      expandLabel: stateRef.current.expandSidebarLabel,
    });
  };

  useEffect(() => {
    if (!isDesktopMode) return;

    const sidebar = document.getElementById(DESKTOP_SIDEBAR_ID);
    if (!sidebar) return;

    syncFromDom();

    const observer =
      typeof MutationObserver === "function"
        ? new MutationObserver(() => {
            syncFromDom();
          })
        : null;

    observer?.observe(sidebar, {
      attributes: true,
      attributeFilter: ["data-collapsed", "data-hovered"],
    });

    return () => {
      observer?.disconnect();
      const currentSidebar = document.getElementById(DESKTOP_SIDEBAR_ID) ?? sidebar;
      const currentPanel = document.querySelector<HTMLElement>(DESKTOP_SIDEBAR_PANEL_SELECTOR);
      clearDesktopSidebarAccessibility(currentSidebar, currentPanel);
    };
  }, [isDesktopMode]);

  useEffect(() => {
    if (!isDesktopMode) return;
    syncFromDom();
  }, [isDesktopMode, collapsed, collapseSidebarLabel, expandSidebarLabel]);

  return null;
}

function AccessibleSidebarRoot(props: SidebarProps) {
  return (
    <>
      <Sidebar {...props} />
      <MobileDrawerAccessibilityController />
      <DesktopSidebarAccessibilityController />
    </>
  );
}

export function AccessibleDocsLayout({
  dialogLabel = DEFAULT_DIALOG_LABEL,
  collapseSidebarLabel = DEFAULT_COLLAPSE_SIDEBAR_LABEL,
  expandSidebarLabel = DEFAULT_EXPAND_SIDEBAR_LABEL,
  slots,
  ...props
}: AccessibleDocsLayoutProps) {
  const desktopSidebarLabels = useMemo(
    () => ({ collapseSidebarLabel, expandSidebarLabel }),
    [collapseSidebarLabel, expandSidebarLabel],
  );

  return (
    <MobileDrawerDialogLabelContext.Provider value={dialogLabel}>
      <DesktopSidebarLabelsContext.Provider value={desktopSidebarLabels}>
        <DocsLayout
          {...props}
          slots={{
            ...slots,
            sidebar: {
              provider: slots?.sidebar?.provider ?? SidebarProvider,
              root: AccessibleSidebarRoot,
              trigger: slots?.sidebar?.trigger ?? SidebarTrigger,
              useSidebar: slots?.sidebar?.useSidebar ?? useSidebar,
            },
          }}
        />
      </DesktopSidebarLabelsContext.Provider>
    </MobileDrawerDialogLabelContext.Provider>
  );
}
