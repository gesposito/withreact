// `next/font/google` is a build-time transform, so under vitest each loader is
// the shape the layout reads: the CSS variable it was asked for and a class.
interface FontOptions {
  variable?: string;
}

interface LoadedFont {
  variable: string;
  className: string;
  style: { fontFamily: string };
}

const loader =
  (family: string) =>
  ({ variable = "" }: FontOptions = {}): LoadedFont => ({
    variable,
    className: `font-${family}`,
    style: { fontFamily: family },
  });

export const Albert_Sans = loader("albert-sans");
export const DM_Mono = loader("dm-mono");
export const Shantell_Sans = loader("shantell-sans");
