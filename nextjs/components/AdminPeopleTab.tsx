"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import type { PublicPerson } from "../lib/publicPerson";
import type { Job } from "../types";
import AdminInbox from "./AdminInbox";

type ShortItem = { id: string; jobId: string; jobTitle: string; person: PublicPerson | null };

export default function AdminPeopleTab({ jobs }: { jobs: Job[] }) {
  const { accessToken } = useSupabaseAuth();
  const [people, setPeople] = useState<PublicPerson[]>([]);
  const [items, setItems] = useState<ShortItem[]>([]);
  const [jobId, setJobId] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    if (!accessToken) return;
    const [peopleRes, shortRes] = await Promise.all([
      authFetch("/api/people", {}, accessToken),
      authFetch("/api/people/shortlist", {}, accessToken),
    ]);
    const peopleData = (await peopleRes.json()) as { people?: PublicPerson[] };
    const shortData = (await shortRes.json()) as { items?: ShortItem[] };
    setPeople(peopleData.people || []);
    setItems(shortData.items || []);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const attach = async (profileId: string) => {
    if (!jobId) {
      setMsg("Pick a job first.");
      return;
    }
    setMsg("");
    await authFetch(
      "/api/people/shortlist",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, profileId }),
      },
      accessToken,
    );
    await load();
  };

  const remove = async (item: ShortItem) => {
    if (!item.person) return;
    await authFetch(
      "/api/people/shortlist",
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: item.jobId, profileId: item.person.id }),
      },
      accessToken,
    );
    await load();
  };

  const liveJobs = jobs.filter((job) => job.status === "published" || job.status === "pending_review");

  return (
    <div className="space-y-6">
      <AdminInbox />
      <div className="rounded-xl border border-[#514A68] bg-[#3A3454] p-4">
        <p className="text-sm font-medium text-[#F4F1FA]">Attach seekers to a listing</p>
        <p className="mt-1 text-xs text-[#BDB7CD]">
          Only after you review the role. The employer then sees these people on their dashboard. Not an SLA and not a volume promise.
        </p>
        <select
          value={jobId}
          onChange={(event) => setJobId(event.target.value)}
          className="cp-field mt-3 h-10 w-full max-w-md rounded-lg px-3 text-sm"
        >
          <option value="">Select a job…</option>
          {liveJobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.title} · {job.company}
            </option>
          ))}
        </select>
        {msg ? <p className="mt-2 text-xs text-rose-600">{msg}</p> : null}
      </div>

      <div className="rounded-xl border border-[#514A68] bg-[#3A3454] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#514A68] text-sm font-medium text-[#F4F1FA]">
          Opted-in profiles ({people.length})
        </div>
        {people.length === 0 ? (
          <p className="px-4 py-8 text-sm text-[#BDB7CD]">No seekers chose employer visibility yet.</p>
        ) : (
          <ul className="divide-y divide-[#514A68]">
            {people.map((person) => (
              <li key={person.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[#F4F1FA]">{person.name}</div>
                  <div className="text-xs text-[#BDB7CD] truncate">{person.headline || "—"}</div>
                </div>
                {person.token ? (
                  <Link href={`/p/${person.token}`} className="text-xs font-medium text-[#5EEAD4]">
                    Open
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => attach(person.id)}
                  className="h-8 px-3 rounded-lg bg-[#0F766E] text-white text-xs font-medium"
                >
                  Attach
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-[#514A68] bg-[#3A3454] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#514A68] text-sm font-medium text-[#F4F1FA]">Attached to jobs</div>
        {items.length === 0 ? (
          <p className="px-4 py-8 text-sm text-[#BDB7CD]">Nothing attached yet.</p>
        ) : (
          <ul className="divide-y divide-[#514A68]">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-[#F4F1FA]">{item.person?.name || "Seeker"}</div>
                  <div className="text-xs text-[#BDB7CD]">{item.jobTitle}</div>
                </div>
                <button type="button" onClick={() => remove(item)} className="text-xs text-rose-600">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
