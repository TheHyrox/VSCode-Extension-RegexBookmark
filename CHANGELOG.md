# Change Log

All notable changes to the **RegexBookmark** extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.0.0] - 2026-12-08

### Added
- Primary Side Bar container with a `.*` activity bar icon.
- **Regex Tester** webview to test patterns against the active editor file with live match highlighting, match navigation, and toggles for Case Sensitive, Global (`/g`), and Multiline (`/m`).
- **Saved Patterns** tree view with persistent storage, add/edit/delete, tag management, tag filtering, and group-by-tag mode.
- **Regex CheatSheet** webview at the bottom of the sidebar with search filtering and click-to-insert tokens.
- Commands: `regexbookmark.run`, `regexbookmark.save`, `regexbookmark.copyAllOccurences`, and `regexbookmark.moveAllOccurences`.
