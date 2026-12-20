export default function Loading() {
  return (
    <div aria-hidden className="container-page min-h-svh pt-5 sm:pt-8">
      <div className="sheet p-4 sm:p-[1.625rem]">
        <div className="flex flex-col gap-3 motion-safe:animate-pulse">
          <div className="h-10 w-64 max-w-full rounded-full bg-panel-edge sm:h-12" />
          <div className="h-6 w-96 max-w-full rounded-full bg-panel-edge" />
          <div className="mt-4 h-72 rounded-ctl bg-panel" />
        </div>
      </div>
    </div>
  );
}
