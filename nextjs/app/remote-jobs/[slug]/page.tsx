import ProfessionScreen, { professionMetadata } from "../../../components/ProfessionScreen";
import { PROFESSION_PAGES } from "../../../lib/professionPages";

export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return PROFESSION_PAGES.map((page) => ({ slug: page.slug }));
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  return professionMetadata(slug);
}

export default async function ProfessionPage({ params }: PageProps) {
  const { slug } = await params;
  return <ProfessionScreen slug={slug} />;
}
