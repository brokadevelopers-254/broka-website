"use client";

import { Check } from "lucide-react";

interface CategoryMultiSelectProps {
  options: readonly string[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
  label: string;
  /** "auth" uses the onboarding wizard's dark chips, "store" the seller wizard's. */
  variant?: "auth" | "store";
  testIdPrefix?: string;
}

/**
 * Toggleable category chips. Shared by the signup "What You Sell" step and
 * the seller-upgrade business setup so both let a trader pick every category
 * they sell in instead of a single dropdown value.
 */
export function CategoryMultiSelect({
  options,
  selected,
  onChange,
  label,
  variant = "auth",
  testIdPrefix = "biz-category",
}: CategoryMultiSelectProps) {
  const toggle = (name: string) => {
    const next = selected.includes(name)
      ? selected.filter((item) => item !== name)
      : [...selected, name];
    // Keep the canonical option order no matter what order they were tapped.
    onChange(options.filter((option) => next.includes(option)));
  };

  return (
    <div
      className={variant === "store" ? "ss-chip-wrap" : "auth-cat-chips"}
      role="group"
      aria-label={label}
      data-testid={`${testIdPrefix}-group`}
    >
      {options.map((name) => {
        const isSelected = selected.includes(name);
        const className =
          variant === "store"
            ? `ss-cat-chip${isSelected ? " ss-selected" : ""}`
            : `auth-cat-chip${isSelected ? " selected" : ""}`;
        return (
          <button
            key={name}
            type="button"
            aria-pressed={isSelected}
            data-testid={`${testIdPrefix}-${name}`}
            className={className}
            onClick={() => toggle(name)}
          >
            <span>{name}</span>
            {isSelected && <Check size={14} strokeWidth={3} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
