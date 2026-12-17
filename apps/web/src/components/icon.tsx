import type { CSSProperties } from "react";

const paths: Record<string, React.ReactNode> = {
  home: (
    <>
      <path d="m3 10 9-7 9 7v11h-6v-7H9v7H3Z" />
    </>
  ),
  book: (
    <>
      <path d="M12 5C8 2 3 3 2 4v16c4-2 7-1 10 1 3-2 6-3 10-1V4c-4-2-7-1-10 1Z" />
      <path d="M12 5v16" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m16 16 6 6" />
    </>
  ),
  sparkles: (
    <>
      <path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z" />
      <path d="m21 2 .5 1.5L23 4l-1.5.5L21 6l-.5-1.5L19 4l1.5-.5Z" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="7" r="3" />
      <path d="M2 21v-4a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v4M17 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v3" />
    </>
  ),
  settings: (
    <>
      <path d="m10 2-1 3-3 1-3-1-2 4 3 2v3l-2 2 2 4 3-1 3 1 1 2h4l1-3 3-1 3 1 2-4-3-2v-3l2-2-2-4-3 1-3-1-1-2Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  bell: (
    <>
      <path d="M4 17h16l-2-4V8a6 6 0 0 0-12 0v5ZM10 21h4M12 2V1" />
    </>
  ),
  video: (
    <>
      <rect x="2" y="5" width="14" height="14" rx="2" />
      <path d="m16 9 6-3v12l-6-3" />
    </>
  ),
  plus: <path d="M12 3v18M3 12h18" />,
  arrow: <path d="M3 12h18m-7-7 7 7-7 7" />,
  chevron: <path d="m8 4 8 8-8 8" />,
  bookmark: <path d="M5 3h14v19l-7-5-7 5Z" />,
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  list: <path d="M8 5h14M8 12h14M8 19h14M2 5h1M2 12h1M2 19h1" />,
  filter: <path d="M2 3h20l-8 9v9l-4-2v-7Z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 5v7l5 3" />
    </>
  ),
  upload: (
    <>
      <path d="M7 17H5a4 4 0 0 1-1-8 8 8 0 0 1 16-1 5 5 0 0 1 0 10h-3M12 22V10m-5 5 5-5 5 5" />
    </>
  ),
  play: <path d="m8 4 13 8-13 8Z" />,
  folder: <path d="M2 6V3h7l3 3h10v15H2Z" />,
  edit: (
    <>
      <path d="m3 16 13-13 5 5L8 21H3Zm10-10 5 5" />
    </>
  ),
  check: <path d="m4 12 5 5L21 5" />,
  close: <path d="m5 5 14 14M19 5 5 19" />,
  leaf: (
    <>
      <path d="M21 3C3 1 0 13 6 18s16 0 15-15ZM3 22 17 7" />
    </>
  ),
  chef: (
    <>
      <path d="M6 15a5 5 0 0 1-3-9 5 5 0 0 1 8-2 5 5 0 0 1 8 2 5 5 0 0 1-1 9v6H6ZM6 17h12M10 13v4m4-4v4" />
    </>
  ),
};
export function Icon({
  name,
  size = 24,
  className,
  style,
}: {
  name: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {paths[name] ?? paths.sparkles}
    </svg>
  );
}

export function Botanical({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 240 390"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 385C50 286 90 200 156 30l3 1C110 198 67 292 18 387ZM30 336C-20 302 6 256 10 242c22 27 26 55 20 94Zm16-40c45-61 73-34 88-35-16 21-45 36-88 35Zm10-33C10 239 27 203 28 183c21 23 31 48 28 80Zm19-46c35-57 65-47 80-48-15 23-39 39-80 48Zm14-38c-33-25-24-55-23-73 19 18 28 39 23 73Zm22-46c33-49 52-38 67-42-11 20-30 34-67 42Zm16-45c-22-23-10-47-8-59 13 17 16 36 8 59Zm21-37c8-33 26-40 35-43-1 23-14 36-35 43ZM20 362c67-42 109-14 129-14-32 23-74 23-129 14ZM74 234c54-6 87 6 112 24-31 10-73 1-112-24ZM107 151c43-8 64 6 80 17-27 8-54 1-80-17Z" />
    </svg>
  );
}
