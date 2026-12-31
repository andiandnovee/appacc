import { useState, useRef, useEffect, useMemo, isValidElement, ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import styles from "./Collapsible.module.css";

interface CollapsibleProps {
  title: string | ReactNode;
  subtitle?: string;
  badge?: string;
  defaultOpen?: boolean;
  open?: boolean;           // ← controlled mode (opsional)
  onToggle?: (isOpen: boolean) => void;
  storageKey?: string;      // ← opsional, kunci unik tambahan untuk persistensi
  persist?: boolean;        // ← default true: simpan state terbuka/tertutup per user & halaman
  children: ReactNode;
}

function extractNodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join(" ");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return "";
}

function slugifyKey(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function readStoredOpen(key: string): boolean | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeStoredOpen(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}

export default function Collapsible({
  title,
  subtitle = undefined,
  badge = undefined,
  defaultOpen = true,
  open: controlledOpen = undefined,
  onToggle = undefined,
  storageKey = undefined,
  persist = true,
  children,
}: CollapsibleProps) {
  const { pathname } = useLocation();
  const { user } = useAuth();

  const userKey = user?.id ?? user?.email ?? "guest";
  const identifier = useMemo(
    () => slugifyKey(storageKey ?? extractNodeText(title)),
    [storageKey, title],
  );
  const persistKey = persist && identifier
    ? `appacc:collapsible:${userKey}:${pathname}:${identifier}`
    : null;

  // kalau prop "open" dikirim dari luar → controlled mode
  // kalau tidak → uncontrolled, pakai state internal
  const isControlled = controlledOpen !== undefined;

  const [internalOpen, setInternalOpen] = useState<boolean>(() => {
    if (!persistKey) return defaultOpen;
    const saved = readStoredOpen(persistKey);
    return saved ?? defaultOpen;
  });

  const hydratedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!persistKey || hydratedKeyRef.current === persistKey) return;
    hydratedKeyRef.current = persistKey;
    const saved = readStoredOpen(persistKey);
    if (saved === null) return;

    if (isControlled) {
      if (saved !== controlledOpen) {
        onToggle?.(saved);
      }
    } else {
      setInternalOpen(saved);
    }
    // Intentionally run once per persistKey change so programmatic updates are preserved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistKey]);

  const open = isControlled ? controlledOpen : internalOpen;

  const [height, setHeight] = useState(open ? "auto" : "0px");
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!contentRef.current) return;
    if (open) {
      const scrollH = contentRef.current.scrollHeight;
      setHeight(`${scrollH}px`);
      const t = setTimeout(() => setHeight("auto"), 280);
      return () => clearTimeout(t);
    } else {
      setHeight(`${contentRef.current.scrollHeight}px`);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => setHeight("0px"))
      );
    }
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    if (persistKey) {
      writeStoredOpen(persistKey, next);
    }
    if (!isControlled) setInternalOpen(next);
    onToggle?.(next);
  };

  return (
    <div className={styles.collapsible}>
      <button
        className={styles.header}
        onClick={handleToggle}
        aria-expanded={open}
        type="button"
      >
        <div className={styles.headerLeft}>
          <div className={styles.titleRow}>
            <span className={styles.title}>{title}</span>
            {badge && <span className={styles.badge}>{badge}</span>}
          </div>
          {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
        </div>

        <span
          className={styles.chevron}
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
          aria-hidden="true"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </span>
      </button>

      <div
        ref={contentRef}
        className={styles.contentWrapper}
        style={{
          height,
          overflow: height === "auto" ? "visible" : "hidden",
        }}
        aria-hidden={!open}
      >
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}