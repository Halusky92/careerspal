import SeoSliceScreen, { seoSliceMetadata } from "../../components/SeoSliceScreen";
import { SEO_SLICE_PAGES, seoSliceBySlug } from "../../lib/seoSlicePages";
import { notFound } from "next/navigation";

export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return SEO_SLICE_PAGES.map((page) => ({ slug: page.slug }));
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  return seoSliceMetadata(slug);
}

export default async function SeoSlicePage({ params }: PageProps) {
  const { slug } = await params;
  if (!seoSliceBySlug(slug)) notFound();
  return <SeoSliceScreen slug={slug} />;
}
