"use client";

import { useState, type FormEvent } from "react";
import { Star, X } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import type { Booking } from "@/lib/types";

export function ReviewModal({
  booking,
  onClose,
  onSubmitted,
}: {
  booking: Booking;
  onClose: () => void;
  onSubmitted: (review: { id: number; rating: number }) => void;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest<{ review: { id: number; rating: number } }>("/api/reviews", {
        method: "POST",
        body: JSON.stringify({ bookingCode: booking.bookingCode, rating, comment }),
      });
      onSubmitted(result.review);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Ulasan belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="proof-modal-backdrop" onClick={saving ? undefined : onClose} role="presentation">
      <section
        aria-labelledby="review-modal-title"
        aria-modal="true"
        className="review-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="proof-modal-heading">
          <div>
            <span className="eyebrow">Bagikan pengalaman Anda</span>
            <h2 id="review-modal-title">Ulas {booking.hotelName}</h2>
          </div>
          <button aria-label="Tutup form ulasan" className="icon-button" disabled={saving} onClick={onClose} type="button">
            <X size={18} />
          </button>
        </div>
        <form className="review-form" onSubmit={(event) => void submitReview(event)}>
          <div aria-label={`Rating ${rating} dari 5`} className="review-rating-input">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                aria-label={`${value} bintang`}
                aria-pressed={rating === value}
                className={value <= rating ? "selected" : ""}
                key={value}
                onClick={() => setRating(value)}
                type="button"
              >
                <Star fill={value <= rating ? "currentColor" : "none"} size={25} />
              </button>
            ))}
          </div>
          <label className="form-field">
            <span>Ceritakan pengalaman menginap Anda</span>
            <textarea
              maxLength={2000}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Apa yang paling berkesan dari kunjungan Anda?"
              required
              rows={5}
              value={comment}
            />
            <small>{comment.length}/2000 karakter</small>
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="button" disabled={saving || !comment.trim()} type="submit">
            {saving ? "Menyimpan ulasan..." : "Kirim ulasan"}
          </button>
        </form>
      </section>
    </div>
  );
}
