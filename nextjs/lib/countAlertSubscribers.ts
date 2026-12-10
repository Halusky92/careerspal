import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "./supabaseAdmin";
import { publicSubscriberCount, uniqueConfirmedSubscriberEmails } from "./publicSubscriberCount";

export async function countConfirmedAlertRecipients(): Promise<number> {
  if (!supabaseAdmin) return 0;

  const { data: alerts } = await supabaseAdmin.from("alerts").select("user_id");

  const userIds = [...new Set((alerts || []).map((row) => row.user_id).filter((id): id is string => Boolean(id)))];
  const { data: profiles } = userIds.length
    ? await supabaseAdmin.from("profiles").select("id,email").in("id", userIds)
    : { data: [] };

  return uniqueConfirmedSubscriberEmails(
    [],
    (profiles || []).map((row) => row.email),
  ).length;
}

const readConfirmedAlertRecipients = unstable_cache(
  async () => countConfirmedAlertRecipients(),
  ["public-subscriber-count-v1"],
  { revalidate: 300 },
);

export async function getPublicSubscriberCount(): Promise<number | null> {
  const total = await readConfirmedAlertRecipients();
  return publicSubscriberCount(total);
}
