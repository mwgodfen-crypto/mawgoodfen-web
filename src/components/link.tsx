'use client';

import NextLink from 'next/link';
import { type ComponentProps, useState } from 'react';

/**
 * A link that gets its page ready once somebody reaches for it. Next.js would otherwise ask the server for every link
 * on the screen, which is over twenty requests for Home alone. The main menu uses the plain link, so it is always ready.
 */
export default function Link({ onMouseEnter, onFocus, onTouchStart, ...props }: ComponentProps<typeof NextLink>) {
  const [near, setNear] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={near ? null : false}
      onMouseEnter={(e) => { setNear(true); onMouseEnter?.(e); }}
      onFocus={(e) => { setNear(true); onFocus?.(e); }}
      onTouchStart={(e) => { setNear(true); onTouchStart?.(e); }}
    />
  );
}
