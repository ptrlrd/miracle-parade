import { BrowsePaged, pagedMetadata } from "@/app/components/browse/BrowsePaged";

type Props = { params: Promise<{ locale: string; n: string }> };

export const generateMetadata = ({ params }: Props) => pagedMetadata("furniture-sets", params);

export default function Paged({ params }: Props) {
  return <BrowsePaged segment="furniture-sets" params={params} />;
}
