export interface ConfirmRequest {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}
interface Pending extends ConfirmRequest {
  resolve: (accepted: boolean) => void;
}
let pending: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function askConfirm(request: ConfirmRequest) {
  return new Promise<boolean>((resolve) => {
    if (pending) pending.resolve(false);
    pending = { ...request, resolve };
    emit();
  });
}
export function currentConfirm() {
  return pending;
}
export function subscribeConfirm(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function settleConfirm(accepted: boolean) {
  const current = pending;
  pending = null;
  emit();
  current?.resolve(accepted);
}
