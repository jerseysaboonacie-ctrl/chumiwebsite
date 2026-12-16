import type { JSX, ReactNode } from "react";

// One hand-drawn set: 24 px grid, 1.75 px stroke, round caps and joins. Every icon is decoration; the control beside it carries the name.
function Icon({ size = 24, children }: { readonly size?: number; readonly children: ReactNode }): JSX.Element {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
}
interface P { readonly size?: number }

/** A cup with a dome lid and a straw: the cart. */
export const CupIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M6.5 9.5h11l-1.1 10a1.6 1.6 0 0 1-1.6 1.4H9.2a1.6 1.6 0 0 1-1.6-1.4z" /><path d="M5.5 9.5a6.5 4.6 0 0 1 13 0" /><path d="M12.5 9.5 14.6 2.6" /></Icon>;
export const GlobeIcon = ({ size }: P): JSX.Element => <Icon size={size}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5S9.4 5.9 12 3.5z" /></Icon>;
export const MoreIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M4.5 7.5h15M4.5 12h15M4.5 16.5h9" /></Icon>;
export const CloseIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></Icon>;
export const PlusIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M12 5.5v13M5.5 12h13" /></Icon>;
export const MinusIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M5.5 12h13" /></Icon>;
export const CheckIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="m5.5 12.5 4.2 4.2 8.8-9.4" /></Icon>;
export const ArrowRightIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M5 12h14M13 6l6 6-6 6" /></Icon>;
export const ArrowDownIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M12 5v14M6 13l6 6 6-6" /></Icon>;
export const ArrowLeftIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M19 12H5M11 6l-6 6 6 6" /></Icon>;
export const PauseIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M9 6.5v11M15 6.5v11" /></Icon>;
export const PlayIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M8.5 6.2v11.6a.6.6 0 0 0 .9.5l9.3-5.8a.6.6 0 0 0 0-1L9.4 5.7a.6.6 0 0 0-.9.5z" /></Icon>;
export const PinIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M12 21s6.5-6.2 6.5-11A6.5 6.5 0 0 0 5.5 10c0 4.8 6.5 11 6.5 11z" /><circle cx="12" cy="10" r="2.400" /></Icon>;
export const ClockIcon = ({ size }: P): JSX.Element => <Icon size={size}><circle cx="12" cy="12" r="8.500" /><path d="M12 7.5V12l3 2" /></Icon>;
export const PhoneIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M6.2 3.8h3l1.5 4-2 1.4a11 11 0 0 0 6.1 6.1l1.4-2 4 1.5v3a1.8 1.8 0 0 1-2 1.8A15.7 15.7 0 0 1 4.4 5.8a1.8 1.8 0 0 1 1.8-2z" /></Icon>;
export const ChatIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M4 11.3c0-3.8 3.6-6.8 8-6.8s8 3 8 6.8-3.6 6.8-8 6.8a9 9 0 0 1-2.3-.3L6 19.5l.6-3.3A6.4 6.4 0 0 1 4 11.3z" /></Icon>;
export const TrashIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M5 7.5h14M9.5 7.5V5.3a.8.8 0 0 1 .8-.8h3.4a.8.8 0 0 1 .8.8v2.2M7 7.5l.8 11a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4l.8-11M10.3 11v5.5M13.7 11v5.5" /></Icon>;
export const OutIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M13 5h6v6M19 5l-8.5 8.5M10 6.5H6.5A1.5 1.5 0 0 0 5 8v9.5A1.5 1.5 0 0 0 6.5 19H16a1.5 1.5 0 0 0 1.5-1.5V14" /></Icon>;
export const HomeIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M4.5 11 12 4.5l7.5 6.5M6.5 9.8v8.7a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9.8" /></Icon>;
export const ShieldIcon = ({ size }: P): JSX.Element => <Icon size={size}><path d="M12 3.5 5.5 6v5.2c0 4.2 2.7 7.6 6.5 9.3 3.8-1.7 6.5-5.1 6.5-9.3V6z" /></Icon>;

/** The four-pointed star of the printed menu. Filled, so it takes its colour from `color`. */
export function Sparkle({ size = 24, className }: { readonly size?: number; readonly className?: string }): JSX.Element {
  return <svg aria-hidden="true" focusable="false" className={className} viewBox="0 0 24 24" width={size} height={size} fill="currentColor"><path d="M12 0c.9 7.3 4.7 11.1 12 12-7.3.9-11.1 4.7-12 12-.9-7.3-4.7-11.1-12-12C7.3 11.1 11.1 7.3 12 0z" /></svg>;
}
export const StampIcon = ({ size }: P): JSX.Element => <Icon size={size}><circle cx="12" cy="8.500" r="3.500" /><path d="M5 20c.5-4 3.300-6 7-6s6.500 2 7 6z" /></Icon>;
