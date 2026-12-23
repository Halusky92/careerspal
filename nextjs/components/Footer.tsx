import type { ReactNode } from "react";
import { unstable_cache } from "next/cache";
import Link from "next/link";
import BrandMark from "./BrandMark";
import { CATEGORY_HUBS } from "../lib/categories";
import { indexableProfessionPages, professionLinkLabel } from "../lib/professionPages";
import { indexableTitleHubPages } from "../lib/titleHubPages";
import { indexableUnitedStatesMarketPages } from "../lib/unitedStatesMarketPages";
import { indexableSeoSlicePages } from "../lib/seoSlicePages";
import { loadCachedBoardCatalog } from "../lib/publicBoardCatalog";
import { BROWSE_COUNTRIES, BROWSE_REGIONS } from "../lib/placeCatalog";
import { POSTING_TOOLS } from "../lib/postingTools";

const linkClass = "text-sm text-indigo-100 hover:text-white";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <ul className="mt-3 space-y-2">{children}</ul>
    </div>
  );
}

/** About six text-sm rows, then a scroll for the rest. Shorter lists stay as they are. */
function BrowseColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <ul className="cp-footer-browse mt-3 space-y-2">{children}</ul>
    </div>
  );
}

function Item({ href, children, prefetch = false }: { href: string; children: ReactNode; prefetch?: boolean }) {
  return (
    <li>
      <Link href={href} prefetch={prefetch} className={linkClass}>
        {children}
      </Link>
    </li>
  );
}

const loadProfessionLinks = unstable_cache(
  async () => {
    const jobs = await loadCachedBoardCatalog().catch(() => []);
    return {
      professions: indexableProfessionPages(jobs).map((entry) => ({
        path: entry.page.path,
        label: professionLinkLabel(entry.page),
      })),
      titleHubs: indexableTitleHubPages(jobs).map((entry) => ({
        path: entry.page.path,
        label: entry.page.heading,
      })),
      unitedStates: indexableUnitedStatesMarketPages(jobs).map((entry) => ({
        path: entry.page.path,
        label: entry.page.heading,
      })),
      slices: indexableSeoSlicePages(jobs).map((entry) => ({
        path: entry.page.path,
        label: entry.page.heading,
      })),
    };
  },
  ["profession-footer-links-v6"],
  { revalidate: 300 },
);

export default async function Footer() {
  const { professions, titleHubs, unitedStates, slices } = await loadProfessionLinks();
  return (
    <footer data-site-footer className="bg-[#191629] text-indigo-100">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.2fr)_repeat(4,minmax(0,1fr))]">
          <div>
            <Link href="/" prefetch className="inline-flex items-center gap-2">
              <BrandMark size={32} className="h-8 w-8" />
              <span className="text-base font-semibold text-[#0D9488]">CareersPal</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-6 text-indigo-100">
              Salary-first Ops roles. Remote and hybrid. Apply on the company site.
            </p>
          </div>
          <Column title="Jobs">
            <Item href="/alerts" prefetch>Job alerts</Item>
            <Item href="/jobs" prefetch>Jobs</Item>
            <Item href="/categories" prefetch>Categories</Item>
            <Item href="/companies" prefetch>Companies</Item>
            <Item href="/salary-insights" prefetch>Salaries</Item>
            <Item href="/jobs?workMode=Remote" prefetch>Remote</Item>
            <Item href="/jobs?workMode=Hybrid" prefetch>Hybrid</Item>
          </Column>
          <Column title="Products">
            <Item href="/upgrade">Premium</Item>
          </Column>
          <Column title="Company">
            <Item href="/about">About</Item>
            <Item href="/faq">FAQ</Item>
            <Item href="/support">Contact</Item>
            <Item href="/scam-alert">Scam alert</Item>
          </Column>
          <Column title="Legal">
            <Item href="/privacy">Privacy</Item>
            <Item href="/terms">Terms</Item>
            <Item href="/accessibility">Accessibility</Item>
          </Column>
        </div>

        {titleHubs.length > 0 || unitedStates.length > 0 || professions.length > 0 || slices.length > 0 ? (
          <div className="mt-10 border-t border-white/10 pt-8">
            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
              {titleHubs.length > 0 ? (
                <BrowseColumn title="Role families">
                  {titleHubs.map((entry) => (
                    <Item key={entry.path} href={entry.path} prefetch>
                      {entry.label}
                    </Item>
                  ))}
                </BrowseColumn>
              ) : null}
              {unitedStates.length > 0 ? (
                <BrowseColumn title="United States">
                  {unitedStates.map((entry) => (
                    <Item key={entry.path} href={entry.path} prefetch>
                      {entry.label}
                    </Item>
                  ))}
                </BrowseColumn>
              ) : null}
              {professions.length > 0 ? (
                <BrowseColumn title="Professions">
                  {professions.map((entry) => (
                    <Item key={entry.path} href={entry.path} prefetch>
                      {entry.label}
                    </Item>
                  ))}
                </BrowseColumn>
              ) : null}
              {slices.length > 0 ? (
                <BrowseColumn title="Location, seniority, and pay">
                  {slices.map((entry) => (
                    <Item key={entry.path} href={entry.path} prefetch>
                      {entry.label}
                    </Item>
                  ))}
                </BrowseColumn>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="mt-10 border-t border-white/10 pt-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-indigo-100">Browse jobs</p>
          <div className="mt-5 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <BrowseColumn title="By category">
              {CATEGORY_HUBS.map((hub) => (
                <Item key={hub.slug} href={`/categories/${hub.slug}`} prefetch>
                  {hub.label}
                </Item>
              ))}
            </BrowseColumn>
            <BrowseColumn title="By region">
              {BROWSE_REGIONS.map((label) => (
                <Item key={label} href={`/jobs?location=${encodeURIComponent(label)}`}>
                  {label}
                </Item>
              ))}
            </BrowseColumn>
            <BrowseColumn title="By skill">
              {POSTING_TOOLS.map((tool) => (
                <Item key={tool} href={`/jobs?tools=${encodeURIComponent(tool)}`}>
                  {tool}
                </Item>
              ))}
            </BrowseColumn>
            <BrowseColumn title="By country">
              {BROWSE_COUNTRIES.map((label) => (
                <Item key={label} href={`/jobs?location=${encodeURIComponent(label)}`}>
                  {label}
                </Item>
              ))}
            </BrowseColumn>
          </div>
        </div>

        <p className="mt-8 border-t border-white/10 pt-5 text-xs text-indigo-100">
          © 2026 CareersPal.{" "}
          <a href="mailto:info@careerspal.com" className="hover:text-white">
            info@careerspal.com
          </a>
        </p>
      </div>
    </footer>
  );
}
