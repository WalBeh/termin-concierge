import { cn } from '@/lib/utils';
export const Skeleton = ({ className, ...p }) => (
  <div data-slot="skeleton" className={cn('animate-pulse rounded-lg bg-muted', className)} {...p} />
);
