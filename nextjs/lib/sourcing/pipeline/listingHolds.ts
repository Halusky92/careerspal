/** Approved 21 Dec evening-audit cards. Pending review hides the public URL. */

export const EVENING_AUDIT_UNPUBLISH = [
  {
    jobId: "adfb4d0f-5e05-44d0-a8fa-425e9cbabd5f",
    note: "salary_ote_only: PermitFlow Operations Lead (Midwest Remote) has no separate base salary.",
  },
  {
    jobId: "ec3eb34b-85c2-4480-bfb2-dcb9d475de97",
    note: "salary_ote_only: PermitFlow Operations Lead (Fully Remote) has no separate base salary.",
  },
  {
    jobId: "da4fa1d6-c243-4719-b246-bbf838bc8909",
    note: "onsite_only: Checkr Product Operations Manager is in the office 3+ days a week.",
  },
  {
    jobId: "37ca9916-3084-42e5-8db9-5157db0d874b",
    note: "duplicate: keep Airbnb Greenhouse 8474214.",
  },
  {
    jobId: "c24ef5d9-0600-4445-a5be-ef44f135b0ab",
    note: "duplicate: keep Zensurance Lever c06e7f6d.",
  },
  {
    jobId: "2affded3-1eea-4f92-b051-eca84527e591",
    note: "original posting is gone: Samsara Greenhouse 7558150.",
  },
] as const;

/** Live cards the same pass must leave published. */
export const EVENING_AUDIT_KEEP = [
  "2b2c032d-e3c7-40cd-833d-f81dad84290f",
  "060f6e02-17bb-44b2-8a75-73ba9a1c8922",
  "dd268404-8d18-46a5-bbf3-b28b08354f3d",
  "976c1a2f-074b-4417-be3f-2129b77be54a",
  "5a9b486f-9eaf-4558-b629-418f51bca292",
] as const;

const KEEP_IDS = new Set<string>(EVENING_AUDIT_KEEP);

export function eveningAuditKeepsJob(jobId?: string | null) {
  return KEEP_IDS.has(String(jobId || "").trim());
}

/** Named live cards the C3/C4 keep list must leave published. City-card companies stay on current posting data. */
export const C3_OPERATIONAL_KEEP = [
  "976c1a2f-074b-4417-be3f-2129b77be54a",
  "5a9b486f-9eaf-4558-b629-418f51bca292",
  "09e27767-0866-4097-8401-cf2a2679625b",
  "a6125bc0-d57b-4df5-bc3c-062d5d71b220",
  "dd268404-8d18-46a5-bbf3-b28b08354f3d",
  "1a6313d9-b03b-4762-b2aa-a7e37e787a96",
  "06e24955-4b0a-4dd9-9865-ce6f84cd6533",
  "c40d9713-6ffa-412d-94cb-3a6063ebbd9a",
  "2b2c032d-e3c7-40cd-833d-f81dad84290f",
  "060f6e02-17bb-44b2-8a75-73ba9a1c8922",
] as const;

const OPERATIONAL_KEEP_IDS = new Set<string>([...EVENING_AUDIT_KEEP, ...C3_OPERATIONAL_KEEP]);

export function sourcedRefreshKeepsJob(jobId?: string | null) {
  return OPERATIONAL_KEEP_IDS.has(String(jobId || "").trim());
}

/** Ashby postings whose only figure is OTE. Other PermitFlow bands stay. */
export const OTE_ONLY_EXTERNAL_IDS = [
  "8a4f2835-e2f1-4d7b-8f92-6f4bf639be7e",
  "88554acb-8afe-4804-81bb-dc981ea37819",
] as const;

const OTE_ONLY = new Set<string>(OTE_ONLY_EXTERNAL_IDS);

export function salaryIsOteOnlyExternalId(id?: string | null) {
  return OTE_ONLY.has(String(id || "").trim());
}
