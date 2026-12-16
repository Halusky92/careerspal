/** Position for the onboarding multi-select menu. Fixed overlay, never in document flow. */

export type OnboardMenuAnchor = {
  top: number;
  bottom: number;
  left: number;
  width: number;
};

export type OnboardMenuViewport = {
  /** Visual viewport height. */
  height: number;
  /** Layout viewport height. `position: fixed` bottom is measured against this. */
  layoutHeight: number;
  offsetTop?: number;
  offsetLeft?: number;
};

export type OnboardMenuPosition = {
  placement: "top" | "bottom";
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
};

export const ONBOARD_MENU_GAP = 8;
export const ONBOARD_MENU_MAX = 276;
const ROW = 46;
const EDGE = 8;

export function placeOnboardMenu(
  anchor: OnboardMenuAnchor,
  viewport: OnboardMenuViewport,
  itemCount: number,
): OnboardMenuPosition {
  const offsetTop = viewport.offsetTop ?? 0;
  const offsetLeft = viewport.offsetLeft ?? 0;
  const spaceBelow = viewport.height - anchor.bottom - ONBOARD_MENU_GAP - EDGE;
  const spaceAbove = anchor.top - ONBOARD_MENU_GAP - EDGE;
  const wanted = Math.min(ONBOARD_MENU_MAX, Math.max(1, itemCount) * ROW);
  const flip = spaceBelow < wanted && spaceAbove > spaceBelow;
  const available = flip ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(0, Math.min(ONBOARD_MENU_MAX, available));
  const left = anchor.left + offsetLeft;
  const width = anchor.width;
  if (flip) {
    return {
      placement: "top",
      left,
      width,
      maxHeight,
      bottom: viewport.layoutHeight - (anchor.top + offsetTop) + ONBOARD_MENU_GAP,
    };
  }
  return {
    placement: "bottom",
    left,
    width,
    maxHeight,
    top: anchor.bottom + offsetTop + ONBOARD_MENU_GAP,
  };
}
