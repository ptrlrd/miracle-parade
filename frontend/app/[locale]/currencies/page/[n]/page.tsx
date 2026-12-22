import { BrowsePaged, pagedMetadata } from "@/app/components/browse/BrowsePaged";

type Props = { params: Promise<{ locale: string; n: string }> };

export const generateMetadata = ({ params }: Props) => pagedMetadata("currencies", params);

export default function Paged({ params }: Props) {
  return <BrowsePaged segment="currencies" params={params} />;
}
