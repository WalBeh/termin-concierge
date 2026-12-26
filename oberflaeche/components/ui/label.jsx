import { Label as L } from 'radix-ui';
import { cn } from '@/lib/utils';
export const Label = ({ className, ...p }) => (
  <L.Root data-slot="label" className={cn('text-base leading-snug font-semibold select-none', className)} {...p} />
);
