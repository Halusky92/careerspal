"use client";

import { useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ApplyClickLink } from "./JobAnalytics";
import { applyLinkReady } from "../lib/applyGate";
import CompanyLogo from "./CompanyLogo";
import FilterMenu from "./FilterMenu";

export type CategoryRoleItem = {
  id: string;
  title: string;
  company: string;
  logo: string;
  website: string;
  meta: string;
  salary: string;
  href: string;
  applyUrl: string;
  place: string;
  work: string;
};

const PLACES = ["United States", "Europe", "Worldwide", "Other locations"] as const;
const WORKS = ["Remote", "Hybrid"] as const;

export default function CategoryRoleList({
  roles,
  idleNote,
  initialPlace = "",
  initialWork = "",
}: {
  roles: CategoryRoleItem[];
  idleNote: string;
  initialPlace?: string;
  initialWork?: string;
}) {
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState(initialPlace);
  const [work, setWork] = useState(initialWork);

  useLayoutEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextPlace = params.get("place") || "";
    const nextWork = params.get("work") || "";
    if ((PLACES as readonly string[]).includes(nextPlace)) setPlace(nextPlace);
    if ((WORKS as readonly string[]).includes(nextWork)) setWork(nextWork);
  }, []);
  const needle = query.trim().toLowerCase();

  const visible = useMemo(
    () =>
      roles.filter((role) => {
        if (needle && !role.title.toLowerCase().includes(needle)) return false;
        if (place && role.place !== place) return false;
        if (work && role.work !== work) return false;
        return true;
      }),
    [roles, needle, place, work],
  );

  const workOptions = WORKS.map((label) => ({
    label,
    count: roles.filter((role) => (!needle || role.title.toLowerCase().includes(needle)) && (!place || role.place === place) && role.work === label).length,
  })).filter((row) => row.count > 0 || row.label === work);

  const placeOptions = PLACES.map((label) => ({
    label,
    count: roles.filter((role) => (!needle || role.title.toLowerCase().includes(needle)) && (!work || role.work === work) && role.place === label).length,
  })).filter((row) => row.count > 0 || row.label === place);

  const filtersOn = Boolean(needle || place || work);
  const note = filtersOn ? `${visible.length} of ${roles.length} roles match.` : idleNote;

  return (
    <>
      <p className="px-4 pt-4 text-sm text-slate-600 sm:px-5">{note}</p>
      <div className="space-y-2 border-t border-slate-100 px-4 py-3 sm:px-5">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-900">Filters</div>
          {filtersOn ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setPlace("");
                setWork("");
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Reset
            </button>
          ) : (
            <span className="text-xs text-slate-400">Reset</span>
          )}
        </div>
        <input
          value={query}
          placeholder="Title"
          aria-label="Search roles"
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none"
        />
        <FilterMenu
          label="Work type"
          value={work}
          options={workOptions}
          onPick={(label) => setWork((current) => (current === label ? "" : label))}
        />
        <FilterMenu
          label="Location"
          value={place}
          options={placeOptions}
          onPick={(label) => setPlace((current) => (current === label ? "" : label))}
        />
      </div>
      <div className="px-4 py-4 sm:px-5">
        {visible.length === 0 ? (
          <p className="text-sm text-slate-600">No roles match these filters.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((role) => {
              const canApply = applyLinkReady(role.applyUrl);
              return (
                <li key={role.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-0.5 h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5">
                        <CompanyLogo
                          name={role.company}
                          logoUrl={role.logo}
                          website={role.website}
                          className="h-full w-full overflow-hidden rounded-md bg-white"
                          imageClassName="h-full w-full object-contain"
                          fallbackClassName="text-[10px]"
                        />
                      </div>
                      <div className="min-w-0">
                      <Link href={role.href} className="text-sm font-semibold text-slate-900 hover:text-indigo-700">
                        {role.title}
                      </Link>
                      <div className="mt-1 text-xs text-slate-500">{role.meta}</div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-semibold tabular-nums text-slate-900">{role.salary}</div>
                      <div className="mt-1 flex items-center justify-end gap-3">
                        {canApply ? (
                          <ApplyClickLink jobId={role.id} href={role.applyUrl} external className="text-xs font-medium text-indigo-700 hover:text-indigo-800">
                            Apply
                          </ApplyClickLink>
                        ) : null}
                        <Link href={role.href} className="text-xs font-medium text-slate-500 hover:text-slate-800">
                          View
                        </Link>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
