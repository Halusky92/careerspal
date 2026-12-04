export const PLAN_PRICES = {
  startPack: 0,
  test: 1,
  standard: 79,
  pro: 149,
  elite: 249,
} as const;

export const formatUsd = (amount: number) => `$${amount}`;

export const PLAN_PRICE_LINE =
  `Standard ${formatUsd(PLAN_PRICES.standard)} / Featured Pro ${formatUsd(PLAN_PRICES.pro)} / Elite ${formatUsd(PLAN_PRICES.elite)}, each for 30 days.`;

export const PLAN_PRICE_SHORT = PLAN_PRICE_LINE;
