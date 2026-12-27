"use client";

import { useEffect } from "react";
import { focusAdjacentFormElement } from "@/lib/form-navigation";

const IGNORED_INPUT_TYPES = new Set([
  "submit",
  "button",
  "reset",
  "image",
  "file",
]);

/**
 * Enables Enter (forward) and Shift+Enter (backward) navigation
 * across form inputs throughout the application.
 */
export function FormEnterNavigation() {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (e.key !== "Enter") return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target;
      if (!(target instanceof HTMLElement)) return;

      if (
        target.tagName === "TEXTAREA" ||
        target.isContentEditable ||
        target.tagName === "BUTTON" ||
        target.tagName === "A"
      ) {
        return;
      }

      if (target instanceof HTMLInputElement) {
        if (IGNORED_INPUT_TYPES.has(target.type)) return;
      } else if (target.tagName !== "SELECT") {
        return;
      }

      const form = target.closest("form");
      if (!form || form.dataset.enterNav === "off") return;

      e.preventDefault();
      const direction = e.shiftKey ? -1 : 1;
      focusAdjacentFormElement(target, direction);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return null;
}
