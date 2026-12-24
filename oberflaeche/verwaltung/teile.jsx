import { Button } from '@/components/ui/button';
export const Speichern = ({ text = 'Speichern', ...p }) => <Button type="submit" className="justify-self-start" {...p}>{text}</Button>;
export const Form = ({ onSubmit, ...p }) => <form className="grid grid-cols-1 gap-5" noValidate onSubmit={e => { e.preventDefault(); e.stopPropagation(); onSubmit(); }} {...p} />;
export const Link = p => <a className="text" target="_blank" rel="noopener" {...p} />;
