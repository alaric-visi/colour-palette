/**
 * Typed `getElementById` that fails loudly if the element is missing or of the wrong type,
 * so markup/script drift is caught at start-up rather than as a null deref later.
 */
export function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof type)) {
    throw new Error(`Expected #${id} to be a ${type.name}, found ${el ? el.constructor.name : "nothing"}`);
  }
  return el;
}

/** Small element factory to avoid innerHTML string templates. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Pick<HTMLElementTagNameMap[K], "className" | "textContent" | "title">> = {},
  attrs: Record<string, string> = {},
  children: readonly Node[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  Object.assign(el, props);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}
