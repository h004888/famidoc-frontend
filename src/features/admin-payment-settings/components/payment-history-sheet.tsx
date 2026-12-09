"use client";
import { useCallback, useEffect, useState } from "react";
import { Clock, History } from "lucide-react";
import {
  paymentSettingsApi,
  type PaymentEnvironment,
  type PaymentSettingsHistoryItem,
} from "@/lib/api/payment-settings.api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function formatLocalDateTime(iso: string): string {
  return new Date(iso).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PaymentHistorySheet({
  open,
  environment,
  onOpenChange,
}: {
  open: boolean;
  environment: PaymentEnvironment;
  onOpenChange: (open: boolean) => void;
}) {
  const [items, setItems] = useState<PaymentSettingsHistoryItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError("");
    setLoadMoreError("");
    try {
      const page = await paymentSettingsApi.getHistory(environment, undefined, 20);
      setItems(page.items);
      setHasMore(page.hasMore);
      setNextCursor(page.nextCursor);
    } catch {
      setError("Không tải được lịch sử cập nhật.");
    } finally {
      setLoading(false);
    }
  }, [environment]);

  useEffect(() => {
    if (!open) return;
    void loadInitial();
  }, [open, loadInitial]);

  async function loadMore() {
    if (!hasMore || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError("");
    try {
      const page = await paymentSettingsApi.getHistory(environment, nextCursor, 20);
      setItems((prev) => [...prev, ...page.items]);
      setHasMore(page.hasMore);
      setNextCursor(page.nextCursor);
    } catch {
      setLoadMoreError("Không tải thêm được lịch sử. Vui lòng thử lại.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[82dvh] flex-col gap-0 overflow-hidden bg-white p-0 sm:max-w-lg">
        <DialogHeader className="border-b border-slate-200 px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <History className="size-4 text-primary" aria-hidden="true" />
            Lịch sử cập nhật gần nhất
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-600">
            Môi trường:{" "}
            <span className="font-semibold text-slate-900">
              {environment === "LIVE" ? "THẬT (LIVE)" : "THỬ (TEST)"}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-4">
          {loading ? (
            <div role="status" className="space-y-3">
              <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
            </div>
          ) : error ? (
            <div
              role="alert"
              className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
            >
              <p>{error}</p>
              <Button variant="outline" size="sm" onClick={() => void loadInitial()}>
                Thử lại
              </Button>
            </div>
          ) : items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              Chưa có lịch sử cập nhật cho môi trường này.
            </p>
          ) : (
            <ol className="space-y-2.5">
              {items.map((item, idx) => (
                <li
                  key={item.id}
                  className={`rounded-lg border p-3.5 text-sm ${
                    idx === 0
                      ? "border-blue-200 bg-blue-50/40"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium tabular-nums text-slate-900">
                      <Clock className="size-3.5 text-slate-400" aria-hidden="true" />
                      {formatLocalDateTime(item.createdAt)}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {item.actorEmail ?? "Hệ thống"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-700">{item.changeSummary}</p>
                </li>
              ))}
            </ol>
          )}

          {loadMoreError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              {loadMoreError}
            </div>
          )}

          {hasMore && !loading && !error && (
            <Button
              type="button"
              variant="outline"
              className="min-h-10 w-full"
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              {loadingMore ? "Đang tải thêm…" : "Tải thêm"}
            </Button>
          )}
        </div>

        <DialogFooter className="border-t border-slate-200 bg-slate-50 px-6 py-3">
          <Button
            type="button"
            variant="outline"
            className="min-h-10"
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
