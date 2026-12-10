import { cn } from "@/lib/cn";

type Flyer = { kind: "full" | "head"; x: string; y?: string; up?: string; size: string; tilt: number };

const WIDE: Flyer[] = [
  { kind: "full", x: "-6.5rem", y: "9rem", size: "5.25rem", tilt: -12 },
  { kind: "head", x: "-5.25rem", y: "40rem", size: "3.75rem", tilt: 10 },
  { kind: "full", x: "-7rem", y: "74rem", size: "4.75rem", tilt: -8 },
  { kind: "head", x: "calc(100% + 1.75rem)", y: "20rem", size: "4.5rem", tilt: 12 },
  { kind: "full", x: "calc(100% + 1.25rem)", y: "55rem", size: "5rem", tilt: -14 },
  { kind: "head", x: "calc(100% + 2rem)", y: "92rem", size: "3.5rem", tilt: 6 },
  { kind: "head", x: "5%", y: "4.3rem", size: "2.5rem", tilt: 10 },
  { kind: "head", x: "27%", y: "4.6rem", size: "2.75rem", tilt: -8 },
  { kind: "full", x: "47.5%", y: "7.5rem", size: "5rem", tilt: 12 },
  { kind: "head", x: "50.5%", y: "15.5rem", size: "3.5rem", tilt: -14 },
  { kind: "full", x: "53%", y: "22rem", size: "4.5rem", tilt: 16 },
  { kind: "full", x: "49%", y: "27.25rem", size: "4rem", tilt: 8 },
  { kind: "full", x: "84%", y: "3.6rem", size: "4.25rem", tilt: -10 },
  { kind: "full", x: "17%", y: "30.75rem", size: "4.5rem", tilt: -6 },
  { kind: "head", x: "66%", y: "30.6rem", size: "3.25rem", tilt: 14 },
  { kind: "full", x: "4%", up: "5.5rem", size: "4.5rem", tilt: 10 },
  { kind: "head", x: "91%", up: "8.5rem", size: "3.75rem", tilt: -12 },
];
const NARROW: Flyer[] = [
  { kind: "full", x: "calc(100% - 4rem)", y: "5.4rem", size: "2.75rem", tilt: 12 },
  { kind: "head", x: "calc(100% - 3.1rem)", y: "8.6rem", size: "2.1rem", tilt: 6 },
  { kind: "head", x: "calc(100% - 3.4rem)", y: "11.75rem", size: "2.4rem", tilt: -10 },
  { kind: "full", x: "calc(100% - 4.25rem)", y: "23.5rem", size: "2.75rem", tilt: 8 },
  { kind: "full", x: "calc(100% - 4.5rem)", up: "5.5rem", size: "2.75rem", tilt: -8 },
];

function Flock({ flyers, className }: { flyers: Flyer[]; className: string }) {
  return (
    <div className={className}>
      {flyers.map((flyer, at) => (
        <svg
          key={at}
          xmlns="http://www.w3.org/2000/svg"
          viewBox="-64 -72 128 112"
          className="kookoo absolute overflow-visible"
          style={{ left: flyer.x, top: flyer.y, bottom: flyer.up, width: flyer.size }}
        >
          <use href={`#mini-kookoo-${flyer.kind}`} transform={`rotate(${flyer.tilt})`} />
        </svg>
      ))}
    </div>
  );
}

export function KookooSky() {
  return (
    <div aria-hidden className="kookoo-sky">
      <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" className="kookoo absolute">
      <defs>
        <g id="mini-kookoo-full">
          <path className="mini-line" d="M 0 -22 C -3 -34, -2 -44, 0 -50" />
          <circle className="mini-fill" cx="-5" cy="-54" r="4.5" />
          <circle className="mini-fill" cx="5" cy="-54" r="4.5" />
          <circle className="mini-fill" cx="0" cy="-59" r="4.5" />
          <circle className="mini-fill" cx="0" cy="-49" r="4.5" />
          <path className="mini-fill" d="M -20 0 C -38 -5, -48 -1, -52 6 C -44 13, -30 14, -19 11 Z" />
          <path className="mini-fill" d="M 20 0 C 38 -5, 48 -1, 52 6 C 44 13, 30 14, 19 11 Z" />
          <path className="mini-fill" d="M 0 -24 C -16 -24, -24 -8, -22 10 C -20 24, -10 30, 0 30 C 10 30, 20 24, 22 10 C 24 -8, 16 -24, 0 -24 Z" />
          <path className="mini-line" d="M -21 10 L -14 16 L -7 10 L 0 16 L 7 10 L 14 16 L 21 10" />
          <ellipse className="mini-fill" cx="-8" cy="-3" rx="3.2" ry="4.8" />
          <ellipse className="mini-fill" cx="8" cy="-3" rx="3.2" ry="4.8" />
          <path className="mini-line" d="M -4 5 Q -2 8, 0 5 Q 2 8, 4 5" />
        </g>
        <g id="mini-kookoo-head">
          <path className="mini-line" d="M 0 -22 L 0 -38" />
          <circle className="mini-fill" cx="-4.5" cy="-42" r="4" />
          <circle className="mini-fill" cx="4.5" cy="-42" r="4" />
          <circle className="mini-fill" cx="0" cy="-46.5" r="4" />
          <circle className="mini-fill" cx="0" cy="-37.5" r="4" />
          <path className="mini-fill" d="M -20 2 C -36 -3, -45 1, -48 7 C -40 13, -28 14, -19 11 Z" />
          <path className="mini-fill" d="M 20 2 C 36 -3, 45 1, 48 7 C 40 13, 28 14, 19 11 Z" />
          <path className="mini-fill" d="M 0 -22 C -16 -22, -23 -6, -21 12 C -17 23, 17 23, 21 12 C 23 -6, 16 -22, 0 -22 Z" />
          <ellipse className="mini-fill" cx="-8" cy="-2" rx="3" ry="4.5" />
          <ellipse className="mini-fill" cx="8" cy="-2" rx="3" ry="4.5" />
          <path className="mini-line" d="M -4 6 Q -2 9, 0 6 Q 2 9, 4 6" />
        </g>
      </defs>
      </svg>
      <Flock flyers={WIDE} className="relative mx-auto hidden h-full max-w-[80.5rem] lg:block" />
      <Flock flyers={NARROW} className="relative h-full lg:hidden" />
    </div>
  );
}

export function KookooBig({ className }: { className?: string }) {
  return (
    <svg aria-hidden xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" className={cn("kookoo", className)}>
      <g id="big-kookoo">
        <path className="outline-main" d="M 431 192 C 424 176, 427 162, 434 148 L 441 148 C 436 163, 437 177, 440 192 Z" />
        <g transform="translate(442, 102) rotate(4)">
          <path className="outline-main" d="M 0 -6 C -26 -24, -28 -68, 0 -68 C 28 -68, 26 -24, 0 -6 Z" />
          <path className="outline-detail" d="M 0 -10 C -14 -22, -16 -46, 0 -46 C 16 -46, 14 -22, 0 -10 Z" />
          <path className="outline-main" d="M 0 6 C -26 24, -28 68, 0 68 C 28 68, 26 24, 0 6 Z" />
          <path className="outline-detail" d="M 0 10 C -14 22, -16 46, 0 46 C 16 46, 14 22, 0 10 Z" />
          <path className="outline-main" d="M -6 0 C -24 -26, -68 -28, -68 0 C -68 28, -24 26, -6 0 Z" />
          <path className="outline-detail" d="M -10 0 C -22 -14, -46 -16, -46 0 C -46 16, -22 14, -10 0 Z" />
          <path className="outline-main" d="M 6 0 C 24 -26, 68 -28, 68 0 C 68 28, 24 26, 6 0 Z" />
          <path className="outline-detail" d="M 10 0 C 22 -14, 46 -16, 46 0 C 46 16, 22 14, 10 0 Z" />
          <circle className="outline-detail" cx="0" cy="0" r="6.5" />
        </g>
        <path className="outline-main" d="M 304 320 C 225 354, 115 367, 32 364 C 24 364, 23 375, 34 383 C 90 424, 195 438, 294 390 Z" />
        <path className="line-only" d="M 122 365 L 146 377 L 130 389 L 156 402 L 138 416" />
        <path className="line-only" d="M 155 363 L 180 376 L 164 388 L 190 401 L 172 416" />
        <path className="outline-main" d="M 566 320 C 645 354, 715 367, 774 364 C 782 364, 783 375, 772 383 C 716 424, 625 438, 574 390 Z" />
        <path className="line-only" d="M 692 365 L 668 377 L 684 389 L 658 402 L 676 416" />
        <path className="line-only" d="M 662 363 L 638 376 L 654 388 L 628 401 L 646 416" />
        <path className="outline-main" d="M 435 190 C 350 190, 292 287, 292 377 C 292 444, 355 480, 435 480 C 515 480, 578 444, 578 377 C 578 287, 520 190, 435 190 Z" />
        <ellipse className="outline-main" cx="400" cy="288" rx="22" ry="30" />
        <path className="line-only" d="M 404 258 C 404 248, 406 240, 408 236" />
        <ellipse className="outline-main" cx="514" cy="288" rx="22" ry="30" />
        <path className="line-only" d="M 510 258 C 510 248, 508 240, 506 236" />
        <path className="outline-detail" d="M 358 318 C 344 314, 336 328, 344 338 C 338 348, 348 360, 362 354 C 372 348, 370 322, 358 318 Z" />
        <path className="outline-detail" d="M 556 318 C 570 314, 578 328, 570 338 C 576 348, 566 360, 552 354 C 542 348, 544 322, 556 318 Z" />
        <path className="line-only" d="M 430 338 C 436 352, 452 352, 462 340 C 472 352, 488 352, 494 338" />
        <path className="line-only" d="M 292 377 L 308 360 L 352 396 L 404 360 L 460 396 L 516 360 L 558 396 L 576 374" />
        <circle className="outline-detail" cx="352" cy="428" r="4" />
        <circle className="outline-detail" cx="372" cy="442" r="3" />
        <circle className="outline-detail" cx="556" cy="420" r="4" />
        <path className="line-only" d="M 382 470 C 402 457, 422 460, 435 470 C 448 460, 468 457, 488 470" />
        <g transform="translate(464, 428)">
          <path className="outline-main" d="M -8 -6 C -26 -22, -48 -28, -50 -14 C -52 2, -48 22, -36 28 C -26 32, -14 16, -8 8 Z" />
          <path className="line-only" d="M -14 -2 C -26 -8, -36 -10, -40 -6" />
          <path className="outline-main" d="M 8 -6 C 26 -22, 48 -28, 50 -14 C 52 2, 48 22, 36 28 C 26 32, 14 16, 8 8 Z" />
          <path className="line-only" d="M 14 -2 C 26 -8, 36 -10, 40 -6" />
          <rect className="outline-main" x="-9" y="-10" width="18" height="22" rx="5" />
        </g>
      </g>
    </svg>
  );
}
