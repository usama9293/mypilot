"use client";

import { useEffect, useState } from "react";
import {
  calculateInclusiveDaySpan,
  CSV_EXPORT_MAX_DAYS,
} from "@/lib/finance/csv";
import {
  type FinanceAccountRow,
  TRANSACTION_TYPE_LABELS,
  TRANSACTION_TYPES,
} from "@/lib/validations/finance";

type CsvExportDialogProps = {
  accounts: FinanceAccountRow[];
  defaultStartIso: string;
  defaultEndIso: string;
  onClose: () => void;
};

export function CsvExportDialog({
  accounts,
  defaultStartIso,
  defaultEndIso,
  onClose,
}: CsvExportDialogProps) {
  const [startDate, setStartDate] = useState(defaultStartIso);
  const [endDate, setEndDate] = useState(defaultEndIso);
  const [accountId, setAccountId] = useState("");
  const [type, setType] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isExporting) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExporting, onClose]);

  const daySpan = calculateInclusiveDaySpan(startDate, endDate);

  async function handleExport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (daySpan === null || daySpan < 1) {
      setError("End date must be on or after the start date.");
      return;
    }

    if (daySpan > CSV_EXPORT_MAX_DAYS) {
      setError(
        `Selected range is ${daySpan} days. Maximum allowed range is ${CSV_EXPORT_MAX_DAYS} days (inclusive).`
      );
      return;
    }

    const params = new URLSearchParams();
    params.set("start", startDate);
    params.set("end", endDate);
    if (accountId) params.set("account", accountId);
    if (type) params.set("type", type);

    setIsExporting(true);
    try {
      const response = await fetch(`/api/finance/export?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        let message = "Unable to export transactions. Please try again.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          // Ignore non-JSON error body
        }
        setError(message);
        return;
      }

      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = `mypilot-finance-${startDate}_to_${endDate}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);

      setSuccessMessage(
        `Exported CSV for ${startDate} to ${endDate} (${daySpan} ${daySpan === 1 ? "day" : "days"}).`
      );
    } catch {
      setError("Network error while downloading CSV. Please try again.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-export-title"
      className="fin-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isExporting) {
          onClose();
        }
      }}
    >
      <div className="fin-modal-panel">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="csv-export-title"
              className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
            >
              Export transactions CSV
            </h2>
            <p className="mt-1 text-[14px] text-[#A7B0BC]">
              Download exact currency-formatted transactions for an inclusive
              date range (up to 366 days and 10,000 rows).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Close dialog"
            className="fin-icon-btn"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleExport} noValidate className="mt-6 space-y-4">
          {error ? (
            <div role="alert" className="fin-alert fin-alert-error">
              <span>{error}</span>
            </div>
          ) : null}

          {successMessage ? (
            <div role="status" className="fin-alert fin-alert-success">
              <span>{successMessage}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="export-start" className="fin-field-label">
                Start date (inclusive) <span className="text-[#F87171]">*</span>
              </label>
              <input
                id="export-start"
                type="date"
                required
                value={startDate}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  setError(null);
                }}
                disabled={isExporting}
                className="fin-control"
              />
            </div>

            <div>
              <label htmlFor="export-end" className="fin-field-label">
                End date (inclusive) <span className="text-[#F87171]">*</span>
              </label>
              <input
                id="export-end"
                type="date"
                required
                value={endDate}
                onChange={(event) => {
                  setEndDate(event.target.value);
                  setError(null);
                }}
                disabled={isExporting}
                className="fin-control"
              />
            </div>
          </div>

          <p className="text-[12px] text-[#A7B0BC]">
            {daySpan !== null && daySpan >= 1
              ? `Selected span: ${daySpan} ${daySpan === 1 ? "day" : "days"} (max ${CSV_EXPORT_MAX_DAYS} days).`
              : "Choose a valid inclusive start and end date."}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="export-account" className="fin-field-label">
                Account (optional)
              </label>
              <select
                id="export-account"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
                disabled={isExporting}
                className="fin-control"
              >
                <option value="">All accounts (active &amp; archived)</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} ({account.currency})
                    {account.archived_at ? " · Archived" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="export-type" className="fin-field-label">
                Transaction type (optional)
              </label>
              <select
                id="export-type"
                value={type}
                onChange={(event) => setType(event.target.value)}
                disabled={isExporting}
                className="fin-control"
              >
                <option value="">Income &amp; Expenses</option>
                {TRANSACTION_TYPES.map((txType) => (
                  <option key={txType} value={txType}>
                    {TRANSACTION_TYPE_LABELS[txType]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              className="fin-btn fin-btn-secondary"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isExporting}
              className="fin-btn fin-btn-primary"
            >
              {isExporting ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                  />
                  Exporting…
                </>
              ) : (
                "Download CSV"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
