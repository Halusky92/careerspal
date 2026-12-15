import Link from "next/link";
import { redirect } from "next/navigation";

const getParam = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = (await searchParams) || {};
  const done = resolved.done === "1" || resolved.done === "true";
  const error = resolved.error === "1" || resolved.error === "true";
  const token = getParam(resolved.token);
  if (token && !done && !error) {
    redirect(`/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`);
  }

  return (
    <div className="bg-[#282241] pb-8 text-white">
      <div className="max-w-lg mx-auto px-4 sm:px-6 pt-10">
        <div className="rounded-xl border border-[#E0D4AC] bg-[#F8F4E7] p-5 text-[#29243B]">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#706653]">Job alerts</p>
          <h1 className="mt-1 text-xl font-semibold text-[#29243B]">
            {error ? "Could not unsubscribe" : done ? "You’re unsubscribed" : "Unsubscribe"}
          </h1>
          <p className="mt-2 text-sm text-[#706653]">
            {error
              ? "The link is missing or expired. Use the unsubscribe link in a recent email."
              : done
                ? "You will not get further CareersPal alert emails at this address."
                : "Open the unsubscribe link from your alert email to stop messages."}
          </p>
          <div className="mt-4 flex gap-2">
            <Link href="/jobs" className="inline-flex h-9 items-center rounded-lg bg-[#0D9488] px-4 text-sm font-medium text-white hover:bg-[#0F766E]">
              Browse jobs
            </Link>
            <Link href="/alerts" className="inline-flex h-9 items-center rounded-lg border border-[#E0D4AC] bg-[#F5EDCF] px-4 text-sm font-medium text-[#29243B]">
              Subscribe again
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
