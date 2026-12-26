import { Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
const DE = {
  'app.thema': 'Hell oder dunkel',
  'app.geraet': 'Wie das Gerät',
  'app.hell': 'Hell',
  'app.dunkel': 'Dunkel',
};
export function ThemaKnopf({ t = x => DE[x] }) {
  const [w, set] = useState(() => window.Thema.wahl());
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('app.thema')}>
          <Sun className="dark:hidden" />
          <Moon className="hidden dark:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuRadioGroup
          value={w}
          onValueChange={v => {
            window.Thema.setze(v);
            set(v);
          }}
        >
          <DropdownMenuRadioItem value="geraet">
            <Monitor />
            {t('app.geraet')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="hell">
            <Sun />
            {t('app.hell')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dunkel">
            <Moon />
            {t('app.dunkel')}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
