const FOCUSABLE_FORM_SELECTOR = [
  'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"])',
  "select",
  "textarea",
  'button[aria-haspopup="listbox"]',
  'button[data-slot="select-trigger"]',
  'button[type="submit"]',
  'input[type="submit"]',
  "[data-enter-focus]",
].join(", ");

function isElementFocusable(el: HTMLElement): boolean {
  if (el.hasAttribute("disabled") || (el as HTMLInputElement).disabled) {
    return false;
  }
  if (el.getAttribute("aria-disabled") === "true") {
    return false;
  }
  if (el.getAttribute("aria-hidden") === "true" || el.tabIndex < 0) {
    return false;
  }
  if (el.dataset.enterSkip === "true") {
    return false;
  }
  if (el.getClientRects().length === 0) {
    return false;
  }
  return true;
}

export function getFocusableFormElements(form: HTMLFormElement): HTMLElement[] {
  const candidates = Array.from(
    form.querySelectorAll<HTMLElement>(FOCUSABLE_FORM_SELECTOR)
  );
  return candidates.filter(isElementFocusable);
}

/**
 * Moves focus to the next (direction = 1) or previous (direction = -1)
 * focusable field within the same <form>. Returns true if focus moved.
 */
export function focusAdjacentFormElement(
  current: HTMLElement,
  direction: 1 | -1 = 1
): boolean {
  const form = current.closest("form");
  if (!form || form.dataset.enterNav === "off") {
    return false;
  }

  const elements = getFocusableFormElements(form);
  const currentIndex = elements.indexOf(current);
  if (currentIndex === -1) {
    return false;
  }

  const target = elements[currentIndex + direction];
  if (!target) {
    return false;
  }

  target.focus();
  target.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}
