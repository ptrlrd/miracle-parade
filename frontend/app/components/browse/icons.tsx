import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.5 13.5 3.5 3.5" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5 5 10 10M15 5 5 15" />
    </Icon>
  );
}

export function FilterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 5.5h14M5.5 10h9M8 14.5h4" />
    </Icon>
  );
}

export function GridIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="3" width="5.5" height="5.5" rx="1.25" />
      <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.25" />
      <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.25" />
      <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.25" />
    </Icon>
  );
}

export function ListIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 5h10M7 10h10M7 15h10" />
      <path d="M3.25 5h.5M3.25 10h.5M3.25 15h.5" />
    </Icon>
  );
}

export function SortArrow({ dir, ...rest }: IconProps & { dir: "asc" | "desc" }) {
  return (
    <Icon width="12" height="12" {...rest}>
      <path d={dir === "asc" ? "m5 12 5-5 5 5" : "m5 8 5 5 5-5"} />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4 10.500 4 4 8-9" />
    </Icon>
  );
}

export function ChevronIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5 7.500 5 5 5-5" />
    </Icon>
  );
}

export function LineIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.500" y="3" width="15" height="6" rx="2" />
      <rect x="2.500" y="11" width="15" height="6" rx="2" />
      <circle cx="6" cy="6" r="1" />
      <circle cx="6" cy="14" r="1" />
      <path d="M9 6h5.500M9 14h5.500" />
    </Icon>
  );
}
