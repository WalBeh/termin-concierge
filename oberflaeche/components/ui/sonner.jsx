import { useEffect, useState } from 'react';
import { Toaster as S } from 'sonner';
export { toast } from 'sonner';
export function Toaster(p) {
  const dunkel = () => document.documentElement.classList.contains('dark'),
    [d, set] = useState(dunkel);
  useEffect(() => {
    const o = new MutationObserver(() => set(dunkel()));
    o.observe(document.documentElement, { attributeFilter: ['class'] });
    return () => o.disconnect();
  }, []);
  return (
    <S
      theme={d ? 'dark' : 'light'}
      position="top-center"
      duration={7000}
      toastOptions={{ style: { fontFamily: 'inherit', fontSize: '1rem' } }}
      style={{
        '--normal-bg': 'var(--popover)',
        '--normal-text': 'var(--popover-foreground)',
        '--normal-border': 'var(--border)',
        '--border-radius': 'var(--radius)',
      }}
      {...p}
    />
  );
}
