/**
 * Painted sky behind the top of every page: the upper part of George Inness,
 * "Catskill Mountains" (1870), Art Institute of Chicago, public domain.
 * Fine scanlines and a fade to the page background keep text readable.
 */
export function TopScene() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[360px] overflow-hidden sm:h-[520px]" aria-hidden="true">
      <div className="absolute inset-0 bg-[url('/art/sky-inness-catskills.webp')] bg-cover bg-[center_35%]" />
      <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.16)_0px,rgba(0,0,0,0.16)_1px,transparent_1px,transparent_3px)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/40 to-black" />
    </div>
  );
}
