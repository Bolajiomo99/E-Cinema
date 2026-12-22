// Lets a tapped phone alert or an e-cinema.net link open a page in the Home tab's web view.
type Listener = (path: string) => void;
const listeners = new Set<Listener>();
let pending: string | null = null;

export function openInApp(path: string) {
  if (!path.startsWith('/')) return;
  if (listeners.size === 0) pending = path;
  listeners.forEach((l) => l(path));
}

export function onOpenInApp(l: Listener) {
  listeners.add(l);
  if (pending) {
    l(pending);
    pending = null;
  }
  return () => {
    listeners.delete(l);
  };
}
