import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import composerSource from "../src/ui/composer-view.ts?raw";

const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

describe("Prompt library layout contract", () => {
  it("gives the library and search field more horizontal room with a subtle divider", () => {
    expect(styles).toMatch(/\.library-dialog\s*\{[^}]*width:\s*min\(620px,/s);
    expect(styles).toMatch(/\.library-dialog-search\s*\{[^}]*grid-template-columns:\s*18px minmax\(0, 1fr\) auto;/s);
    expect(styles).toMatch(/\.library-dialog-search\s*\{[^}]*border-bottom:\s*1px solid rgb\(39 40 36 \/ 12%\);/s);
    expect(styles).toMatch(/\.library-toolbar\s*\{[^}]*padding:\s*4px 12px 5px;/s);
  });

  it("keeps folder names, counts, commands, and Prompt actions on one row", () => {
    expect(styles).toMatch(/\.library-group-heading\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0, 1fr\) 28px;[^}]*min-width:\s*0;/s);
    expect(styles).toMatch(/\.folder-name\s*\{[^}]*grid-template-columns:\s*15px minmax\(0, 1fr\) auto;[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;[^}]*white-space:\s*nowrap;/s);
    expect(styles).toMatch(/\.folder-name strong\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/s);
    expect(styles).toMatch(/\.library-group-heading small\s*\{[^}]*white-space:\s*nowrap;/s);
    expect(styles).toMatch(/\.folder-toggle\s*\{[^}]*min-width:\s*28px;[^}]*max-width:\s*28px;/s);
    expect(styles).toMatch(/\.library-item-actions\s*\{[^}]*flex-wrap:\s*nowrap;/s);
    expect(composerSource).toContain('class="icon-button folder-toggle"');
    expect(composerSource).toContain('class="library-item-actions"');
  });

  it("uses the same shrink-safe folder row for full and compact library surfaces", () => {
    expect(composerSource).toContain('this.libraryDialog.dataset.surface = surface');
    expect(styles).not.toMatch(/\.library-dialog\[data-surface/);
  });

  it("does not restore the removed large folder and tag filter controls", () => {
    expect(composerSource).not.toContain("全部文件夹");
    expect(composerSource).not.toContain("全部标签");
  });
});
