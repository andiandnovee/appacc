import {
  useState,
  useRef,
  useEffect,
  ReactNode,
  ElementType,
  ComponentPropsWithoutRef,
} from "react";
import { ChevronDown, ArrowLeft, ArrowRight } from "lucide-react";
import styles from "./Button.module.css";
import { Popover } from "./Popover";

export interface ButtonProps<T extends ElementType = "button"> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "text";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  loading?: boolean;
  disabled?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  onClick?: () => void;
  as?: T;
  children?: ReactNode;
  className?: string;
}

export const Button = <T extends ElementType = "button">({
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled = false,
  iconLeft,
  iconRight,
  onClick,
  as: Tag = "button" as T,
  children,
  className = "",
  ...rest
}: ButtonProps<T> &
  Omit<ComponentPropsWithoutRef<T>, keyof ButtonProps<T>>) => {
  const isDisabled = disabled || loading;

  const btnClass = [
    styles.btn,
    styles[variant],
    styles[size],
    fullWidth ? styles.fullWidth : "",
    loading ? styles.loading : "",
    isDisabled ? styles.btnDisabled : "",
    !children ? styles.iconOnly : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  // Build props object with conditional attributes
  const { children: _childrenFromRest, ...restProps } = rest;

  const elementProps = {
    ...(Tag === "button" ? { type: "button" as const } : {}),
    className: btnClass,
    onClick,
    ...restProps,
    ...(Tag === "button"
      ? { disabled: isDisabled }
      : { "aria-disabled": isDisabled }),
  };

  return (
    <Tag {...(elementProps as any)}>
      {loading && (
        <span className={styles.spinnerWrapper} aria-hidden="true">
          <span className={styles.spinner} />
          {children && <span>Memuat...</span>}
        </span>
      )}
      <span className={loading ? styles.loadingContent : undefined}>
        {iconLeft && <span aria-hidden="true">{iconLeft}</span>}
        {children}
        {iconRight && <span aria-hidden="true">{iconRight}</span>}
      </span>
    </Tag>
  );
};

/* ════════════════════════════════════════════════════════════
   SplitButton (tidak berubah, hanya untuk kelengkapan)
   ════════════════════════════════════════════════════════════ */
export interface SplitButtonOption {
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
  as?: ElementType;
  href?: string;
  to?: string;
}

export interface SplitButtonProps {
  label: ReactNode;
  icon?: ReactNode;
  onClick: () => void;
  options?: SplitButtonOption[];
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  disabled?: boolean;
  loading?: boolean;
}

export const SplitButton = ({
  label,
  icon,
  onClick,
  options = [],
  variant = "primary",
  size = "md",
  fullWidth = false,
  disabled = false,
  loading = false,
}: SplitButtonProps) => {
  const [open, setOpen] = useState(false);

  // tidak perlu useEffect untuk outside click karena Popover menanganinya

  const needDarkDivider = variant === "ghost" || variant === "outline";

  return (
    <div
      className={`${styles.splitWrapper} ${fullWidth ? styles.fullWidth : ""}`}
    >
      {/* Main action button */}
      <Button
        variant={variant}
        size={size}
        fullWidth={fullWidth}
        disabled={disabled}
        loading={loading}
        onClick={onClick}
        className={`${styles.splitMain} ${needDarkDivider ? styles.splitDividerDark : ""}`}
      >
        {icon && <span aria-hidden="true">{icon}</span>} 
        {label} 
      </Button>

      {/* Popover dengan trigger tombol chevron */}
      <Popover
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button
            variant={variant}
            size={size}
            disabled={disabled || loading}
            className={styles.splitChevron}
            aria-haspopup="true"
            aria-expanded={open}
            aria-label="Tampilkan opsi lain"
          >
            <ChevronDown
              size={14}
              style={{
                transform: open ? "rotate(180deg)" : "rotate(0)",
                transition: `transform var(--duration-fast) var(--ease-default)`,
              }}
            />
          </Button>
        }
        position="bottomEnd"
        showClose={false}
      >
        {options.length > 0 && (
          <div className={styles.splitDropdownInner}>
            {options.map((opt, i) => {
              const Tag = opt.as ?? "button";
              const props =
                Tag === "button"
                  ? {
                      type: "button" as const,
                      onClick: () => {
                        opt.onClick?.();
                        setOpen(false);
                      },
                      disabled: opt.disabled || opt.loading,
                      "aria-busy": opt.loading,
                    }
                  : {
                      href: opt.href,
                      to: opt.to,
                      onClick: () => setOpen(false),
                      
                    };

              return (
                <Tag
                  key={i}
                  className={styles.splitDropdownItem}
                  role="menuitem"
                  {...props}
                >
                  {opt.icon && <span aria-hidden="true">{opt.icon}</span>}
                  {opt.label}
                </Tag>
              );
            })}
          </div>
        )}
      </Popover>
    </div>
  );
};

export default Button;
