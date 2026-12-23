/**
 * Helpers that see through open shadow roots and same-origin frames. Elements from a frame
 * belong to another realm, so types are checked by tag name rather than `instanceof`.
 */
export type Scope = Document | ShadowRoot;

export const isElement = (node: unknown): node is Element => (node as Node | null)?.nodeType === Node.ELEMENT_NODE;
export const isInput = (node: Element): node is HTMLInputElement => node.localName === 'input';
export const isSelect = (node: Element): node is HTMLSelectElement => node.localName === 'select';

/** The document of a same-origin frame. Other frames are off limits and return undefined. */
export function frameDocument(frame: Element): Document | undefined {
  try {
    return (frame as HTMLIFrameElement).contentDocument ?? undefined;
  } catch {
    return undefined;
  }
}

/** The page's own document plus every open shadow root and same-origin frame inside it. */
export function scopes(root: Scope = document, found: Scope[] = []): Scope[] {
  found.push(root);
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot) scopes(element.shadowRoot, found);
    else if (element.localName === 'iframe' || element.localName === 'frame') {
      const inner = frameDocument(element);
      if (inner?.documentElement) scopes(inner, found);
    }
  }
  return found;
}

export const queryAll = (selector: string): Element[] => scopes().flatMap((scope) => [...scope.querySelectorAll(selector)]);

/** `closest` that continues from a shadow root to its host. */
export function closest(element: Element, selector: string): Element | undefined {
  for (let current: Element | undefined = element; current;) {
    const match = current.closest(selector);
    if (match) return match;
    const root = current.getRootNode();
    current = 'host' in root ? (root as ShadowRoot).host : undefined;
  }
}

export function byId(element: Element, id: string): Element | null {
  const root = element.getRootNode();
  return 'getElementById' in root ? (root as Scope).getElementById(id) : null;
}

/** Position in the top page's viewport, adding the offset of each frame around the element. */
export function pageRect(element: Element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const rect = { left, top, width, height };
  for (let frame = element.ownerDocument.defaultView?.frameElement; frame; frame = frame.ownerDocument.defaultView?.frameElement) {
    const outer = frame.getBoundingClientRect();
    rect.left += outer.left + (frame as HTMLElement).clientLeft;
    rect.top += outer.top + (frame as HTMLElement).clientTop;
  }
  return rect;
}

export function visible(element: Element): boolean {
  if (!element.isConnected || !element.getClientRects().length
    || !(element.checkVisibility?.({ visibilityProperty: true }) ?? true)) return false;
  const frame = element.ownerDocument.defaultView?.frameElement;
  return frame ? visible(frame) : true;
}
