"use client";
export default function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = "Delete" }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: string; confirmLabel?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-[20px] shadow-card max-w-md w-full p-6">
        <h3 className="text-lg font-semibold text-roam-navy">{title}</h3>
        <p className="text-sm text-roam-muted mt-2">{body}</p>
        <div className="flex justify-end gap-2 mt-6">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="rounded-full px-5 py-2.5 text-sm font-medium bg-red-600 text-white hover:bg-red-700" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
