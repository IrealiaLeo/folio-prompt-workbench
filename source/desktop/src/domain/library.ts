import type { LibraryPrompt, PromptFolder } from "./models";
import { makeReusableInsertion } from "./markdown";

export interface LibraryFolderGroup {
  folder: PromptFolder;
  prompts: LibraryPrompt[];
}

export interface LibraryListModel {
  folderGroups: LibraryFolderGroup[];
  ungroupedPrompts: LibraryPrompt[];
}

export function promptMatchesLibraryFilters(
  prompt: LibraryPrompt,
  query: string,
  selectedTags: string[],
): boolean {
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  const searchable = `${prompt.title} ${prompt.content} ${prompt.tags.join(" ")} ${prompt.tags.map((tag) => `#${tag}`).join(" ")}`
    .toLocaleLowerCase("zh-CN");
  const matchesQuery = !normalizedQuery || searchable.includes(normalizedQuery);
  const matchesAnyTag = selectedTags.length === 0 || selectedTags.some((tag) => prompt.tags.includes(tag));
  return matchesQuery && matchesAnyTag;
}

export function folderMatchesLibraryQuery(folder: PromptFolder, query: string): boolean {
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  return Boolean(normalizedQuery) && folder.name.toLocaleLowerCase("zh-CN").includes(normalizedQuery);
}

export function groupLibraryResults(
  folders: PromptFolder[],
  prompts: LibraryPrompt[],
  query: string,
  selectedTags: string[],
): LibraryFolderGroup[] {
  return buildLibraryListModel(folders, prompts, query, selectedTags).folderGroups;
}

export function buildLibraryListModel(
  folders: PromptFolder[],
  prompts: LibraryPrompt[],
  query: string,
  selectedTags: string[],
): LibraryListModel {
  const matchingPrompts = prompts.filter((prompt) => promptMatchesLibraryFilters(prompt, query, selectedTags));
  const hasActiveFilter = Boolean(query.trim()) || selectedTags.length > 0;
  const folderIds = new Set(folders.map((folder) => folder.id));
  const folderGroups = folders.flatMap((folder) => {
    const folderPrompts = matchingPrompts.filter((prompt) => prompt.folderId === folder.id);
    return !hasActiveFilter || folderPrompts.length > 0 || folderMatchesLibraryQuery(folder, query)
      ? [{ folder, prompts: folderPrompts }]
      : [];
  });
  const ungroupedPrompts = matchingPrompts.filter((prompt) => !folderIds.has(prompt.folderId));
  return { folderGroups, ungroupedPrompts };
}

export function libraryPromptInsertion(prompt: LibraryPrompt): string {
  return makeReusableInsertion(prompt.title, prompt.content);
}
