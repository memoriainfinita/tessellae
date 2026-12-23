// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Announcements: `ariaNotify()` where it exists, a hidden `status` region
 * otherwise. Several in the same microtask become one, because a screen
 * reader may read only the last one.
 */

type Notifier = Element & { ariaNotify?: (text: string, options?: { priority?: 'normal' | 'high' }) => void };

export class Announcer {
  readonly region: HTMLElement;
  private queue: string[] = [];
  private scheduled = false;
  private readonly target: Notifier;
  private readonly heard: ((text: string) => void) | undefined;

  /** `heard` gets each text as it goes out, several joined in one (`MountOptions.onAnnounce`). */
  constructor(target: HTMLElement, heard?: (text: string) => void) {
    this.target = target as Notifier;
    this.heard = heard;
    const doc = target.ownerDocument;
    this.region = doc.createElement('div');
    this.region.className = 'tsl-live';
    this.region.setAttribute('role', 'status');
    this.region.setAttribute('aria-live', 'polite');
    this.region.setAttribute('aria-atomic', 'true');
    this.region.dataset.tsl = 'live';
  }

  /** Queue a text; empty texts are ignored. */
  say(text: string): void {
    if (!text) return;
    this.queue.push(text);
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => this.flush());
  }

  /** Last text sent, for tests. */
  last = '';

  private flush(): void {
    this.scheduled = false;
    const text = [...new Set(this.queue)].join('. ');
    this.queue = [];
    if (!text) return;
    this.last = text;
    this.heard?.(text);
    if (typeof this.target.ariaNotify === 'function') {
      this.target.ariaNotify(text);
      return;
    }
    // Clear first so the same text is read again.
    this.region.textContent = '';
    const view = this.region.ownerDocument.defaultView;
    const set = (): void => {
      this.region.textContent = text;
    };
    if (view) view.requestAnimationFrame(set);
    else set();
  }
}
