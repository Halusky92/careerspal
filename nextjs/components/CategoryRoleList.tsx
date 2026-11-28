"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ApplyClickLink } from "./JobAnalytics";
import { applyLinkReady } from "../lib/applyGate";

export type CategoryRoleItem = {
  id: string;
  title: string;
  company: string;
  meta: string;
  salary: string;
  href: string;
  applyUrl: string;
  place: string;
  work: string;
};

const PLACES = ["United States", "Europe", "Worldwide", "Other locations"] as const;
const WORKS = ["Remote", "Hybrid"] as const;

function Group({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: string;
  options: { label: string; count: number }[];
  onPick: (label: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <details className="group">
      <summary className="flex h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 truncate text-slate-900">{value || label}</span>
        <svg className="h-3.5 w-3.5 shrink-0 text-slate-400 group-open:rotate-180" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="mt-1 rounded-lg border border-slate-100 py-1">
        {options.map((option) => (
          <button
            key={option.label}
            type="button"
            onClick={(event) => {
              onPick(option.label);
              const details = event.currentTarget.closest("details");
              if (details) details.open = false;
            }}
            className={[
              "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-slate-50",
              value === option.label ? "bg-indigo-50 font-medium text-indigo-700" : "text-slate-900",
            ].join(" ")}
          >
            <span>{option.label}</span>
            <span className="text-xs tabular-nums text-slate-400">{option.count}</span>
          </button>
        ))}
      </div>
    </details>
  );
}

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
        <Group
          label="Work type"
          value={work}
          options={workOptions}
          onPick={(label) => setWork((current) => (current === label ? "" : label))}
        />
        <Group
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
                    <div className="min-w-0">
                      <Link href={role.href} className="text-sm font-semibold text-slate-900 hover:text-indigo-700">
                        {role.title}
                      </Link>
                      <div className="mt-1 text-xs text-slate-500">{role.meta}</div>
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
