import type { LibraryPrompt, PromptFolder } from "./models";
import { makeReusableInsertion } from "./markdown";

export interface LibraryFolderGroup {
  folder: PromptFolder;
  prompts: LibraryPrompt[];
  folderMatched: boolean;
  promptMatched: boolean;
  collapsedByDefault: boolean;
}

export interface LibraryListModel {
  folderGroups: LibraryFolderGroup[];
  ungroupedPrompts: LibraryPrompt[];
}

/** Keeps the system inbox at the bottom while preserving user-folder order. */
export function orderFoldersForLibrary(folders: readonly PromptFolder[]): PromptFolder[] {
  return [...folders].sort((left, right) => {
    const leftIsInbox = left.id === "folder-inbox";
    const rightIsInbox = right.id === "folder-inbox";
    return Number(leftIsInbox) - Number(rightIsInbox);
  });
}

export function promptMatchesLibraryFilters(
  prompt: LibraryPrompt,
  query: string,
): boolean {
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  const searchable = `${prompt.title} ${prompt.content}`
    .toLocaleLowerCase("zh-CN");
  return !normalizedQuery || searchable.includes(normalizedQuery);
}

export function folderMatchesLibraryQuery(folder: PromptFolder, query: string): boolean {
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  return Boolean(normalizedQuery) && folder.name.toLocaleLowerCase("zh-CN").includes(normalizedQuery);
}

export function groupLibraryResults(
  folders: PromptFolder[],
  prompts: LibraryPrompt[],
  query: string,
): LibraryFolderGroup[] {
  return buildLibraryListModel(folders, prompts, query).folderGroups;
}

export function buildLibraryListModel(
  folders: PromptFolder[],
  prompts: LibraryPrompt[],
  query: string,
): LibraryListModel {
  const matchingPrompts = prompts.filter((prompt) => promptMatchesLibraryFilters(prompt, query));
  const hasActiveFilter = Boolean(query.trim());
  const folderIds = new Set(folders.map((folder) => folder.id));
  const folderGroups = folders.flatMap((folder) => {
    const folderMatched = folderMatchesLibraryQuery(folder, query);
    const promptMatches = matchingPrompts.filter((prompt) => prompt.folderId === folder.id);
    const allFolderPrompts = prompts.filter((prompt) => prompt.folderId === folder.id);
    const folderPrompts = folderMatched ? allFolderPrompts : promptMatches;
    const promptMatched = promptMatches.length > 0;
    return !hasActiveFilter || folderPrompts.length > 0 || folderMatched
      ? [{
        folder,
        prompts: folderPrompts,
        folderMatched,
        promptMatched,
        collapsedByDefault: hasActiveFilter && folderMatched && !promptMatched,
      }]
      : [];
  });
  const ungroupedPrompts = matchingPrompts.filter((prompt) => !folderIds.has(prompt.folderId));
  return { folderGroups, ungroupedPrompts };
}

export function libraryPromptInsertion(prompt: LibraryPrompt): string {
  return makeReusableInsertion(prompt.title, prompt.content);
}
