import { useEffect, useRef } from "react";
export function confirmLeave() {
  return window.dispatchEvent(
    new Event("workbench:before-leave", { cancelable: true }),
  );
}
export function useLeaveGuard(dirty: boolean, message: string) {
  const current = useRef({ dirty, message });
  current.current = { dirty, message };
  useEffect(() => {
    const leave = (event: Event) => {
      if (current.current.dirty && !window.confirm(current.current.message))
        event.preventDefault();
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (current.current.dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("workbench:before-leave", leave);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("workbench:before-leave", leave);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
}
