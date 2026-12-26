"use client";

// Write-a-review dialog for the standalone user profile page, matching the
// Flutter review form's labels, star choices, validation and 500 code-point
// comment limit (lib/features/reviews + screens/review_screen.dart).
import { Loader2, Star } from "lucide-react";
import { useState } from "react";
import { ModalShell } from "@/components/listing-detail/ModalShell";
import { profileFetch } from "@/lib/user-profile/client";
import {
  MAX_REVIEW_COMMENT,
  RATING_EMOJIS,
  RATING_LABELS,
  reviewStatusLine,
  type ReviewableItem,
} from "@/lib/user-profile/logic";

export function ReviewModal({
  sellerName,
  pendingDeals,
  onClose,
  onSubmitted,
}: {
  sellerName: string;
  pendingDeals: ReviewableItem[];
  onClose: () => void;
  onSubmitted: () => Promise<void>;
}) {
  const [dealId, setDealId] = useState<string>(
    pendingDeals.length === 1 ? pendingDeals[0]!.dealId : "",
  );
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const commentLength = Array.from(comment).length;
  const commentOver = commentLength > MAX_REVIEW_COMMENT;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!dealId) {
      setError("Please select a deal first.");
      return;
    }
    if (!rating) {
      setError("Please select a star rating before submitting.");
      return;
    }
    if (commentLength > MAX_REVIEW_COMMENT) {
      setError(
        `Your comment is ${commentLength} characters. The limit is ${MAX_REVIEW_COMMENT} - please shorten it.`,
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await profileFetch("reviews", {
        method: "POST",
        body: { deal_id: dealId, rating, comment: comment.trim() },
      });
      setSubmitted(true);
      setSubmitting(false);
      try {
        await onSubmitted();
      } catch {
        // Parent's reviews section carries its own refresh error + retry state.
      }
    } catch (err) {
      setError((err as Error).message || "Could not submit your review right now. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <ModalShell
      titleId="up-review-modal-title"
      onClose={() => {
        if (!submitting) onClose();
      }}
      testId="review-modal"
      className="up-review-sheet"
      closeOnBackdrop={!submitting}
    >
      {submitted ? (
        <div className="up-review-success" data-testid="review-success">
          <h2 id="up-review-modal-title">Review Submitted! 🌟</h2>
          <p>Thank you for sharing your experience. Your review is now public on {sellerName}&apos;s profile.</p>
          <button type="button" className="ld-primary-btn" onClick={onClose} data-testid="review-done">
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} noValidate>
          <h2 id="up-review-modal-title" className="up-review-heading">Rate {sellerName}</h2>
          <p className="up-review-sub">Share how your experience with this seller went.</p>

          {pendingDeals.length === 1 ? (
            <div className="up-review-picked-deal" data-testid="review-picked-deal">
              <strong>{pendingDeals[0]!.listingName}</strong>
              {pendingDeals[0]!.shopName && <span>{pendingDeals[0]!.shopName}</span>}
              <small>{reviewStatusLine(pendingDeals[0]!)}</small>
            </div>
          ) : (
            <div className="ld-field">
              <label htmlFor="up-review-deal">Which deal or chat would you like to review?</label>
              <select
                id="up-review-deal"
                className="ld-select"
                value={dealId}
                onChange={(e) => {
                  setDealId(e.target.value);
                  setError(null);
                }}
                data-testid="review-deal-select"
              >
                <option value="">Choose one</option>
                {pendingDeals.map((d) => (
                  <option key={d.dealId} value={d.dealId}>
                    {d.listingName}
                    {d.shopName ? ` · ${d.shopName}` : ""} ({d.statusLabel})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="up-rating-box">
            <p className="up-rating-prompt" id="up-rating-prompt">How was your experience?</p>
            <div className="up-rating-emoji" aria-hidden="true">
              {rating > 0 ? RATING_EMOJIS[rating] : "⭐"}
            </div>
            <div className="up-stars-input" role="radiogroup" aria-labelledby="up-rating-prompt">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} star${star === 1 ? "" : "s"}`}
                  className={`up-star-btn ${star <= rating ? "active" : ""}`}
                  onClick={() => {
                    setRating(star);
                    setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                      e.preventDefault();
                      setRating((r) => Math.min(5, (r || star) + 1));
                    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                      e.preventDefault();
                      setRating((r) => Math.max(1, (r || star) - 1));
                    }
                  }}
                >
                  <Star size={star <= rating ? 34 : 30} fill={star <= rating ? "currentColor" : "none"} aria-hidden="true" />
                </button>
              ))}
            </div>
            {rating > 0 && <p className="up-rating-label" aria-live="polite">{RATING_LABELS[rating]}</p>}
          </div>

          <div className="ld-field">
            <label htmlFor="up-review-comment">Add a comment (optional)</label>
            <p className="ld-field-hint" style={{ marginBottom: 8 }}>Help other buyers know what to expect.</p>
            <textarea
              id="up-review-comment"
              className="ld-textarea"
              rows={4}
              value={comment}
              placeholder="e.g. Item was exactly as described, very quick to respond. Would buy again!"
              aria-invalid={commentOver}
              onChange={(e) => {
                setComment(e.target.value);
                setError(null);
              }}
              data-testid="review-comment"
            />
            <p className={`up-comment-counter ${commentOver ? "over" : ""}`} data-testid="review-comment-count">
              {commentLength}/{MAX_REVIEW_COMMENT}
            </p>
          </div>

          {error && (
            <p className="ld-form-error" role="alert" data-testid="review-error">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="ld-primary-btn up-review-submit"
            disabled={submitting || pendingDeals.length === 0}
            data-testid="submit-review"
          >
            {submitting ? (
              <>
                <Loader2 size={16} className="msg-spin" aria-hidden="true" /> Submitting…
              </>
            ) : (
              "Submit Review"
            )}
          </button>
          <p className="up-review-foot">Your review is public and helps the BROKA community.</p>
        </form>
      )}
    </ModalShell>
  );
}
