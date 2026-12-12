/**
 * Painting behind the top of every page: Katsushika Hokusai, "Under the Wave off Kanagawa" (1830/33),
 * Art Institute of Chicago, public domain. Fine scanlines and a fade to black keep text readable on top.
 */
export function TopScene() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[380px] overflow-hidden sm:h-[560px]" aria-hidden="true">
      <div className="absolute inset-0 bg-[url('/art/top-hokusai.webp')] bg-cover bg-[center_30%] saturate-[0.9]" />
      <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.18)_0px,rgba(0,0,0,0.18)_1px,transparent_1px,transparent_3px)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/60 to-black" />
    </div>
  );
}
