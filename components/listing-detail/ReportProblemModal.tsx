"use client";

import { useState } from "react";
import { CheckCircle2, Flag, Send } from "lucide-react";
import { listingFetch } from "@/lib/listing-detail/client";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_SEVERITIES,
  FEEDBACK_SEVERITY_HINTS,
  feedbackReference,
  feedbackSeverityLabel,
  formattedPrice,
} from "@/lib/listing-detail/logic";
import type { DetailListing } from "@/lib/listing-detail/types";
import { ModalShell } from "./ModalShell";

export function ReportProblemModal({
  listing,
  onClose,
}: {
  listing: DetailListing;
  onClose: () => void;
}) {
  const [category, setCategory] = useState("listing");
  const [severity, setSeverity] = useState("normal");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentRef, setSentRef] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const s = subject.trim();
    const d = details.trim();
    if (!s || !d) {
      setError("Add a subject and a few details first.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await listingFetch<{ id?: string }>("feedback", {
        method: "POST",
        body: {
          kind: "complaint",
          category,
          severity,
          subject: s,
          body: d,
          related_listing_id: listing.id,
          related_user_id: listing.seller_id ?? null,
        },
      });
      const id = typeof res?.id === "string" && res.id ? res.id : listing.id;
      setSentRef(feedbackReference(id));
    } catch (err) {
      setError((err as Error).message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalShell titleId="ld-report-title" onClose={onClose} testId="report-problem-modal" closeOnBackdrop={!submitting}>
      {sentRef ? (
        <div className="ld-report-success" data-testid="report-success">
          <CheckCircle2 size={44} color="#10B981" aria-hidden="true" />
          <h2 id="ld-report-title">Complaint received</h2>
          <p className="ld-report-ref">{sentRef}</p>
          <p>Our team will review your report. Quote this reference if you follow up with BROKA support.</p>
          <button type="button" className="ld-primary-btn" onClick={onClose} data-autofocus>
            Done
          </button>
        </div>
      ) : (
        <form className="ld-modal-body" onSubmit={submit} noValidate>
          <div className="ld-modal-title-row">
            <Flag size={19} color="#A78BFA" aria-hidden="true" />
            <h2 id="ld-report-title">Report a problem</h2>
          </div>
          <div className="ld-report-context" data-testid="report-context">
            <span className="ld-report-context-tag">Listing</span>
            <span className="ld-report-context-text">{listing.name} · {formattedPrice(listing)}</span>
          </div>

          <div className="ld-field">
            <label htmlFor="ld-report-category">Category</label>
            <select
              id="ld-report-category"
              className="ld-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {Object.entries(FEEDBACK_CATEGORIES).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>

          <div className="ld-field">
            <span className="ld-label" id="ld-urgency-label">How urgent is it?</span>
            <div className="ld-severity-chips" role="group" aria-labelledby="ld-urgency-label">
              {FEEDBACK_SEVERITIES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`ld-severity-chip${severity === s ? " active" : ""}`}
                  aria-pressed={severity === s}
                  onClick={() => setSeverity(s)}
                >
                  {feedbackSeverityLabel(s)}
                </button>
              ))}
            </div>
            <p className="ld-field-hint" data-testid="severity-hint">{FEEDBACK_SEVERITY_HINTS[severity]}</p>
          </div>

          <div className="ld-field">
            <label htmlFor="ld-report-subject">Subject</label>
            <input
              id="ld-report-subject"
              className="ld-input"
              type="text"
              maxLength={160}
              placeholder="Short summary"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div className="ld-field">
            <label htmlFor="ld-report-body">Details</label>
            <textarea
              id="ld-report-body"
              className="ld-textarea"
              rows={4}
              maxLength={5000}
              placeholder="What happened, when, and who was involved"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </div>

          {error && <p className="ld-form-error" role="alert">{error}</p>}

          <button type="submit" className="ld-primary-btn ld-report-submit" disabled={submitting}>
            <Send size={16} aria-hidden="true" />
            {submitting ? "Sending..." : "File complaint"}
          </button>
        </form>
      )}
    </ModalShell>
  );
}
