/** The mark of the app, alive: the lens swings into place and the store under it opens. Pointing at it searches around and opens it again. */
export function BrandMark({ size = 38 }: { size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 128 128" width={size} height={size} className="logo flex-none" style={{ borderRadius: size * 0.24 }}>
      <rect width="128" height="128" fill="#6D28D9" />
      <g transform="translate(13 13) scale(.8)">
        <g className="logo-lens">
          <path fill="#FFF" d="M52 13a39 39 0 0 1 33 60l24 24a7 7 0 0 1-10 10L76 84l-18 23a8 8 0 0 1-12 0C31 88 13 70 13 52a39 39 0 0 1 39-39Zm0 12a27 27 0 1 0 0 54 27 27 0 0 0 0-54Z" />
          <path className="logo-doors" fill="#FFF" d="M39 59h7v12h-7zM58 59h7v12h-7z" />
          <path className="logo-awning" fill="#F59E0B" d="M37 41a4 4 0 0 1 4-3h22a4 4 0 0 1 4 3l5 12a6 6 0 0 1-10 4 6 6 0 0 1-10 0 6 6 0 0 1-10 0 6 6 0 0 1-10-4Z" />
        </g>
      </g>
    </svg>
  );
}
