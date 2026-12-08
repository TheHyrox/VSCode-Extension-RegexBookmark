import * as vscode from 'vscode';
import * as path from 'path';
import { evaluateRegex, RegexOptions, RegexResult } from '../regexEngine';

export interface TesterState {
	pattern: string;
	options: RegexOptions;
}

export class TesterViewProvider implements vscode.WebviewViewProvider, vscode.Disposable {
	public static readonly viewType = 'regexbookmark.testerView';

	private view?: vscode.WebviewView;
	private state: TesterState = {
		pattern: '',
		options: {
			caseSensitive: true,
			global: true,
			multiline: false,
		},
	};
	private lastResult?: RegexResult;
	private lastEditor?: vscode.TextEditor;
	private readonly disposables: vscode.Disposable[] = [];
	private readonly matchDecoration: vscode.TextEditorDecorationType;

	constructor() {
		this.matchDecoration = vscode.window.createTextEditorDecorationType({
			backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'),
			border: '1px solid',
			borderColor: new vscode.ThemeColor('editor.findMatchBorder'),
			overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.findMatchForeground'),
			overviewRulerLane: vscode.OverviewRulerLane.Center,
		});

		this.lastEditor = vscode.window.activeTextEditor;

		this.disposables.push(
			this.matchDecoration,
			vscode.window.onDidChangeActiveTextEditor((editor) => {
				if (editor) {
					this.lastEditor = editor;
				}
				this.run();
			}),
			vscode.workspace.onDidChangeTextDocument((event) => {
				const target = this.getTargetEditor();
				if (target && event.document === target.document) {
					this.run();
				}
			})
		);
	}

	public resolveWebviewView(webviewView: vscode.WebviewView): void {
		this.view = webviewView;
		webviewView.webview.options = {
			enableScripts: true,
		};
		webviewView.webview.html = this.getHtml(webviewView.webview);

		webviewView.webview.onDidReceiveMessage(
			async (message) => {
				switch (message.type) {
					case 'ready':
						this.run();
						break;
					case 'update':
						this.state = {
							pattern: typeof message.pattern === 'string' ? message.pattern : '',
							options: {
								caseSensitive: Boolean(message.caseSensitive),
								global: Boolean(message.global),
								multiline: Boolean(message.multiline),
							},
						};
						this.run();
						break;
					case 'command':
						if (typeof message.command === 'string') {
							await vscode.commands.executeCommand(message.command);
						}
						break;
					case 'revealMatch':
						if (typeof message.index === 'number' && typeof message.length === 'number') {
							this.revealMatch(message.index, message.length);
						}
						break;
				}
			},
			undefined,
			this.disposables
		);

		webviewView.onDidDispose(() => {
			this.view = undefined;
		}, undefined, this.disposables);
	}

	public getState(): TesterState {
		return {
			pattern: this.state.pattern,
			options: { ...this.state.options },
		};
	}

	public getTargetEditor(): vscode.TextEditor | undefined {
		const active = vscode.window.activeTextEditor;
		if (active) {
			this.lastEditor = active;
			return active;
		}
		if (this.lastEditor && !this.lastEditor.document.isClosed) {
			return this.lastEditor;
		}
		return undefined;
	}

	public setPattern(pattern: string, options?: Partial<RegexOptions>): RegexResult | undefined {
		this.state = {
			pattern,
			options: {
				...this.state.options,
				...options,
			},
		};
		return this.run();
	}

	public appendToken(token: string): RegexResult | undefined {
		this.state = {
			...this.state,
			pattern: this.state.pattern + token,
		};
		return this.run();
	}

	public run(): RegexResult | undefined {
		const editor = this.getTargetEditor();
		if (!editor) {
			this.lastResult = undefined;
			this.postState(undefined, undefined);
			return undefined;
		}

		const text = editor.document.getText();
		const result = evaluateRegex(this.state.pattern, text, this.state.options);
		this.lastResult = result;

		this.applyDecorations(editor, result);
		const fileName = editor.document.isUntitled
			? path.basename(editor.document.fileName || 'Untitled')
			: path.basename(editor.document.fileName);

		this.postState(fileName, result);
		return result;
	}

	public getLastResult(): RegexResult | undefined {
		return this.lastResult;
	}

	private applyDecorations(editor: vscode.TextEditor, result: RegexResult): void {
		if (!result.valid || !this.state.pattern || result.matches.length === 0) {
			editor.setDecorations(this.matchDecoration, []);
			return;
		}

		const ranges: vscode.Range[] = [];
		for (const match of result.matches) {
			const start = editor.document.positionAt(match.index);
			const end = editor.document.positionAt(match.index + match.length);
			ranges.push(new vscode.Range(start, end));
		}
		editor.setDecorations(this.matchDecoration, ranges);
	}

	private async revealMatch(index: number, length: number): Promise<void> {
		const editor = this.getTargetEditor();
		if (!editor) {
			return;
		}
		const start = editor.document.positionAt(index);
		const end = editor.document.positionAt(index + length);
		const range = new vscode.Range(start, end);
		const shown = await vscode.window.showTextDocument(editor.document, editor.viewColumn, false);
		shown.selection = new vscode.Selection(start, end);
		shown.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
	}

	private postState(fileName: string | undefined, result: RegexResult | undefined): void {
		if (!this.view) {
			return;
		}
		this.view.webview.postMessage({
			type: 'state',
			state: this.state,
			fileName,
			result: result
				? {
						valid: result.valid,
						error: result.error,
						flags: result.flags,
						truncated: result.truncated,
						totalMatches: result.matches.length,
						matches: result.matches.slice(0, 100),
					}
				: undefined,
		});
	}

	private getHtml(webview: vscode.Webview): string {
		const nonce = getNonce();
		return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Regex Tester</title>
	<style>
		* { box-sizing: border-box; }
		body {
			padding: 10px;
			margin: 0;
			font-family: var(--vscode-font-family);
			font-size: var(--vscode-font-size);
			color: var(--vscode-foreground);
		}
		.label {
			font-size: 11px;
			text-transform: uppercase;
			letter-spacing: 0.04em;
			color: var(--vscode-descriptionForeground);
			margin-bottom: 4px;
			display: flex;
			justify-content: space-between;
			align-items: center;
		}
		.pattern-row {
			display: flex;
			gap: 4px;
			align-items: stretch;
			margin-bottom: 8px;
		}
		input[type="text"] {
			width: 100%;
			padding: 5px 8px;
			background: var(--vscode-input-background);
			color: var(--vscode-input-foreground);
			border: 1px solid var(--vscode-input-border, transparent);
			border-radius: 2px;
			font-family: var(--vscode-editor-font-family, monospace);
			font-size: 13px;
			outline: none;
		}
		input[type="text"]:focus {
			border-color: var(--vscode-focusBorder);
		}
		.flags-row {
			display: flex;
			gap: 6px;
			flex-wrap: wrap;
			margin-bottom: 10px;
		}
		.flag-btn {
			display: inline-flex;
			align-items: center;
			gap: 4px;
			padding: 3px 8px;
			font-size: 11px;
			border-radius: 3px;
			cursor: pointer;
			background: var(--vscode-button-secondaryBackground);
			color: var(--vscode-button-secondaryForeground);
			border: 1px solid var(--vscode-widget-border, transparent);
		}
		.flag-btn.active {
			background: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
		}
		.actions-row {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 6px;
			margin-bottom: 10px;
		}
		.action-btn {
			padding: 5px 8px;
			font-size: 12px;
			border: none;
			border-radius: 2px;
			cursor: pointer;
			background: var(--vscode-button-secondaryBackground);
			color: var(--vscode-button-secondaryForeground);
			text-align: center;
		}
		.action-btn.primary {
			background: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
		}
		.action-btn:hover {
			opacity: 0.9;
		}
		.status {
			padding: 6px 8px;
			border-radius: 3px;
			font-size: 12px;
			margin-bottom: 8px;
			background: var(--vscode-editor-inactiveSelectionBackground);
			border-left: 3px solid var(--vscode-descriptionForeground);
		}
		.status.match {
			border-left-color: var(--vscode-testing-iconPassed, #388a34);
		}
		.status.nomatch {
			border-left-color: var(--vscode-editorWarning-foreground, #cca700);
		}
		.status.error {
			border-left-color: var(--vscode-errorForeground, #f14c4c);
			color: var(--vscode-errorForeground, #f14c4c);
		}
		.matches-list {
			list-style: none;
			padding: 0;
			margin: 0;
			max-height: 240px;
			overflow-y: auto;
			border-top: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.2));
		}
		.match-item {
			display: flex;
			justify-content: space-between;
			gap: 8px;
			padding: 4px 6px;
			cursor: pointer;
			border-bottom: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.1));
			font-size: 12px;
		}
		.match-item:hover {
			background: var(--vscode-list-hoverBackground);
		}
		.match-text {
			font-family: var(--vscode-editor-font-family, monospace);
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.match-pos {
			color: var(--vscode-descriptionForeground);
			flex-shrink: 0;
			font-size: 11px;
		}
	</style>
</head>
<body>
	<div class="label">
		<span>Pattern</span>
		<span id="flagsPreview"></span>
	</div>
	<div class="pattern-row">
		<input id="patternInput" type="text" placeholder="Enter regex pattern..." />
	</div>

	<div class="flags-row">
		<button id="flagCase" class="flag-btn active" title="Toggle Case Sensitivity (disables /i when active)">Aa Case Sensitive</button>
		<button id="flagGlobal" class="flag-btn active" title="Toggle Global Search (/g)">g Global</button>
		<button id="flagMultiline" class="flag-btn" title="Toggle Multiline Matching (/m)">m Multiline</button>
	</div>

	<div class="actions-row">
		<button class="action-btn primary" data-cmd="regexbookmark.run">Run</button>
		<button class="action-btn" data-cmd="regexbookmark.save">Save</button>
		<button class="action-btn" data-cmd="regexbookmark.copyAllOccurences">Copy All</button>
		<button class="action-btn" data-cmd="regexbookmark.newFileWithAllOccurences">New file with All</button>
	</div>

	<div id="statusBox" class="status">Open a file in the editor to test.</div>
	<ul id="matchesList" class="matches-list"></ul>

	<script nonce="${nonce}">
		const vscode = acquireVsCodeApi();
		const patternInput = document.getElementById('patternInput');
		const flagsPreview = document.getElementById('flagsPreview');
		const flagCase = document.getElementById('flagCase');
		const flagGlobal = document.getElementById('flagGlobal');
		const flagMultiline = document.getElementById('flagMultiline');
		const statusBox = document.getElementById('statusBox');
		const matchesList = document.getElementById('matchesList');

		let currentState = {
			pattern: '',
			caseSensitive: true,
			global: true,
			multiline: false,
		};

		function sendUpdate() {
			vscode.postMessage({
				type: 'update',
				pattern: currentState.pattern,
				caseSensitive: currentState.caseSensitive,
				global: currentState.global,
				multiline: currentState.multiline,
			});
		}

		patternInput.addEventListener('input', () => {
			currentState.pattern = patternInput.value;
			sendUpdate();
		});

		patternInput.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') {
				vscode.postMessage({ type: 'command', command: 'regexbookmark.run' });
			}
		});

		flagCase.addEventListener('click', () => {
			currentState.caseSensitive = !currentState.caseSensitive;
			sendUpdate();
		});
		flagGlobal.addEventListener('click', () => {
			currentState.global = !currentState.global;
			sendUpdate();
		});
		flagMultiline.addEventListener('click', () => {
			currentState.multiline = !currentState.multiline;
			sendUpdate();
		});

		document.querySelectorAll('[data-cmd]').forEach((btn) => {
			btn.addEventListener('click', () => {
				vscode.postMessage({ type: 'command', command: btn.getAttribute('data-cmd') });
			});
		});

		function renderState(msg) {
			const s = msg.state;
			currentState = {
				pattern: s.pattern,
				caseSensitive: s.options.caseSensitive,
				global: s.options.global,
				multiline: s.options.multiline,
			};

			if (patternInput.value !== s.pattern) {
				patternInput.value = s.pattern;
			}

			flagCase.classList.toggle('active', s.options.caseSensitive);
			flagGlobal.classList.toggle('active', s.options.global);
			flagMultiline.classList.toggle('active', s.options.multiline);

			let flags = '';
			if (s.options.global) flags += 'g';
			if (!s.options.caseSensitive) flags += 'i';
			if (s.options.multiline) flags += 'm';
			flagsPreview.textContent = flags ? '/' + flags : 'no flags';

			matchesList.innerHTML = '';

			if (!msg.fileName) {
				statusBox.className = 'status';
				statusBox.textContent = 'No active text editor open.';
				return;
			}

			if (!s.pattern) {
				statusBox.className = 'status';
				statusBox.textContent = 'Testing against: ' + msg.fileName;
				return;
			}

			const res = msg.result;
			if (!res.valid) {
				statusBox.className = 'status error';
				statusBox.textContent = 'Invalid regex: ' + (res.error || 'Syntax error');
				return;
			}

			if (res.totalMatches === 0) {
				statusBox.className = 'status nomatch';
				statusBox.textContent = 'No matches in ' + msg.fileName;
				return;
			}

			statusBox.className = 'status match';
			const suffix = res.truncated ? ' (capped at 10,000)' : '';
			statusBox.textContent = res.totalMatches + (res.totalMatches === 1 ? ' match' : ' matches') + ' in ' + msg.fileName + suffix;

			for (const m of res.matches) {
				const li = document.createElement('li');
				li.className = 'match-item';
				li.title = 'Click to reveal in editor';

				const spanText = document.createElement('span');
				spanText.className = 'match-text';
				spanText.textContent = m.text === '' ? '(empty match)' : m.text.replace(/\\r?\\n/g, '\\\\n');

				const spanPos = document.createElement('span');
				spanPos.className = 'match-pos';
				spanPos.textContent = 'Ln ' + m.line + ', Col ' + m.column;

				li.appendChild(spanText);
				li.appendChild(spanPos);
				li.addEventListener('click', () => {
					vscode.postMessage({ type: 'revealMatch', index: m.index, length: m.length });
				});
				matchesList.appendChild(li);
			}
		}

		window.addEventListener('message', (event) => {
			if (event.data && event.data.type === 'state') {
				renderState(event.data);
			}
		});

		vscode.postMessage({ type: 'ready' });
	</script>
</body>
</html>`;
	}

	public dispose(): void {
		for (const d of this.disposables) {
			d.dispose();
		}
	}
}

function getNonce(): string {
	let text = '';
	const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	for (let i = 0; i < 32; i++) {
		text += possible.charAt(Math.floor(Math.random() * possible.length));
	}
	return text;
}
