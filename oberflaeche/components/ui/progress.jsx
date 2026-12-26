import { Progress as P } from 'radix-ui';
import { cn } from '@/lib/utils';
export const Progress = ({ className, value = 0, ...p }) => (
  <P.Root
    data-slot="progress"
    value={value}
    className={cn('relative h-2 w-full overflow-hidden rounded-full bg-secondary', className)}
    {...p}
  >
    <P.Indicator
      className="h-full bg-primary transition-transform"
      style={{ transform: `translateX(-${100 - value}%)` }}
    />
  </P.Root>
);
