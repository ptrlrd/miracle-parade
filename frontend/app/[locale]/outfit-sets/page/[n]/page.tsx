import { BrowsePaged, pagedMetadata } from "@/app/components/browse/BrowsePaged";

type Props = { params: Promise<{ locale: string; n: string }> };

export const generateMetadata = ({ params }: Props) => pagedMetadata("outfit-sets", params);

export default function Paged({ params }: Props) {
  return <BrowsePaged segment="outfit-sets" params={params} />;
}
