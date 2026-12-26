import { cn } from '@/lib/utils';
export const Input = ({ className, type, ...p }) => (
  <input
    type={type}
    data-slot="input"
    className={cn(
      'h-12 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20',
      className,
    )}
    {...p}
  />
);
