import { vi } from 'vitest';

interface Registration {
  callback: IntersectionObserverCallback;
  elements: Set<Element>;
  root: Element | Document | null;
  rootMargin: string;
}

const registrations = new Set<Registration>();

class FakeIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null;
  readonly rootMargin: string;
  readonly thresholds: readonly number[] = [0];
  private readonly registration: Registration;

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.root = options?.root ?? null;
    this.rootMargin = options?.rootMargin ?? '0px';
    this.registration = { callback, elements: new Set(), root: this.root, rootMargin: this.rootMargin };
    registrations.add(this.registration);
  }

  observe(element: Element) {
    this.registration.elements.add(element);
  }

  unobserve(element: Element) {
    this.registration.elements.delete(element);
  }

  disconnect() {
    this.registration.elements.clear();
    registrations.delete(this.registration);
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

/** The observers that are still watching something. */
export function liveObservers(): { root: Element | Document | null; rootMargin: string; elements: Element[] }[] {
  return [...registrations]
    .filter((registration) => registration.elements.size > 0)
    .map(({ root, rootMargin, elements }) => ({ root, rootMargin, elements: [...elements] }));
}

/**
 * Replaces IntersectionObserver with one a test fires by hand. Call in a test (or `beforeEach`); the stub is removed by
 * `vi.unstubAllGlobals()`, which `uninstallIntersectionObserver` wraps. Not installed globally, because the home page
 * treats a missing observer as "in view".
 */
export function installIntersectionObserver(): void {
  registrations.clear();
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
}

export function uninstallIntersectionObserver(): void {
  registrations.clear();
  vi.unstubAllGlobals();
}

/** Reports every watched element as on screen, once per observer. Wrap in `act`. */
export function intersectAll(): void {
  for (const registration of [...registrations]) {
    const entries = [...registration.elements].map(
      (target) => ({ isIntersecting: true, target, intersectionRatio: 1 }) as IntersectionObserverEntry,
    );
    if (entries.length > 0) {
      // The callbacks under test ignore their observer argument.
      registration.callback(entries, {} as IntersectionObserver);
    }
  }
}
