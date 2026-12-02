import type { PromptFolder } from "./models";

export const FOLDER_NAME_MAX_LENGTH = 12;

export interface FolderNameResult {
  valid: boolean;
  name: string;
  reason?: "too-long" | "invalid-character";
}

const CONTROL_CHARACTER = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;
const SURROGATE_CHARACTER = /[\uD800-\uDFFF]/u;
const EMOJI_CHARACTER = /\p{Extended_Pictographic}/u;

/**
 * Folder names are deliberately permissive for normal Chinese/Latin text and
 * punctuation, while rejecting invisible controls, line separators, and
 * emoji that make the compact folder list hard to scan.
 */
export function validateFolderName(input: string): FolderNameResult {
  const trimmed = input.trim();
  if (!trimmed) return { valid: true, name: "未命名" };
  if (Array.from(trimmed).length > FOLDER_NAME_MAX_LENGTH) {
    return { valid: false, name: trimmed, reason: "too-long" };
  }
  if ([...trimmed].some((character) => (
    CONTROL_CHARACTER.test(character)
    || SURROGATE_CHARACTER.test(character)
    || EMOJI_CHARACTER.test(character)
  ))) {
    return { valid: false, name: trimmed, reason: "invalid-character" };
  }
  return { valid: true, name: trimmed };
}

export function uniqueFolderName(
  candidate: string,
  folders: PromptFolder[],
  excludeId?: string | null,
): string {
  const used = new Set(
    folders
      .filter((folder) => folder.id !== excludeId)
      .map((folder) => folder.name),
  );
  if (!used.has(candidate)) return candidate;
  let suffix = 1;
  while (used.has(`${candidate}（${suffix}）`)) suffix += 1;
  return `${candidate}（${suffix}）`;
}
