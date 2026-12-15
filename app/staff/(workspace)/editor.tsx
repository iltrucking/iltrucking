"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Pencil, Plus, X } from "lucide-react";

const Dismiss = createContext<() => void>(() => {});

export function SidePanel({
  title,
  subtitle,
  children,
  onDismiss,
  busy = false,
  compact = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onDismiss: () => void;
  busy?: boolean;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const panel = ref.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  return (
    <Dismiss.Provider value={onDismiss}>
      <dialog
        ref={ref}
        aria-labelledby={id}
        className={"ita-dialog record-editor" + (compact ? " editor-compact" : "")}
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) onDismiss();
        }}
      >
        <header className="editor-head">
          <div>
            <h2 id={id}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="ita-icon" type="button" aria-label="Close editor" disabled={busy} onClick={onDismiss}>
            <X size={20} />
          </button>
        </header>
        <div className="editor-body">{children}</div>
      </dialog>
    </Dismiss.Provider>
  );
}

export function Editor({
  title,
  subtitle,
  trigger = title,
  action = "edit",
  initial = false,
  children,
}: {
  title: string;
  subtitle?: string;
  trigger?: string;
  action?: "edit" | "add" | "view" | "danger";
  initial?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initial);
  const location = useSearchParams().toString();
  const submitted = useRef(false);
  useEffect(() => {
    setOpen(initial);
  }, [location, initial]);
  // Server actions can refresh the same URL several times in a row.
  useEffect(() => {
    if (submitted.current) {
      submitted.current = false;
      setOpen(false);
    }
  }, [children]);
  const Icon = action === "add" ? Plus : action === "view" ? ArrowUpRight : Pencil;
  return (
    <>
      <button
        type="button"
        className={
          action === "add"
            ? "workspace-button"
            : action === "danger"
              ? "workspace-button editor-danger-outline"
              : "workspace-button workspace-secondary"
        }
        aria-haspopup="dialog"
        aria-label={trigger === "Edit" && subtitle ? "Edit " + subtitle : undefined}
        onClick={() => setOpen(true)}
      >
        {action !== "danger" && <Icon size={15} aria-hidden="true" />}
        {trigger}
      </button>
      {open && (
        <SidePanel title={title} subtitle={subtitle} onDismiss={() => setOpen(false)}>
          <div
            onSubmitCapture={(event) => {
              submitted.current = (event.target as HTMLFormElement).method !== "get";
            }}
          >
            {children}
          </div>
        </SidePanel>
      )}
    </>
  );
}

export function EditorActions({
  children,
  name,
  value,
  busy = false,
  danger = false,
  cancelLabel = "Cancel",
}: {
  children: ReactNode;
  name?: string;
  value?: string;
  busy?: boolean;
  danger?: boolean;
  cancelLabel?: string;
}) {
  const close = useContext(Dismiss);
  const { pending } = useFormStatus();
  return (
    <footer className="editor-actions">
      <button
        className="workspace-button workspace-secondary"
        type="button"
        disabled={busy || pending}
        onClick={close}
      >
        {cancelLabel}
      </button>
      <button
        className={"workspace-button" + (danger ? " editor-danger" : "")}
        name={name}
        value={value}
        disabled={busy || pending}
      >
        {busy || pending ? "Saving…" : children}
      </button>
    </footer>
  );
}
