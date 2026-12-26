import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
const alertVariants = cva(
  'grid w-full grid-cols-1 gap-1 rounded-lg border px-4 py-3 has-[>svg]:grid-cols-[1.25rem_1fr] has-[>svg]:gap-x-3 [&>svg]:row-span-2 [&>svg]:mt-0.5 [&>svg]:size-5',
  {
    variants: {
      variant: {
        default: 'bg-muted',
        gut: 'border-transparent bg-gut-flaeche text-gut',
        warnung: 'border-transparent bg-warnung-flaeche text-warnung',
        destructive: 'border-destructive text-destructive',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);
export const Alert = ({ className, variant, ...p }) => (
  <div
    data-slot="alert"
    data-variant={variant || 'default'}
    className={cn(alertVariants({ variant }), className)}
    {...p}
  />
);
export const AlertTitle = ({ className, ...p }) => (
  <p data-slot="alert-title" className={cn('font-semibold', className)} {...p} />
);
export const AlertDescription = ({ className, ...p }) => (
  <div data-slot="alert-description" className={cn('text-pretty', className)} {...p} />
);
