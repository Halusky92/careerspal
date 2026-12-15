import Link from "next/link";
import { redirect } from "next/navigation";
import AlertSubscribedEvent from "../../../components/AlertSubscribedEvent";

const getParam = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export default async function ConfirmAlertsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = (await searchParams) || {};
  const done = resolved.done === "1" || resolved.done === "true";
  const error = resolved.error === "1" || resolved.error === "true";
  const token = getParam(resolved.token);
  if (token && !done && !error) {
    redirect(`/api/alerts/confirm?token=${encodeURIComponent(token)}`);
  }

  return (
    <div className="bg-[#282241] pb-8 text-white">
      <div className="max-w-lg mx-auto px-4 sm:px-6 pt-10">
        <AlertSubscribedEvent done={done && !error} />
        <div className="rounded-xl border border-[#D5CDE3] bg-[#F1EEF7] p-5 text-[#231F33]">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Job alerts</p>
          <h1 className="mt-1 text-xl font-semibold text-[#231F33]">
            {error ? "Could not confirm" : done ? "Alerts are on" : "Confirm alerts"}
          </h1>
          <p className="mt-2 text-sm text-[#5F5A6B]">
            {error
              ? "The link is missing or expired. Subscribe again and use the new email."
              : done
                ? "You’re in. A free account gets the Tuesday email. Premium sends instant matches from your saved filters until the membership ends."
                : "Open the confirm link from your email to start alerts."}
          </p>
          <div className="mt-4 flex gap-2">
            <Link href="/jobs" className="inline-flex h-9 items-center rounded-lg bg-[#0D9488] px-4 text-sm font-medium text-white hover:bg-[#0F766E]">
              Browse jobs
            </Link>
            <Link href="/alerts" className="inline-flex h-9 items-center rounded-lg border border-[#D5CDE3] bg-[#E9E5F0] px-4 text-sm font-medium text-[#231F33]">
              Alert settings
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
