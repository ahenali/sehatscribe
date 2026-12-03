"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/* ----------------------------- Buttons ----------------------------- */

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand text-on-brand hover:brightness-[0.93] dark:hover:brightness-110",
  secondary: "bg-sunken text-ink hover:brightness-[0.97] dark:hover:brightness-125",
  outline: "border border-line-strong bg-surface text-ink hover:bg-sunken",
  ghost: "text-brand-ink hover:bg-brand-tint",
  danger: "text-alert-ink hover:bg-alert-tint",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-11 px-4 text-[15px]",
  md: "h-12 px-5 text-[16px]",
  lg: "h-14 px-6 text-[17px]",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      type={type}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-[14px] font-semibold transition-[background-color,color,filter,transform] duration-150 active:scale-[0.985] disabled:pointer-events-none disabled:bg-sunken disabled:text-ink-soft",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className
      )}
      {...props}
    />
  );
}

/* ------------------------- Segmented control ------------------------ */

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-full bg-sunken p-1"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cx(
              "h-9 rounded-full px-4 text-[14px] font-semibold transition-colors",
              active
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.1)]"
                : "text-ink-soft hover:text-ink"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ Switch ------------------------------ */

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cx(
        "relative h-8 w-14 shrink-0 rounded-full transition-colors",
        checked ? "bg-brand" : "bg-line-strong"
      )}
    >
      <span
        className={cx(
          "absolute left-1 top-1 size-6 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)] transition-transform duration-200",
          checked && "translate-x-6"
        )}
      />
    </button>
  );
}

/* ------------------------------ Notice ------------------------------ */

const NOTICE_TONES = {
  alert: "bg-alert-tint text-alert-ink",
  caution: "bg-caution-tint text-caution-ink",
  info: "bg-brand-tint text-brand-ink",
} as const;

export function Notice({
  tone = "alert",
  title,
  children,
  role,
  className,
}: {
  tone?: keyof typeof NOTICE_TONES;
  title?: string;
  children?: React.ReactNode;
  role?: "alert" | "status";
  className?: string;
}) {
  const Icon = tone === "info" ? Info : AlertTriangle;
  return (
    <div
      role={role}
      className={cx("flex gap-3 rounded-2xl p-4", NOTICE_TONES[tone], className)}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        {title && <p className="text-[16px] font-semibold leading-snug">{title}</p>}
        {children && <div className="text-[15px] leading-snug">{children}</div>}
      </div>
    </div>
  );
}

/* -------------------------------- Tag -------------------------------- */

const TAG_TONES = {
  neutral: "bg-sunken text-ink-soft",
  brand: "bg-brand-tint text-brand-ink",
  caution: "bg-caution-tint text-caution-ink",
  alert: "bg-alert-tint text-alert-ink",
} as const;

export function Tag({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof TAG_TONES;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[13px] font-semibold",
        TAG_TONES[tone]
      )}
    >
      {children}
    </span>
  );
}

/* ---------------------------- Page title ---------------------------- */

export function PageTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-4 pb-6 pt-3">
      <div className="min-w-0">
        <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.03em]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 max-w-[36ch] text-[16px] leading-snug text-ink-soft">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0 pt-1">{action}</div>}
    </header>
  );
}

/* ------------------------------ Forms ------------------------------- */

export const inputClass =
  "w-full h-12 px-4 rounded-[14px] bg-sunken border border-transparent text-[16px] text-ink placeholder:text-ink-faint transition-colors focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20";

export function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-[14px] font-medium text-ink-soft"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

/* ------------------------- Confidence status ------------------------ */

export function ConfidenceStatus({
  confidence,
  userConfirmed,
  onConfirm,
}: {
  confidence: "high" | "medium" | "low";
  userConfirmed?: boolean;
  onConfirm: () => void;
}) {
  if (confidence === "high") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-brand-ink">
        <CheckCircle2 className="size-4" aria-hidden="true" />
        {userConfirmed ? "Confirmed" : "Verified"}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onConfirm}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-caution-tint px-3.5 text-[14px] font-semibold text-caution-ink"
    >
      <AlertTriangle className="size-4" aria-hidden="true" />
      Check and confirm
    </button>
  );
}

/* ------------------------- Shared constants ------------------------- */

export function lcFirst(s: string) {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}
