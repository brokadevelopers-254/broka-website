"use client";

import { useCallback, useMemo, useState } from "react";
import { Check, MapPin, Search, X } from "lucide-react";
import { ModalShell } from "./SellPrimitives";

/** Port of lib/widgets/list_picker.dart's _SearchList bottom sheet. */
export function ListPickerModal({
  open,
  title,
  options,
  selected,
  onPick,
  onClose,
}: {
  open: boolean;
  title: string;
  options: string[];
  selected?: string | null;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => (q.length === 0 ? options : options.filter((o) => o.toLowerCase().includes(q))),
    [options, q],
  );

  // Bring the already-chosen county/area into view when the sheet opens. The
  // sheet is portalled after mount, so this runs on the list's ref callback
  // rather than in an effect that would fire before the list exists.
  const scrollSelectedIntoView = useCallback((list: HTMLDivElement | null) => {
    if (!list) return;
    const active = list.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!active) return;
    list.scrollTop = Math.max(0, active.offsetTop - list.clientHeight / 2 + active.clientHeight / 2);
  }, []);

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      label={title}
      variant="sheet"
      testId="list-picker-modal"
      panelClassName="sl-picker-sheet"
    >
      <div className="sl-sheet-handle" aria-hidden="true" />
      <div className="sl-sheet-head">
        <div className="sl-sheet-heading">
          <span className="sl-sheet-heading-icon" aria-hidden="true">
            <MapPin size={19} />
          </span>
          <div className="sl-sheet-heading-copy">
            <span className="sl-sheet-kicker">SELECT ONE</span>
            <h2 className="sl-sheet-title">{title}</h2>
          </div>
        </div>
        <div className="sl-sheet-head-tools">
          <span className="sl-sheet-count" data-testid="picker-count" aria-label={`${shown.length} options`}>
            {shown.length}
          </span>
          <button type="button" className="sl-sheet-close" aria-label="Close" title="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      {options.length > 8 && (
        <div className="sl-sheet-search-wrap">
          <div className="sl-sheet-search">
            <Search size={18} aria-hidden="true" className="sl-sheet-search-icon" />
            <input
              type="search"
              data-autofocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              aria-label={`Search ${title}`}
              className="sl-sheet-search-input"
            />
            {query && (
              <button
                type="button"
                className="sl-sheet-search-clear"
                aria-label="Clear search"
                title="Clear search"
                onClick={() => setQuery("")}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
      <div className="sl-sheet-list" role="listbox" aria-label={title} ref={scrollSelectedIntoView}>
        {shown.length === 0 ? (
          <div className="sl-sheet-empty">
            <span className="sl-sheet-empty-icon" aria-hidden="true">
              <Search size={20} />
            </span>
            <span>No matches</span>
          </div>
        ) : (
          shown.map((o) => {
            const isSelected = o === selected;
            return (
              <button
                key={o}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`sl-sheet-option${isSelected ? " sl-sheet-option-selected" : ""}`}
                onClick={() => {
                  setQuery("");
                  onPick(o);
                }}
              >
                <span className="sl-sheet-option-label">{o}</span>
                {isSelected && (
                  <span className="sl-sheet-option-check" aria-hidden="true">
                    <Check size={14} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </ModalShell>
  );
}
