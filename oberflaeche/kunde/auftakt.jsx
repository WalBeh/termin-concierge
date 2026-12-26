// Der Anfang der Kundenseite in Designs mit eigenem Auftakt: Titelbild, Name und ein paar Sätze über den Betrieb.
import { Piktogramm } from '@/components/piktogramm';
import { fotoUrl } from '@/lib/bild';

const Titelbild = ({ look, className }) => (
  <img
    src={fotoUrl(look, 'titel')}
    alt=""
    className={className}
    style={{ objectPosition: `50% ${look.titelPos ?? 50}%` }}
  />
);
const Text = ({ t }) =>
  t('inhalt.ueber') && <p className="max-w-prose text-lg whitespace-pre-line">{t('inhalt.ueber')}</p>;
// Ohne Porträt steht im Kreis das Logo oder das Piktogramm
function Portraet({ look }) {
  const rund = 'size-28 rounded-full border-4 border-background sm:size-36';
  if (look.portrait) return <img src={fotoUrl(look, 'portrait')} alt="" className={`${rund} object-cover`} />;
  return (
    <span
      className={`${rund} grid place-items-center overflow-hidden ${look.logo ? 'bg-white p-3' : 'bg-primary text-primary-foreground'}`}
    >
      {look.logo ? (
        <img src={'/api/logo?v=' + look.logo} alt="" className="max-h-full max-w-full object-contain" />
      ) : (
        <Piktogramm name={look.icon} className="size-12" />
      )}
    </span>
  );
}
const Persoenlich = ({ look, betrieb, t }) => (
  <div data-slot="auftakt">
    <div className="h-36 bg-primary/15 sm:h-64">
      {look.titel > 0 && <Titelbild look={look} className="size-full object-cover" />}
    </div>
    <div className="mx-auto grid max-w-4xl gap-3 px-4">
      <div className="relative -mt-16 sm:-mt-20">
        <Portraet look={look} />
      </div>
      <h1 className="text-4xl leading-tight font-bold wrap-break-word hyphens-auto sm:text-5xl">{betrieb}</h1>
      {t('inhalt.slogan') && <p className="text-xl text-muted-foreground">{t('inhalt.slogan')}</p>}
      <Text t={t} />
    </div>
  </div>
);
const Kraeftig = ({ look, betrieb, t }) => (
  <div data-slot="auftakt">
    {look.titel > 0 && (
      <div className="relative h-[42svh] max-h-112 min-h-56">
        <Titelbild look={look} className="size-full object-cover" />
        <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-background to-transparent to-60%" />
      </div>
    )}
    <div className={`relative mx-auto grid max-w-4xl gap-3 px-4 ${look.titel ? '-mt-10' : 'pt-8'}`}>
      <h1 className="text-[clamp(3rem,13vw,6rem)] leading-[.9] font-bold wrap-break-word hyphens-auto">{betrieb}</h1>
      <span aria-hidden="true" className="my-1 h-1.5 w-20 bg-primary" />
      {t('inhalt.slogan') && <p className="text-xl">{t('inhalt.slogan')}</p>}
      <Text t={t} />
    </div>
  </div>
);
export const AUFTAKT = { persoenlich: Persoenlich, kraeftig: Kraeftig };
