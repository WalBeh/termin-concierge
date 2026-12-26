import { Slider as S } from 'radix-ui';
import { cn } from '@/lib/utils';
export const Slider = ({ className, 'aria-label': label, 'aria-valuetext': text, ...p }) => (
  <S.Root
    data-slot="slider"
    className={cn('relative flex h-8 w-full touch-none items-center select-none', className)}
    {...p}
  >
    <S.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-secondary">
      <S.Range className="absolute h-full bg-primary" />
    </S.Track>
    <S.Thumb
      aria-label={label}
      aria-valuetext={text}
      className="block size-6 rounded-full border-2 border-primary bg-background shadow-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    />
  </S.Root>
);
