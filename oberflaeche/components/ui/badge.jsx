import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap [&>svg]:size-3.5',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        secondary: 'bg-secondary text-secondary-foreground',
        outline: 'border',
        gut: 'bg-gut-flaeche text-gut',
        warnung: 'bg-warnung-flaeche text-warnung',
        destructive: 'bg-destructive text-destructive-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);
export const Badge = ({ className, variant, ...p }) => (
  <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...p} />
);
