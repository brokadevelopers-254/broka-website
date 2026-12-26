"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Search } from "lucide-react";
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

  return (
    <ModalShell open={open} onClose={onClose} label={title} variant="sheet" testId="list-picker-modal">
      <div className="sl-sheet-handle" aria-hidden="true" />
      <div className="sl-sheet-head">
        <h2 className="sl-sheet-title">{title}</h2>
        <span className="sl-sheet-count" data-testid="picker-count">{shown.length}</span>
      </div>
      {options.length > 8 && (
        <div className="sl-sheet-search-wrap">
          <div className="sl-sheet-search">
            <Search size={18} aria-hidden="true" className="sl-sheet-search-icon" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              aria-label={`Search ${title}`}
              className="sl-sheet-search-input"
            />
          </div>
        </div>
      )}
      <div className="sl-sheet-list" role="listbox" aria-label={title}>
        {shown.length === 0 ? (
          <div className="sl-sheet-empty">No matches</div>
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
                <span>{o}</span>
                {isSelected && <CheckCircle2 size={20} color="#A78BFA" aria-hidden="true" />}
              </button>
            );
          })
        )}
      </div>
    </ModalShell>
  );
}
