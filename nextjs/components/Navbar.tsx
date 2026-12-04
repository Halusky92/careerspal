"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSupabaseAuth } from "./Providers";
import BrandMark from "./BrandMark";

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
  const [menuPath, setMenuPath] = useState(pathname);
  const { profile, signOut } = useSupabaseAuth();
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
    const onClick = (event: MouseEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) {
        setIsAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const closeMobile = () => setIsMenuOpen(false);
  const isEmployer = profile?.role === "employer" || profile?.role === "admin";

  const showPeopleNav = false;
  const canHire = profile?.role === "employer" || profile?.role === "admin";
  const careerLinks = [
    { label: "Career dashboard", href: "/account", icon: "dashboard" },
    { label: "Saved jobs", href: "/account?tab=saved", icon: "saved" },
    { label: "Job alerts", href: "/account?tab=alerts", icon: "alerts" },
  ];
  const employerLinks = canHire ? [{ label: "Employer dashboard", href: "/dashboard/employer", icon: "listings" }] : [];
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

  return (
    <>
      <nav className="sticky top-0 z-[100] border-b border-white/10 bg-[#2A2344]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <Link
              href="/"
              scroll
              onClick={(event) => {
                if (pathname === "/") {
                  event.preventDefault();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className="flex items-center gap-2"
            >
              <BrandMark size={32} className="h-8 w-8" />
              <span className="text-base font-semibold tracking-tight text-white">CareersPal</span>
            </Link>

            <div className="hidden items-center justify-center gap-1 md:flex">
              <Link
                href="/alerts"
                className={`rounded-md px-2.5 py-1.5 text-sm text-indigo-100/80 hover:bg-amber-400/15 hover:text-amber-200 ${pathname === "/alerts" ? "bg-amber-400/15 font-medium text-amber-200" : ""}`}
              >
                Get alert
              </Link>
              <Link
                href="/salary-insights"
                className={`rounded-md px-2.5 py-1.5 text-sm text-indigo-100/80 hover:bg-emerald-400/15 hover:text-emerald-200 ${pathname.startsWith("/salary-insights") ? "bg-emerald-400/15 font-medium text-emerald-200" : ""}`}
              >
                Salaries
              </Link>
              <span className="mx-1 h-4 w-px bg-white/15" aria-hidden="true" />
              <Link
                href="/jobs"
                className={`rounded-md px-2.5 py-1.5 text-sm text-indigo-100/80 hover:bg-indigo-400/20 hover:text-indigo-100 ${pathname === "/jobs" || pathname.startsWith("/jobs/") ? "bg-indigo-400/20 font-medium text-indigo-100" : ""}`}
              >
                Jobs
              </Link>
              <Link
                href="/categories"
                className={`rounded-md px-2.5 py-1.5 text-sm text-indigo-100/80 hover:bg-violet-400/20 hover:text-violet-200 ${pathname.startsWith("/categories") ? "bg-violet-400/20 font-medium text-violet-200" : ""}`}
              >
                Categories
              </Link>
              <Link
                href="/companies"
                className={`rounded-md px-2.5 py-1.5 text-sm text-indigo-100/80 hover:bg-sky-400/15 hover:text-sky-200 ${pathname.startsWith("/companies") ? "bg-sky-400/15 font-medium text-sky-200" : ""}`}
              >
                Companies
              </Link>
              {showPeopleNav && isEmployer ? (
                <Link
                  href="/people"
                  className={`rounded-md px-2.5 py-1.5 text-sm text-indigo-100/80 hover:bg-indigo-400/20 hover:text-indigo-100 ${pathname.startsWith("/people") || pathname.startsWith("/p/") ? "font-medium text-indigo-100" : ""}`}
                >
                  People
                </Link>
              ) : null}
            </div>

            <div className="hidden items-center justify-end md:flex">
              {!profile?.email ? (
                <Link href={`/auth?from=${encodeURIComponent(pathname || "/")}`} prefetch={false} className="inline-flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium text-indigo-100 hover:bg-white/10 hover:text-white">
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
                    <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white py-2 text-sm shadow-lg">
                      <div className="truncate border-b border-slate-100 px-4 py-2 text-slate-500">{profile.email}</div>
                      <p className="px-4 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">My career</p>
                      {careerLinks.map((item) => (
                        <Link key={item.href} href={item.href} onClick={() => setIsAccountOpen(false)} className="flex items-center gap-3 px-4 py-2 text-slate-700 transition-colors duration-200 hover:bg-slate-50 active:bg-slate-100">
                          <span className="text-slate-400"><NavIcon name={item.icon} /></span>
                          {item.label}
                        </Link>
                      ))}
                      {employerLinks.length > 0 ? (
                        <>
                          <p className="px-4 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">For employers</p>
                          {employerLinks.map((item) => (
                            <Link key={item.href} href={item.href} onClick={() => setIsAccountOpen(false)} className="flex items-center gap-3 px-4 py-2 text-slate-700 transition-colors duration-200 hover:bg-slate-50 active:bg-slate-100">
                              <span className="text-slate-400"><NavIcon name={item.icon} /></span>
                              {item.label}
                            </Link>
                          ))}
                        </>
                      ) : null}
                      {adminLinks.length > 0 ? (
                        <>
                          <p className="px-4 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Admin</p>
                          {adminLinks.map((item) => (
                            <Link key={item.href} href={item.href} onClick={() => setIsAccountOpen(false)} className="flex items-center gap-3 px-4 py-2 text-slate-700 transition-colors duration-200 hover:bg-slate-50 active:bg-slate-100">
                              <span className="text-slate-400"><NavIcon name={item.icon} /></span>
                              {item.label}
                            </Link>
                          ))}
                        </>
                      ) : null}
                      <div className="mt-2 border-t border-slate-100 pt-1">
                        <Link href="/account?tab=profile" onClick={() => setIsAccountOpen(false)} className="flex items-center gap-3 px-4 py-2 text-slate-700 transition-colors duration-200 hover:bg-slate-50 active:bg-slate-100">
                          <span className="text-slate-400"><NavIcon name="profile" /></span>
                          Profile
                        </Link>
                        <Link href="/account?tab=settings" onClick={() => setIsAccountOpen(false)} className="flex items-center gap-3 px-4 py-2 text-slate-700 transition-colors duration-200 hover:bg-slate-50 active:bg-slate-100">
                          <span className="text-slate-400"><NavIcon name="settings" /></span>
                          Settings
                        </Link>
                        <Link href="/support" className="flex items-center gap-3 px-4 py-2 text-slate-700 transition-colors duration-200 hover:bg-slate-50 active:bg-slate-100">
                          <span className="text-slate-400"><NavIcon name="help" /></span>
                          Help
                        </Link>
                        <button type="button" onClick={() => signOut()} className="flex w-full items-center gap-3 px-4 py-2 text-left font-medium text-indigo-700 transition-colors duration-200 hover:bg-slate-50 active:bg-slate-100">
                          <NavIcon name="sign-out" />
                          Sign out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="col-start-3 flex items-center justify-end gap-2 md:hidden">
              {!profile?.email && (
                <Link
                  href={`/auth?from=${encodeURIComponent(pathname || "/")}`}
                  prefetch={false}
                  className="text-sm font-medium text-indigo-100"
                >
                  Log in
                </Link>
              )}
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
        className={`fixed inset-0 z-[101] bg-white md:hidden flex flex-col ${
          isMenuOpen ? "opacity-100 pointer-events-auto" : "hidden opacity-0 pointer-events-none"
        }`}
        aria-hidden={!isMenuOpen}
      >
        <div className="px-4 pt-4 pb-3 flex items-center justify-between border-b border-slate-100">
          <span className="text-sm font-semibold text-slate-900">Menu</span>
          <button onClick={closeMobile} className="h-9 w-9 rounded-full border border-slate-200 text-slate-500" aria-label="Close menu">
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-base">
          {!profile?.email && (
            <Link href={`/auth?from=${encodeURIComponent(pathname || "/")}`} prefetch={false} onClick={closeMobile} className="flex items-center gap-3 border-b border-slate-100 py-3 text-slate-800">
              <span className="text-slate-400"><NavIcon name="sign-in" /></span>
              Log in
            </Link>
          )}
          {[
            { href: "/alerts", label: "Get alert", icon: "alerts" },
            { href: "/salary-insights", label: "Salaries", icon: "pricing" },
            { href: "/jobs", label: "Jobs", icon: "jobs" },
            { href: "/categories", label: "Categories", icon: "categories" },
            { href: "/companies", label: "Companies", icon: "companies" },
          ].map((item) => (
            <Link key={item.href} href={item.href} onClick={closeMobile} className={`flex items-center gap-3 border-b border-slate-100 py-3 ${pathname === item.href || pathname.startsWith(`${item.href}/`) ? "text-indigo-600" : "text-slate-800"}`}>
              <span className={pathname === item.href || pathname.startsWith(`${item.href}/`) ? "text-indigo-600" : "text-slate-400"}><NavIcon name={item.icon} /></span>
              {item.label}
            </Link>
          ))}
          {showPeopleNav && isEmployer && (
            <Link href="/people" onClick={closeMobile} className="flex items-center gap-3 border-b border-slate-100 py-3 text-slate-800">
              <span className="text-slate-400"><NavIcon name="profile" /></span>
              People
            </Link>
          )}
          {profile?.email && (
            <>
              <p className="pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">My career</p>
              {careerLinks.map((item) => (
                <Link key={item.href} href={item.href} onClick={closeMobile} className="flex items-center gap-3 border-b border-slate-100 py-3 text-slate-800">
                  <span className="text-slate-400"><NavIcon name={item.icon} /></span>
                  {item.label}
                </Link>
              ))}
              {employerLinks.length > 0 ? (
                <>
                  <p className="pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">For employers</p>
                  {employerLinks.map((item) => (
                    <Link key={item.href} href={item.href} onClick={closeMobile} className="flex items-center gap-3 border-b border-slate-100 py-3 text-slate-800">
                      <span className="text-slate-400"><NavIcon name={item.icon} /></span>
                      {item.label}
                    </Link>
                  ))}
                </>
              ) : null}
              {adminLinks.length > 0 ? (
                <>
                  <p className="pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Admin</p>
                  {adminLinks.map((item) => (
                    <Link key={item.href} href={item.href} onClick={closeMobile} className="flex items-center gap-3 border-b border-slate-100 py-3 text-slate-800">
                      <span className="text-slate-400"><NavIcon name={item.icon} /></span>
                      {item.label}
                    </Link>
                  ))}
                </>
              ) : null}
              <Link href="/account?tab=profile" onClick={closeMobile} className="flex items-center gap-3 border-b border-slate-100 py-3 text-slate-800">
                <span className="text-slate-400"><NavIcon name="profile" /></span>
                Profile
              </Link>
              <Link href="/account?tab=settings" onClick={closeMobile} className="flex items-center gap-3 border-b border-slate-100 py-3 text-slate-800">
                <span className="text-slate-400"><NavIcon name="settings" /></span>
                Settings
              </Link>
            </>
          )}
        </div>
        {profile?.email ? (
          <div className="shrink-0 border-t border-slate-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => {
                closeMobile();
                signOut();
              }}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 text-sm font-medium text-white"
            >
              <NavIcon name="sign-out" />
              Sign out
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
};

export default Navbar;
