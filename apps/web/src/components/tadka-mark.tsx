/** A recipe book cradled by a cooking bowl, with a rising flame. */
export function TadkaMark({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 72 72" fill="none" aria-hidden="true">
    <path d="M36 7c-3 5-6 7.5-6 11.4a6 6 0 0 0 12 0C42 14.5 39 12 36 7Z" fill="currentColor" />
    <path d="M15 27c8-3.8 15-2.8 21 2.3 6-5.1 13-6.1 21-2.3v19.4c-8-3-15-2-21 2.6-6-4.6-13-5.6-21-2.6V27Z" stroke="currentColor" strokeWidth="2.7" strokeLinejoin="round" />
    <path d="M36 29.3v19.5M20 32c4.2-1 7.5-.4 10.8 1.2M20 37.5c4.2-1 7.5-.4 10.8 1.2M52 32c-4.2-1-7.5-.4-10.8 1.2M52 37.5c-4.2-1-7.5-.4-10.8 1.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M9 50c4 9.2 14.5 15 27 15s23-5.8 27-15H9Z" fill="currentColor" />
    <path d="M17 58.3c5.4 2.6 11.9 3.8 19 3.8s13.6-1.2 19-3.8" stroke="var(--mark-cutout, #fff7ee)" strokeWidth="1.5" strokeLinecap="round" opacity=".7" />
  </svg>;
}
