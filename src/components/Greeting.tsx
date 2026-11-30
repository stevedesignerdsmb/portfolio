'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun, SunHorizon } from '@phosphor-icons/react';

/**
 * A greeting for the visitor's time of day, with an icon to match. It depends
 * on their clock, so it fills in after mount; the fixed-height row keeps the
 * page from shifting when it does.
 */
function forHour(h: number) {
  if (h >= 5 && h < 12) return { text: 'Good morning', Icon: Sun };
  if (h >= 12 && h < 18) return { text: 'Good afternoon', Icon: SunHorizon };
  return { text: 'Good evening', Icon: Moon };
}

export function Greeting() {
  const [hour, setHour] = useState<number | null>(null);

  useEffect(() => {
    setHour(new Date().getHours());
  }, []);

  const g = hour === null ? null : forHour(hour);

  return (
    <p className="flex h-5 items-center gap-1.5 text-[13px] leading-5 text-fg-3">
      {g && (
        <>
          <g.Icon size={14} weight="fill" aria-hidden />
          {g.text}
        </>
      )}
    </p>
  );
}
