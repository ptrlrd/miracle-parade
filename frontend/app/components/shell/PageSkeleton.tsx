export function PageSkeleton() {
  return (
    <div aria-hidden className="min-h-svh motion-safe:animate-pulse">
      <div className="band-night h-60" />
      <div className="container-page flex flex-col gap-3 pt-6">
        <div className="h-5 w-full max-w-[44rem] rounded-ctl bg-panel-edge" />
        <div className="h-5 w-11/12 max-w-[44rem] rounded-ctl bg-panel-edge" />
        <div className="h-5 w-2/3 max-w-[44rem] rounded-ctl bg-panel-edge" />
      </div>
    </div>
  );
}
