"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BOARD_PREFETCH_HREFS, HEADER_PREFETCH_HREFS, warmPages } from "../lib/warmPage";
import { beginJobsNavigation, finishJobsNavigation, jobsNavWait, subscribeJobsNavWait } from "../lib/jobsNavWait";
import { loadBoardIndex } from "../lib/boardIndexCache";
import Compass from "./Compass";
import { useSupabaseAuth } from "./Providers";
import BrandMark from "./BrandMark";
import HeaderBell from "./HeaderBell";
import { showHeaderPremium, showMobileHeaderPremium } from "../lib/headerBell";

function NavIcon({ name }: { name: string }) {
  const props = {
    viewBox: "0 0 24 24",
    className: "h-[18px] w-[18px] shrink-0",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  if (name === "jobs" || name === "listings") {
    return (
      <svg {...props}>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M8 7V5.5A1.5 1.5 0 0 1 9.5 4h5A1.5 1.5 0 0 1 16 5.5V7M3 12h18" />
      </svg>
    );
  }
  if (name === "categories") {
    return (
      <svg {...props}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (name === "companies" || name === "employers") {
    return (
      <svg {...props}>
        <path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16" />
        <path d="M15 9h3a2 2 0 0 1 2 2v10M4 21h16M8 7h2M8 11h2M8 15h2" />
      </svg>
    );
  }
  if (name === "alerts") {
    return (
      <svg {...props}>
        <path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 7H3s3 0 3-7" />
        <path d="M10 19a2 2 0 0 0 4 0" />
      </svg>
    );
  }
  if (name === "pricing") {
    return (
      <svg {...props}>
        <path d="M12 3v18M16 7.5c0-1.5-1.8-2.5-4-2.5s-4 1-4 2.5 1.8 2.5 4 2.5 4 1 4 2.5-1.8 2.5-4 2.5-4-1-4-2.5" />
      </svg>
    );
  }
  if (name === "profile") {
    return (
      <svg {...props}>
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5.5 19c1.4-3 3.6-4.5 6.5-4.5s5.1 1.5 6.5 4.5" />
      </svg>
    );
  }
  if (name === "saved") {
    return (
      <svg {...props}>
        <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-3.2L6 20V5a1 1 0 0 1 1-1z" />
      </svg>
    );
  }
  if (name === "settings") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
      </svg>
    );
  }
  if (name === "dashboard") {
    return (
      <svg {...props}>
        <rect x="3" y="3" width="8" height="8" rx="1.5" />
        <rect x="13" y="3" width="8" height="5" rx="1.5" />
        <rect x="13" y="10" width="8" height="11" rx="1.5" />
        <rect x="3" y="13" width="8" height="8" rx="1.5" />
      </svg>
    );
  }
  if (name === "ops") {
    return (
      <svg {...props}>
        <path d="M4 15l4-4 3 3 5-6 4 4" />
        <path d="M4 19h16" />
      </svg>
    );
  }
  if (name === "confirm") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="8" />
        <path d="M8.5 12.5 11 15l4.5-5" />
      </svg>
    );
  }
  if (name === "post") {
    return (
      <svg {...props}>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M12 11v6M9 14h6" />
      </svg>
    );
  }
  if (name === "list") {
    return (
      <svg {...props}>
        <path d="M9 7h11M9 12h11M9 17h11M4 7h.01M4 12h.01M4 17h.01" />
      </svg>
    );
  }
  if (name === "inbox") {
    return (
      <svg {...props}>
        <path d="M3 12h5l2 3h4l2-3h5" />
        <path d="M4 6h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" />
      </svg>
    );
  }
  if (name === "traffic") {
    return (
      <svg {...props}>
        <path d="M4 19V10M10 19V5M16 19v-7M22 19H2" />
      </svg>
    );
  }
  if (name === "post") {
    return (
      <svg {...props}>
        <path d="M12 5v14M5 12h14" />
      </svg>
    );
  }
  if (name === "help") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="8" />
        <path d="M9.5 9.5a2.5 2.5 0 1 1 3.2 2.4c-.7.3-1.2.9-1.2 1.6V14" />
        <path d="M12 17h.01" />
      </svg>
    );
  }
  if (name === "sign-in") {
    return (
      <svg {...props}>
        <path d="M14 7V5a2 2 0 0 0-2-2H5v18h7a2 2 0 0 0 2-2v-2" />
        <path d="M10 12h10M17 8l4 4-4 4" />
      </svg>
    );
  }
  if (name === "sign-out") {
    return (
      <svg {...props}>
        <path d="M10 7V5a2 2 0 0 1 2-2h7v18h-7a2 2 0 0 1-2-2v-2" />
        <path d="M4 12h10M11 8l4 4-4 4" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M15 4h4v4M14 10l5-5M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" />
    </svg>
  );
}

const AccountIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 text-slate-700" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <circle cx="12" cy="8" r="3.2" />
    <path d="M5.5 19c1.4-3 3.6-4.5 6.5-4.5s5.1 1.5 6.5 4.5" strokeLinecap="round" />
  </svg>
);

const Navbar: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const jobsWait = useSyncExternalStore(subscribeJobsNavWait, jobsNavWait, jobsNavWait);
  const [jobsCountShown, setJobsCountShown] = useState(false);
  const jobsLabel = jobsCountShown && jobsWait.pending ? `${jobsWait.seconds}s` : "Jobs";
  const [menuPath, setMenuPath] = useState(pathname);
  const { profile, signOut, loading: authLoading } = useSupabaseAuth();
  const accountRef = useRef<HTMLDivElement>(null);

  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setIsMenuOpen(false);
    setIsAccountOpen(false);
  }

  useEffect(() => {
    document.body.style.overflow = isMenuOpen ? "hidden" : "unset";
  }, [isMenuOpen]);

  useEffect(() => {
    if (!jobsWait.pending) {
      setJobsCountShown(false);
      return;
    }
    const delay = Math.max(0, 200 - (Date.now() - jobsWait.startedAt));
    const id = window.setTimeout(() => setJobsCountShown(true), delay);
    return () => window.clearTimeout(id);
  }, [jobsWait.pending, jobsWait.startedAt]);

  useEffect(() => {
    if (pathname !== "/jobs") finishJobsNavigation();
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link) return;
      if ((link.getAttribute("href") || "") !== "/jobs") return;
      beginJobsNavigation();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    void loadBoardIndex();
  }, []);

  useEffect(() => {
    warmPages(
      router,
      HEADER_PREFETCH_HREFS.filter((href) => href !== pathname),
    );
    warmPages(
      router,
      BOARD_PREFETCH_HREFS.filter((href) => href !== pathname),
    );
  }, [router, pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) {
        setIsAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const closeMobile = () => setIsMenuOpen(false);
  const premiumArgs = {
    loading: authLoading,
    signedIn: Boolean(profile?.email),
    role: profile?.role,
    premiumUntil: profile?.premiumUntil,
    subscriptionStatus: profile?.subscriptionStatus,
  };
  const premiumLink = showHeaderPremium(premiumArgs);
  const mobilePremiumLink = showMobileHeaderPremium(premiumArgs);
  const adminLinks =
    profile?.role === "admin"
      ? [
          { label: "Ops console", href: "/dashboard/ops", icon: "ops" },
          { label: "Admin desk", href: "/dashboard/admin", icon: "dashboard" },
          { label: "To confirm", href: "/dashboard/admin?tab=review", icon: "confirm" },
          { label: "All jobs", href: "/dashboard/admin?tab=jobs", icon: "list" },
          { label: "Inbox", href: "/dashboard/admin?tab=people", icon: "inbox" },
          { label: "Traffic", href: "/dashboard/admin?tab=more", icon: "traffic" },
        ]
      : [];

  const jobsWaiting = jobsCountShown && jobsWait.pending;

  return (
    <>
      <nav className="sticky top-0 z-[100] border-b border-white/10 bg-[#191629]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <Link
              href="/"
              prefetch
              scroll
              onClick={(event) => {
                if (pathname === "/") {
                  event.preventDefault();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className="flex items-center gap-2"
              aria-label="CareersPal home"
            >
              <BrandMark size={44} className="h-11 w-11" />
              <span className="text-[22px] font-semibold tracking-tight text-[#0D9488]">CareersPal</span>
            </Link>

            <div className="hidden items-center justify-center gap-1 md:flex">
              <Link
                href="/alerts"
                prefetch
                className={`rounded-md px-2.5 py-1.5 text-sm text-white hover:bg-amber-400/15 hover:text-amber-200 ${pathname === "/alerts" ? "bg-amber-400/15 font-medium text-amber-200" : ""}`}
              >
                Get alert
              </Link>
              <Link
                href="/salary-insights"
                prefetch
                className={`rounded-md px-2.5 py-1.5 text-sm text-white hover:bg-emerald-400/15 hover:text-emerald-200 ${pathname.startsWith("/salary-insights") ? "bg-emerald-400/15 font-medium text-emerald-200" : ""}`}
              >
                Salaries
              </Link>
              <span className="mx-1 h-4 w-px bg-white/15" aria-hidden="true" />
              <Link
                href="/jobs"
                prefetch
                className={`rounded-md px-2.5 py-1.5 text-sm text-white hover:bg-teal-400/20 hover:text-teal-100 ${pathname === "/jobs" || pathname.startsWith("/jobs/") ? "bg-teal-400/20 font-medium text-teal-100" : ""}`}
                aria-label={jobsWaiting ? "Jobs" : undefined}
              >
                {jobsLabel}
              </Link>
              <Link
                href="/categories"
                prefetch
                className={`rounded-md px-2.5 py-1.5 text-sm text-white hover:bg-violet-400/20 hover:text-violet-200 ${pathname.startsWith("/categories") ? "bg-violet-400/20 font-medium text-violet-200" : ""}`}
              >
                Categories
              </Link>
              <Link
                href="/companies"
                prefetch
                className={`rounded-md px-2.5 py-1.5 text-sm text-white hover:bg-sky-400/15 hover:text-sky-200 ${pathname.startsWith("/companies") ? "bg-sky-400/15 font-medium text-sky-200" : ""}`}
              >
                Companies
              </Link>
            </div>

            <div className="hidden items-center justify-end gap-1 md:flex">
              <Link
                href="/pricing"
                prefetch
                className={`rounded-md px-2.5 py-1.5 text-sm text-white transition-colors duration-200 hover:bg-white/10 ${pathname === "/pricing" || pathname.startsWith("/post-a-job") ? "bg-white/10 font-medium" : ""}`}
              >
                Post a job
              </Link>
              {premiumLink ? (
                <Link href="/upgrade" className="inline-flex h-9 items-center rounded-md bg-[#0F766E] px-3 text-sm font-medium text-white hover:bg-[#0D9488]">
                  Premium
                </Link>
              ) : null}
              {!profile?.email ? (
                <Link href={`/auth?from=${encodeURIComponent(pathname || "/")}`} prefetch={false} className="inline-flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium text-teal-100 hover:bg-white/10 hover:text-white">
                  Log in
                </Link>
              ) : (
                <div className="relative" ref={accountRef}>
                  <button
                    type="button"
                    onClick={() => setIsAccountOpen((open) => !open)}
                    className="inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/10 pl-1 pr-3 text-sm font-medium text-white hover:bg-white/15"
                    aria-haspopup="menu"
                    aria-expanded={isAccountOpen}
                    aria-label="Account menu"
                  >
                    <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-slate-100">
                      {profile.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={profile.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <AccountIcon />
                      )}
                    </span>
                    Account
                  </button>
                  {isAccountOpen && (
                    <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-[#D5CDE3] bg-[#F1EEF7] py-2 text-sm text-[#231F33] shadow-lg" role="menu">
                      <div className="truncate border-b border-[#D5CDE3] px-4 py-2 text-[#5F5A6B]">{profile.email}</div>
                      {adminLinks.length > 0 ? (
                        <>
                          <p className="px-4 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5F5A6B]">Admin</p>
                          {adminLinks.map((item) => (
                            <Link key={item.href} href={item.href} role="menuitem" onClick={() => setIsAccountOpen(false)} className="flex items-center gap-3 px-4 py-2 text-[#231F33] transition-colors duration-200 hover:bg-[#F1EEF7]">
                              <span className="text-[#5F5A6B]"><NavIcon name={item.icon} /></span>
                              {item.label}
                            </Link>
                          ))}
                        </>
                      ) : null}
                      <div className={adminLinks.length > 0 ? "mt-2 border-t border-[#D5CDE3] pt-1" : "pt-1"}>
                        <Link href="/account" role="menuitem" onClick={() => setIsAccountOpen(false)} className="flex items-center gap-3 px-4 py-2 text-[#231F33] transition-colors duration-200 hover:bg-[#F1EEF7]">
                          <span className="text-[#5F5A6B]"><NavIcon name="profile" /></span>
                          Profile
                        </Link>
                        {profile.hasPostedJob && profile.role !== "admin" ? (
                          <Link href="/dashboard/employer" role="menuitem" onClick={() => setIsAccountOpen(false)} className="flex items-center gap-3 px-4 py-2 text-[#231F33] transition-colors duration-200 hover:bg-[#F1EEF7]">
                            <span className="text-[#5F5A6B]"><NavIcon name="listings" /></span>
                            My listings
                          </Link>
                        ) : null}
                        <button type="button" role="menuitem" onClick={() => signOut()} className="flex w-full items-center gap-3 px-4 py-2 text-left font-medium text-[#0F766E] transition-colors duration-200 hover:bg-[#F1EEF7]">
                          <NavIcon name="sign-out" />
                          Sign out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              <HeaderBell />
            </div>

            <div className="col-start-3 flex items-center justify-end gap-2 md:hidden">
              {!profile?.email && (
                <Link
                  href={`/auth?from=${encodeURIComponent(pathname || "/")}`}
                  prefetch={false}
                  className="text-sm font-medium text-teal-100"
                >
                  Log in
                </Link>
              )}
              {mobilePremiumLink ? (
                <Link href="/upgrade" className="text-sm font-medium text-teal-100">
                  Premium
                </Link>
              ) : null}
              {profile?.email && (
                <Link
                  href="/account"
                  className="inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-white/10"
                  aria-label="Account"
                >
                  {profile.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profile.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <AccountIcon />
                  )}
                </Link>
              )}
              <HeaderBell />
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white"
                aria-label="Toggle menu"
                aria-expanded={isMenuOpen}
                aria-controls="mobile-menu"
              >
                <div className="w-5 h-4 relative flex flex-col justify-between">
                  <span className={`w-full h-0.5 bg-white rounded-full ${isMenuOpen ? "rotate-45 translate-x-1" : ""}`} />
                  <span className={`w-full h-0.5 bg-white rounded-full ${isMenuOpen ? "opacity-0" : ""}`} />
                  <span className={`w-full h-0.5 bg-white rounded-full ${isMenuOpen ? "-rotate-45 translate-x-1" : ""}`} />
                </div>
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div
        id="mobile-menu"
        className={`fixed inset-0 z-[101] flex flex-col bg-[#191629] text-white md:hidden ${
          isMenuOpen ? "opacity-100 pointer-events-auto" : "hidden opacity-0 pointer-events-none"
        }`}
        aria-hidden={!isMenuOpen}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 pb-3 pt-4">
          <span className="text-sm font-semibold text-white">Menu</span>
          <button onClick={closeMobile} className="h-9 w-9 rounded-full border border-white/20 text-white" aria-label="Close menu">
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-base">
          {!profile?.email && (
            <Link href={`/auth?from=${encodeURIComponent(pathname || "/")}`} prefetch={false} onClick={closeMobile} className="flex items-center gap-3 border-b border-white/10 py-3 text-white">
              <span className="text-white/60"><NavIcon name="sign-in" /></span>
              Log in
            </Link>
          )}
          {[
            { href: "/alerts", label: "Get alert", icon: "alerts" },
            { href: "/salary-insights", label: "Salaries", icon: "pricing" },
            { href: "/jobs", label: "Jobs", icon: "jobs" },
            { href: "/categories", label: "Categories", icon: "categories" },
            { href: "/companies", label: "Companies", icon: "companies" },
            { href: "/pricing", label: "Post a job", icon: "post" },
          ].map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`) || (item.href === "/pricing" && pathname.startsWith("/post-a-job"));
            return (
            <Link key={item.href} href={item.href} prefetch onClick={closeMobile} aria-label={item.href === "/jobs" && jobsWaiting ? "Jobs" : undefined} className={`flex items-center gap-3 border-b border-white/10 py-3 ${active ? "text-[#5eead4]" : "text-white"}`}>
              <span className={active ? "text-[#5eead4]" : "text-white/60"}><NavIcon name={item.icon} /></span>
              {item.href === "/jobs" ? jobsLabel : item.label}
            </Link>
            );
          })}
          {mobilePremiumLink ? (
            <Link href="/upgrade" onClick={closeMobile} className="flex items-center gap-3 border-b border-white/10 py-3 text-white">
              <span className="text-white/60"><NavIcon name="pricing" /></span>
              Premium
            </Link>
          ) : null}
          {profile?.email && (
            <>
              {adminLinks.length > 0 ? (
                <>
                  <p className="pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">Admin</p>
                  {adminLinks.map((item) => (
                    <Link key={item.href} href={item.href} onClick={closeMobile} className="flex items-center gap-3 border-b border-white/10 py-3 text-white">
                      <span className="text-white/60"><NavIcon name={item.icon} /></span>
                      {item.label}
                    </Link>
                  ))}
                </>
              ) : null}
              <Link href="/account" onClick={closeMobile} className="flex items-center gap-3 border-b border-white/10 py-3 text-white">
                <span className="text-white/60"><NavIcon name="profile" /></span>
                Profile
              </Link>
              {profile.hasPostedJob && profile.role !== "admin" ? (
                <Link href="/dashboard/employer" onClick={closeMobile} className="flex items-center gap-3 border-b border-white/10 py-3 text-white">
                  <span className="text-white/60"><NavIcon name="listings" /></span>
                  My listings
                </Link>
              ) : null}
            </>
          )}
        </div>
        {profile?.email ? (
          <div className="shrink-0 border-t border-white/10 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => {
                closeMobile();
                signOut();
              }}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] text-sm font-medium text-white"
            >
              <NavIcon name="sign-out" />
              Sign out
            </button>
          </div>
        ) : null}
      </div>
      {jobsWaiting ? (
        <div className="fixed inset-x-0 bottom-0 top-14 z-[90] flex items-center justify-center bg-[#282241]" role="status">
          <span className="sr-only">Loading jobs</span>
          <Compass className="h-32 w-32 text-[#5eead4]" spinning />
        </div>
      ) : null}
    </>
  );
};

export default Navbar;
