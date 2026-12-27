import { useEffect, useState } from 'preact/hooks';
import type { At } from './where';

/**
 * The app for the phone shows these same pages, and does itself what a page cannot: keep one's spot, ring, look
 * through the camera. On the site there is no such thing, and `app` is false.
 */
type Told =
  | {
      do: 'mine';
      date: string;
      lat: number;
      lon: number;
      name: string;
      place: string;
      zone: string;
      /** The answer there: "You'll see it." */
      says: string;
      /** How long it is dark or a ring there: "1 min 55". */
      lasts: string;
      /** All its land has come, and the app keeps that: the spot opens without a signal. */
      whole: boolean;
    }
  /** Shows the spot one has chosen. */
  | { do: 'open'; date: string };
declare global {
  interface Window {
    webkit?: { messageHandlers?: { app?: { postMessage(what: Told): Promise<unknown> } } };
    /** The spots one has chosen, by eclipse. The app says "mine" when they change. */
    mine?: Record<string, { lat: number; lon: number }>;
  }
}
const talk = window.webkit?.messageHandlers?.app;
export const app = !!talk;
export const tell = (what: Told) => void talk?.postMessage(what);

/** This page for somebody else: inside an app it has no address of its own. */
export const link = () =>
  app ? `https://eclipsespot.com${location.pathname}${location.hash}` : location.href;

/** The spot one has chosen for an eclipse, in an app. */
export function useMine(date: string): At | undefined {
  const [all, setAll] = useState(window.mine);
  useEffect(() => {
    const on = () => setAll({ ...window.mine });
    addEventListener('mine', on);
    return () => removeEventListener('mine', on);
  }, []);
  return all?.[date];
}
