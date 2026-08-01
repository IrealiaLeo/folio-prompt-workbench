interface EscapeEvent {
  key: string;
  preventDefault(): void;
  stopPropagation(): void;
}

interface ClosableDialog {
  open: boolean;
  close(): void;
}

export function closeLibraryOnEscape(event: EscapeEvent, dialog: ClosableDialog): boolean {
  if (event.key !== "Escape" || !dialog.open) return false;
  event.preventDefault();
  event.stopPropagation();
  dialog.close();
  return true;
}
