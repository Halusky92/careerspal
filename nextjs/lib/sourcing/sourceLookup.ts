import {
  atsIdentifierAllowsCaseInsensitiveMatch,
  escapeIlikeExact,
  pickExistingSourceRow,
  type ExistingSourceRow,
} from "./atsIdentifierCase";

export type SourceLookupResult<T> = {
  data: T | null;
  error: { message?: string } | null;
  status?: number;
  statusText?: string;
};

type SourceLookupClient = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        eq: (column: string, value: string) => PromiseLike<SourceLookupResult<ExistingSourceRow[] | null>>;
        ilike: (column: string, value: string) => PromiseLike<SourceLookupResult<ExistingSourceRow[] | null>>;
      };
    };
  };
};

export async function lookupExistingSourcingSource<T extends ExistingSourceRow>(
  sb: SourceLookupClient,
  input: { ats: string; slug: string; columns: string },
): Promise<SourceLookupResult<T>> {
  const ats = (input.ats || "").trim();
  const slug = (input.slug || "").trim();
  if (!ats || !slug) return { data: null, error: null };

  const scoped = sb.from("sourcing_sources").select(input.columns).eq("source_type", ats);
  const query = atsIdentifierAllowsCaseInsensitiveMatch(ats)
    ? scoped.ilike("ats_identifier", escapeIlikeExact(slug))
    : scoped.eq("ats_identifier", slug);

  const result = await query;
  if (result.error) {
    return { data: null, error: result.error, status: result.status, statusText: result.statusText };
  }
  return {
    data: pickExistingSourceRow((result.data || []) as T[], slug),
    error: null,
    status: result.status,
    statusText: result.statusText,
  };
}
