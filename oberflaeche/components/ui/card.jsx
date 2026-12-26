import { cn } from '@/lib/utils';
export const Card = ({ className, ...p }) => (
  <div
    data-slot="card"
    className={cn('flex flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground shadow-xs sm:p-5', className)}
    {...p}
  />
);
export const CardHeader = ({ className, ...p }) => (
  <div data-slot="card-header" className={cn('grid gap-1', className)} {...p} />
);
export const CardTitle = ({ className, ...p }) => (
  <h2 data-slot="card-title" className={cn('text-xl leading-tight font-bold', className)} {...p} />
);
export const CardDescription = ({ className, ...p }) => (
  <p data-slot="card-description" className={cn('text-muted-foreground', className)} {...p} />
);
export const CardContent = ({ className, ...p }) => (
  <div data-slot="card-content" className={cn('grid gap-4', className)} {...p} />
);
export const CardFooter = ({ className, ...p }) => (
  <div data-slot="card-footer" className={cn('flex flex-wrap items-center gap-2', className)} {...p} />
);
