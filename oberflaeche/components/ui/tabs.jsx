import { Tabs as T } from 'radix-ui';
import { cn } from '@/lib/utils';
export const Tabs = ({ className, ...p }) => (
  <T.Root data-slot="tabs" className={cn('grid min-w-0 grid-cols-1 gap-4', className)} {...p} />
);
export const TabsList = ({ className, ...p }) => (
  <T.List
    data-slot="tabs-list"
    className={cn('flex w-full gap-1 rounded-lg bg-muted p-1 text-muted-foreground', className)}
    {...p}
  />
);
export const TabsTrigger = ({ className, ...p }) => (
  <T.Trigger
    data-slot="tabs-trigger"
    className={cn(
      'flex min-h-10 flex-1 items-center justify-center gap-2 rounded-md px-3 font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-input/40 [&_svg]:size-4.5 [&_svg]:shrink-0',
      className,
    )}
    {...p}
  />
);
export const TabsContent = ({ className, ...p }) => (
  <T.Content data-slot="tabs-content" className={cn('min-w-0 outline-none', className)} {...p} />
);
