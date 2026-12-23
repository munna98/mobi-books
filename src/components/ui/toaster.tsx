"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "cn";

export type ToastVariant = "success" | "error" | "info";

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  durationMs: number;
}

type Listener = (items: ToastItem[]) => void;

const MAX_TOASTS = 5;
let toasts: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  const snapshot = [...toasts];
  listeners.forEach((fn) => fn(snapshot));
}

function addToast(
  variant: ToastVariant,
  title: string,
  description?: string,
  durationMs?: number
): string {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const duration = durationMs ?? (variant === "error" ? 6000 : 4000);
  toasts = [...toasts, { id, variant, title, description, durationMs: duration }].slice(
    -MAX_TOASTS
  );
  emit();
  return id;
}

function dismissToast(id: string) {
  const next = toasts.filter((t) => t.id !== id);
  if (next.length !== toasts.length) {
    toasts = next;
    emit();
  }
}

export const toast = {
  success: (title: string, description?: string, durationMs?: number) =>
    addToast("success", title, description, durationMs),
  error: (title: string, description?: string, durationMs?: number) =>
    addToast("error", title, description, durationMs),
  info: (title: string, description?: string, durationMs?: number) =>
    addToast("info", title, description, durationMs),
  dismiss: dismissToast,
};

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; icon: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    container: "border-emerald-500/30 bg-card text-card-foreground",
    icon: "text-emerald-600 dark:text-emerald-400",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-destructive/40 bg-card text-card-foreground",
    icon: "text-destructive",
    Icon: AlertCircle,
  },
  info: {
    container: "border-primary/30 bg-card text-card-foreground",
    icon: "text-primary",
    Icon: Info,
  },
};

function ToastRow({ item }: { item: ToastItem }) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || item.durationMs <= 0) return;
    const timer = setTimeout(() => dismissToast(item.id), item.durationMs);
    return () => clearTimeout(timer);
  }, [item.id, item.durationMs, paused]);

  const { container, icon, Icon } = VARIANT_STYLES[item.variant];

  return (
    <div
      role={item.variant === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={cn(
        "pointer-events-auto flex items-start gap-2.5 rounded-xl border p-3.5 shadow-lg backdrop-blur-md transition-all animate-in fade-in slide-in-from-top-2 sm:slide-in-from-bottom-2",
        container
      )}
    >
      <Icon className={cn("w-4 h-4 mt-0.5 shrink-0", icon)} />
      <div className="flex-1 min-w-0 text-sm">
        <div className="font-medium leading-snug break-words">{item.title}</div>
        {item.description && (
          <div className="mt-0.5 text-xs text-muted-foreground leading-relaxed break-words">
            {item.description}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => dismissToast(item.id)}
        aria-label="Dismiss notification"
        className="shrink-0 rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed z-50 top-3 inset-x-3 sm:top-auto sm:left-auto sm:bottom-5 sm:right-5 sm:w-full sm:max-w-sm flex flex-col gap-2"
    >
      {items.map((item) => (
        <ToastRow key={item.id} item={item} />
      ))}
    </div>
  );
}
