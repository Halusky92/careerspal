
import { ResumeAudit } from "../types";
import { authFetch } from "../lib/authFetch";

export const auditCandidateProfile = async (text: string, accessToken?: string | null): Promise<ResumeAudit> => {
  try {
    const response = await authFetch(
      "/api/ai/resume-audit",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      },
      accessToken,
    );
    const data = (await response.json()) as ResumeAudit & { error?: string };
    if (data?.score !== undefined) return data;
  } catch {
    // fall through
  }
  return {
    score: 50,
    headline: "Analysis Failed",
    strengths: [],
    missingKeywords: [],
    actionPlan: "Please try again later.",
  };
};
