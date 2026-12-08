import * as vscode from 'vscode';
import { PatternStore, SavedPattern, normalizeTags } from './patternStore';
import { evaluateRegex, formatOccurrences } from './regexEngine';
import { CheatSheetViewProvider } from './views/cheatSheetViewProvider';
import { PatternItem, SavedPatternsProvider } from './views/savedPatternsProvider';
import { TesterViewProvider } from './views/testerViewProvider';

async function getAllOccurrencesText(tester: TesterViewProvider): Promise<{ text: string; count: number } | undefined> {
	const editor = tester.getTargetEditor();
	if (!editor) {
		vscode.window.showWarningMessage('Open a text editor first.');
		return undefined;
	}

	let { pattern, options } = tester.getState();
	if (!pattern) {
		const input = await vscode.window.showInputBox({
			prompt: 'Enter regex pattern',
			placeHolder: 'e.g. \\b\\w+@\\w+\\.\\w+\\b',
		});
		if (!input) {
			return undefined;
		}
		pattern = input;
		tester.setPattern(pattern);
	}

	const result = evaluateRegex(pattern, editor.document.getText(), {
		...options,
		global: true,
	});

	if (!result.valid) {
		vscode.window.showErrorMessage(`Invalid regex: ${result.error ?? 'Syntax error'}`);
		return undefined;
	}

	if (result.matches.length === 0) {
		vscode.window.showInformationMessage('No matches found in the current file.');
		return undefined;
	}

	return {
		text: formatOccurrences(result.matches),
		count: result.matches.length,
	};
}

export function activate(context: vscode.ExtensionContext): void {
	const store = new PatternStore(context.globalState);
	const testerProvider = new TesterViewProvider();
	const savedProvider = new SavedPatternsProvider(store);
	const cheatSheetProvider = new CheatSheetViewProvider((token) => {
		testerProvider.appendToken(token);
	});

	context.subscriptions.push(
		store,
		testerProvider,
		savedProvider,
		vscode.window.registerWebviewViewProvider(TesterViewProvider.viewType, testerProvider, {
			webviewOptions: { retainContextWhenHidden: true },
		}),
		vscode.window.registerTreeDataProvider('regexbookmark.savedView', savedProvider),
		vscode.window.registerWebviewViewProvider(CheatSheetViewProvider.viewType, cheatSheetProvider, {
			webviewOptions: { retainContextWhenHidden: true },
		})
	);

	// 1. run: run the regex tester with the current pattern and string
	context.subscriptions.push(
		vscode.commands.registerCommand('regexbookmark.run', async () => {
			const editor = testerProvider.getTargetEditor();
			if (!editor) {
				vscode.window.showWarningMessage('Open a text editor to run RegexBookmark.');
				return;
			}

			let { pattern } = testerProvider.getState();
			if (!pattern) {
				const input = await vscode.window.showInputBox({
					prompt: 'Enter a regex pattern to test against the current file',
					placeHolder: 'e.g. TODO|FIXME',
				});
				if (!input) {
					return;
				}
				testerProvider.setPattern(input);
				pattern = input;
			}

			const result = testerProvider.run();
			if (!result) {
				return;
			}
			if (!result.valid) {
				vscode.window.showErrorMessage(`Invalid regex: ${result.error ?? 'Syntax error'}`);
				return;
			}
			const count = result.matches.length;
			vscode.window.showInformationMessage(
				count === 0 ? 'No matches found.' : `Found ${count} ${count === 1 ? 'match' : 'matches'}.`
			);
		})
	);

	// 2. save: save a regex pattern to the saved list
	context.subscriptions.push(
		vscode.commands.registerCommand('regexbookmark.save', async () => {
			const current = testerProvider.getState();
			const pattern = await vscode.window.showInputBox({
				prompt: 'Regex pattern to save',
				value: current.pattern,
				placeHolder: 'e.g. \\d{4}-\\d{2}-\\d{2}',
				validateInput: (val) => (!val ? 'Pattern cannot be empty' : undefined),
			});
			if (!pattern) {
				return;
			}

			const name = await vscode.window.showInputBox({
				prompt: 'Name for this saved pattern',
				placeHolder: 'e.g. ISO Date',
				validateInput: (val) => (!val.trim() ? 'Name cannot be empty' : undefined),
			});
			if (!name) {
				return;
			}

			const tagsInput = await vscode.window.showInputBox({
				prompt: 'Tags (comma-separated, optional)',
				placeHolder: 'e.g. date, validation',
			});
			if (tagsInput === undefined) {
				return;
			}

			await store.add({
				name,
				pattern,
				caseSensitive: current.options.caseSensitive,
				global: current.options.global,
				multiline: current.options.multiline,
				tags: normalizeTags(tagsInput),
			});

			vscode.window.showInformationMessage(`Saved regex pattern "${name.trim()}".`);
		})
	);

	// 3. copyAllOccurences: copy all occurrences of the matched regex from the current file to clipboard
	context.subscriptions.push(
		vscode.commands.registerCommand('regexbookmark.copyAllOccurences', async () => {
			const extracted = await getAllOccurrencesText(testerProvider);
			if (!extracted) {
				return;
			}

			await vscode.env.clipboard.writeText(extracted.text);
			vscode.window.showInformationMessage(
				`Copied ${extracted.count} ${extracted.count === 1 ? 'occurrence' : 'occurrences'} to clipboard.`
			);
		})
	);

	// 4. newFileWithAllOccurences: copy all occurrences, open a new blank text file and paste them
	context.subscriptions.push(
		vscode.commands.registerCommand('regexbookmark.newFileWithAllOccurences', async () => {
			const extracted = await getAllOccurrencesText(testerProvider);
			if (!extracted) {
				return;
			}

			await vscode.env.clipboard.writeText(extracted.text);
			const doc = await vscode.workspace.openTextDocument({ content: '' });
			const newEditor = await vscode.window.showTextDocument(doc, { preview: false });
			await newEditor.edit((editBuilder) => {
				editBuilder.insert(new vscode.Position(0, 0), extracted.text);
			});

			vscode.window.showInformationMessage(
				`New file with ${extracted.count} ${extracted.count === 1 ? 'occurrence' : 'occurrences'} created.`
			);
		})
	);

	// Saved Patterns management commands
	context.subscriptions.push(
		vscode.commands.registerCommand('regexbookmark.loadPattern', (patternData?: SavedPattern) => {
			if (!patternData) {
				return;
			}
			testerProvider.setPattern(patternData.pattern, {
				caseSensitive: patternData.caseSensitive,
				global: patternData.global,
				multiline: patternData.multiline,
			});
		}),

		vscode.commands.registerCommand('regexbookmark.copyPattern', async (item?: PatternItem) => {
			if (!item) {
				return;
			}
			await vscode.env.clipboard.writeText(item.patternData.pattern);
			vscode.window.showInformationMessage(`Copied pattern "${item.patternData.name}".`);
		}),

		vscode.commands.registerCommand('regexbookmark.editPattern', async (item?: PatternItem) => {
			if (!item) {
				return;
			}
			const existing = item.patternData;

			const name = await vscode.window.showInputBox({
				prompt: 'Edit pattern name',
				value: existing.name,
				validateInput: (val) => (!val.trim() ? 'Name cannot be empty' : undefined),
			});
			if (!name) {
				return;
			}

			const pattern = await vscode.window.showInputBox({
				prompt: 'Edit regex pattern',
				value: existing.pattern,
				validateInput: (val) => (!val ? 'Pattern cannot be empty' : undefined),
			});
			if (!pattern) {
				return;
			}

			const flagPick = await vscode.window.showQuickPick(
				[
					{ label: 'Case Sensitive', picked: existing.caseSensitive },
					{ label: 'Global (/g)', picked: existing.global },
					{ label: 'Multiline (/m)', picked: existing.multiline },
				],
				{
					canPickMany: true,
					placeHolder: 'Select regex options',
				}
			);
			if (!flagPick) {
				return;
			}

			const selectedLabels = new Set(flagPick.map((f) => f.label));
			await store.update(existing.id, {
				name,
				pattern,
				caseSensitive: selectedLabels.has('Case Sensitive'),
				global: selectedLabels.has('Global (/g)'),
				multiline: selectedLabels.has('Multiline (/m)'),
			});
		}),

		vscode.commands.registerCommand('regexbookmark.editTags', async (item?: PatternItem) => {
			if (!item) {
				return;
			}
			const existing = item.patternData;
			const tagsInput = await vscode.window.showInputBox({
				prompt: `Edit tags for "${existing.name}" (comma-separated)`,
				value: existing.tags.join(', '),
				placeHolder: 'e.g. validation, logs',
			});
			if (tagsInput === undefined) {
				return;
			}
			await store.update(existing.id, { tags: normalizeTags(tagsInput) });
		}),

		vscode.commands.registerCommand('regexbookmark.deletePattern', async (item?: PatternItem) => {
			if (!item) {
				return;
			}
			const confirm = await vscode.window.showWarningMessage(
				`Delete saved pattern "${item.patternData.name}"?`,
				{ modal: true },
				'Delete'
			);
			if (confirm === 'Delete') {
				await store.remove(item.patternData.id);
			}
		}),

		vscode.commands.registerCommand('regexbookmark.toggleGroupByTag', () => {
			const grouped = savedProvider.toggleGroupByTag();
			vscode.window.setStatusBarMessage(
				grouped ? 'RegexBookmark: Grouped by Tag' : 'RegexBookmark: Flat List',
				2000
			);
		}),

		vscode.commands.registerCommand('regexbookmark.filterByTag', async () => {
			const tags = store.getAllTags();
			if (tags.length === 0) {
				vscode.window.showInformationMessage('No tags defined on any saved patterns yet.');
				return;
			}
			const pick = await vscode.window.showQuickPick(['$(clear-all) All Patterns', ...tags], {
				placeHolder: 'Filter saved patterns by tag',
			});
			if (!pick) {
				return;
			}
			if (pick === '$(clear-all) All Patterns') {
				await savedProvider.setTagFilter(undefined);
			} else {
				await savedProvider.setTagFilter(pick);
			}
		}),

		vscode.commands.registerCommand('regexbookmark.clearTagFilter', async () => {
			await savedProvider.setTagFilter(undefined);
		})
	);
}

export function deactivate(): void {}
