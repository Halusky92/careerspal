import ProfessionScreen, { professionMetadata } from "../../../components/ProfessionScreen";

export const revalidate = 300;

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
