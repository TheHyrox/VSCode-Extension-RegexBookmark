# RegexBookmark

Test, save, tag, and reuse regular expressions directly from the VS Code Primary Side Bar.

## Features

Click the **`.*`** icon in the Primary Side Bar to open the **RegexBookmark** container with three views:

1. **Regex Tester**
   - Test any regex pattern live against the currently open editor file.
   - Toggle **Case Sensitive**, **Global (`/g`)**, and **Multiline (`/m`)** flags.
   - Highlights all matches directly in the editor and lists match positions (click any match to jump to it).

2. **Saved Patterns**
   - Save, edit, copy, and delete reusable regex patterns with their flags.
   - Organize patterns with **tags**, **Filter by Tag**, and **Toggle Group by Tag**.
   - Click any saved pattern to load and run it in the Regex Tester.

3. **Regex CheatSheet**
   - Searchable quick-reference at the bottom of the sidebar covering character classes, anchors, quantifiers, groups & lookaround, and flags.
   - Click any token to append it to the Regex Tester.

## Commands

| Command | ID | Description |
| --- | --- | --- |
| **RegexBookmark: Run** | `regexbookmark.run` | Run the regex tester with the current pattern against the active file. |
| **RegexBookmark: Save Pattern** | `regexbookmark.save` | Save a regex pattern (with flags and tags) to your saved list. |
| **RegexBookmark: Copy All Occurrences** | `regexbookmark.copyAllOccurences` | Copy all matched occurrences from the current file to the clipboard. |
| **RegexBookmark: Move All Occurrences** | `regexbookmark.moveAllOccurences` | Copy all matched occurrences, open a new blank text file, and paste them. |

## Packaging & Local Installation

1. Set a `"publisher"` field in `package.json` (e.g., `"publisher": "your-name"`).
2. Package the extension:
   ```bash
   npx @vscode/vsce package
   ```
3. Install the generated `.vsix` file:
   ```bash
   code --install-extension regexbookmark-1.0.0.vsix
   ```

## Release Notes

### 1.0.0

Initial release of RegexBookmark. See [CHANGELOG.md](CHANGELOG.md) for details.
