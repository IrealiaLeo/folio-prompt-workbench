interface OpenHistoryUseCase {
  isDraft: boolean;
  saveCurrent: () => Promise<boolean>;
  open: () => void;
}

export async function executeOpenHistory(input: OpenHistoryUseCase): Promise<boolean> {
  if (!input.isDraft || !(await input.saveCurrent())) return false;
  input.open();
  return true;
}

interface DeleteHistoryUseCase {
  confirmed: boolean;
  markDestructiveOperation: () => void;
  remove: () => Promise<void>;
}

export async function executeDeleteHistory(input: DeleteHistoryUseCase): Promise<boolean> {
  if (!input.confirmed) return false;
  input.markDestructiveOperation();
  await input.remove();
  return true;
}
