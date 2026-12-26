import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { Select as S } from 'radix-ui';
import { cn } from '@/lib/utils';
export const Select = S.Root,
  SelectValue = S.Value;
export const SelectTrigger = ({ className, children, ...p }) => (
  <S.Trigger
    data-slot="select-trigger"
    className={cn(
      'flex h-11 w-fit items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 text-base whitespace-nowrap shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30',
      className,
    )}
    {...p}
  >
    {children}
    <S.Icon asChild>
      <ChevronDownIcon className="size-4 opacity-60" />
    </S.Icon>
  </S.Trigger>
);
export const SelectContent = ({ className, children, ...p }) => (
  <S.Portal>
    <S.Content
      data-slot="select-content"
      position="popper"
      sideOffset={4}
      className={cn(
        'z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-y-auto rounded-lg border bg-popover text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=open]:fade-in-0',
        className,
      )}
      {...p}
    >
      <S.Viewport className="p-1">{children}</S.Viewport>
    </S.Content>
  </S.Portal>
);
export const SelectItem = ({ className, children, ...p }) => (
  <S.Item
    data-slot="select-item"
    className={cn(
      'relative flex min-h-10 w-full items-center rounded-md py-1.5 pr-9 pl-3 outline-none select-none focus:bg-accent focus:text-accent-foreground',
      className,
    )}
    {...p}
  >
    <S.ItemText>{children}</S.ItemText>
    <span className="absolute right-3">
      <S.ItemIndicator>
        <CheckIcon className="size-4" />
      </S.ItemIndicator>
    </span>
  </S.Item>
);
// Kurzform für einfache Listen: [[wert, text], …]
export const Auswahl = ({ value, onChange, list, className, placeholder, ...p }) => (
  <Select
    value={value === '' || value == null ? '' : String(value)}
    onValueChange={v => {
      const x = list.find(x => String(x[0]) === v);
      if (x) onChange(x[0]);
    }}
  >
    <SelectTrigger className={className} {...p}>
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent>
      {list.map(([k, l]) => (
        <SelectItem key={k} value={String(k)}>
          {l}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
