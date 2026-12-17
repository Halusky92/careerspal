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
/** Six rows of 46px. The open menu scrolls after that. */
export const ONBOARD_MENU_MAX = 276;
const ROW = 46;
const EDGE = 8;
const FRAME = 2;

export function placeOnboardMenu(
  anchor: OnboardMenuAnchor,
  viewport: OnboardMenuViewport,
  itemCount: number,
): OnboardMenuPosition {
  const offsetTop = viewport.offsetTop ?? 0;
  const offsetLeft = viewport.offsetLeft ?? 0;
  const wanted = Math.min(ONBOARD_MENU_MAX, Math.max(1, itemCount) * ROW);
  const room = Math.max(0, viewport.height - EDGE * 2 - FRAME);
  const wholeRows = Math.floor(room / ROW) * ROW;
  const maxHeight = Math.min(wanted, wholeRows) || Math.min(wanted, room);
  const spaceBelow = viewport.height - anchor.bottom - ONBOARD_MENU_GAP - EDGE;
  const spaceAbove = anchor.top - ONBOARD_MENU_GAP - EDGE;
  const placeBelow = spaceBelow >= maxHeight || spaceBelow >= spaceAbove;
  const left = anchor.left + offsetLeft;
  const width = anchor.width;
  const limitTop = Math.max(EDGE, viewport.height - EDGE - FRAME - maxHeight);

  if (!placeBelow) {
    let visualTop = anchor.top - ONBOARD_MENU_GAP - maxHeight;
    if (visualTop < EDGE) visualTop = EDGE;
    if (visualTop > limitTop) visualTop = limitTop;
    return {
      placement: "top",
      left,
      width,
      maxHeight,
      bottom: viewport.layoutHeight - (visualTop + offsetTop + maxHeight),
    };
  }

  let visualTop = anchor.bottom + ONBOARD_MENU_GAP;
  if (visualTop > limitTop) visualTop = limitTop;
  if (visualTop < EDGE) visualTop = EDGE;
  return {
    placement: "bottom",
    left,
    width,
    maxHeight,
    top: visualTop + offsetTop,
  };
}
