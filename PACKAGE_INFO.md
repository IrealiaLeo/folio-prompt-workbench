# Package Information

| Field | Value |
|---|---|
| Package | $packageName |
| Created at | $createdAt |
| Application version | $Version |
| Source branch | $sourceBranch |
| Source snapshot commit | $sourceCommit |
| Application baseline tag | $baselineTag |
| Application baseline commit | $baselineCommit |
| Host used to create package | Windows |
| macOS runtime verification | Not performed |

## Scope

This package contains the Folio Desktop source snapshot, current product baseline,
macOS handoff and acceptance documents, Windows baseline evidence, and a Git bundle.
It deliberately excludes dependencies, build caches, installers, user data, logs,
credentials, competing products, surveys, screenshots, and unrelated experiments.

Use MANIFEST.json to verify every packaged file. The outer ZIP hash is stored next
to the archive in a .sha256 file.
