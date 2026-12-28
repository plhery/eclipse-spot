// What a phone can do and a computer can't: show the sky behind it. The screen for that is src/lookup.tsx.
import { app } from './shell';

/** The app has its own, with a better compass. */
export const canLook =
  !app &&
  matchMedia('(pointer: coarse)').matches &&
  'DeviceOrientationEvent' in window &&
  !!navigator.mediaDevices?.getUserMedia;

/** An iPhone asks whether the page may know how it is held, and only right after a tap: before anything is waited for. */
export async function mayTurn() {
  const asks = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
    requestPermission?(): Promise<PermissionState>;
  };
  try {
    return !asks.requestPermission || (await asks.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}
