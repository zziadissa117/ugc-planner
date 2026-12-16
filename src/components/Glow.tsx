/** The deck's glow behind every screen, and its faint dot grid fading out from
 *  it - the quiz's ground, carried into the planner. Sits behind its parent,
 *  which has to be `relative isolate`. */
export function Glow() {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[70vh] bg-[url('/roadmap/bg-logo.jpeg')] bg-cover bg-top opacity-90 [mask-image:linear-gradient(to_bottom,black_40%,transparent)]" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[70vh]"
        style={{
          backgroundImage: 'radial-gradient(rgba(134,168,255,0.14) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 0%, black 0%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 0%, black 0%, transparent 75%)',
        }}
      />
    </>
  )
}
