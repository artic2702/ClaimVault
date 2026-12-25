import { useSyncExternalStore } from 'react';

/** Chrome and Edge only, so it is not in TypeScript's list. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

let prompt: InstallPromptEvent | undefined;
const listeners = new Set<() => void>();
const setPrompt = (value: InstallPromptEvent | undefined) => {
  prompt = value;
  listeners.forEach((listener) => listener());
};

/** Called early: the browser offers the prompt once, soon after loading. */
export function listenForInstall() {
  const onOffer = (event: Event) => {
    // Our own row in Profile asks instead of the browser.
    event.preventDefault();
    setPrompt(event as InstallPromptEvent);
  };
  const onInstalled = () => setPrompt(undefined);
  window.addEventListener('beforeinstallprompt', onOffer);
  window.addEventListener('appinstalled', onInstalled);
  return () => {
    window.removeEventListener('beforeinstallprompt', onOffer);
    window.removeEventListener('appinstalled', onInstalled);
  };
}

export function isInstalled(): boolean {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    // iPhones have their own word for it.
    (navigator as { standalone?: boolean }).standalone === true
  );
}

/** Every browser on an iPhone or iPad. New iPads say they are a Mac. */
export function isApplePhone(): boolean {
  return (
    /iPhone|iPad/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  );
}

/** How this device can install the app, if it can and hasn't yet. */
export function useInstallWay(): 'prompt' | 'steps' | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () =>
      prompt
        ? 'prompt'
        : isApplePhone() && !isInstalled()
          ? 'steps'
          : undefined,
    () => undefined,
  );
}

export async function askToInstall() {
  await prompt?.prompt();
  // It works only once. The browser offers a new one if the user said no.
  setPrompt(undefined);
}
