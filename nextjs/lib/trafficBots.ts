import { classifyTrafficAgent } from "./visitClassify";

export function isLikelyBot(userAgent?: string | null) {
  return classifyTrafficAgent(userAgent) !== "human";
}
