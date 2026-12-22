import { BrowsePaged, pagedMetadata } from "@/app/components/browse/BrowsePaged";

type Props = { params: Promise<{ locale: string; n: string }> };

export const generateMetadata = ({ params }: Props) => pagedMetadata("recipes", params);

export default function Paged({ params }: Props) {
  return <BrowsePaged segment="recipes" params={params} />;
}
