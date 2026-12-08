import * as vscode from 'vscode';

interface CheatItem {
	token: string;
	desc: string;
}

interface CheatSection {
	title: string;
	items: CheatItem[];
}

const CHEAT_SECTIONS: CheatSection[] = [
	{
		title: 'Character Classes',
		items: [
			{ token: '.', desc: 'Any character except newline' },
			{ token: '\\d', desc: 'Digit [0-9]' },
			{ token: '\\D', desc: 'Non-digit [^0-9]' },
			{ token: '\\w', desc: 'Word char [A-Za-z0-9_]' },
			{ token: '\\W', desc: 'Non-word char' },
			{ token: '\\s', desc: 'Whitespace (space, tab, newline)' },
			{ token: '\\S', desc: 'Non-whitespace' },
			{ token: '[abc]', desc: 'Any of a, b, or c' },
			{ token: '[^abc]', desc: 'Not a, b, or c' },
			{ token: '[a-z]', desc: 'Range a through z' },
		],
	},
	{
		title: 'Anchors',
		items: [
			{ token: '^', desc: 'Start of string / line (with m)' },
			{ token: '$', desc: 'End of string / line (with m)' },
			{ token: '\\b', desc: 'Word boundary' },
			{ token: '\\B', desc: 'Non-word boundary' },
		],
	},
	{
		title: 'Quantifiers',
		items: [
			{ token: '*', desc: '0 or more' },
			{ token: '+', desc: '1 or more' },
			{ token: '?', desc: '0 or 1 (optional)' },
			{ token: '{3}', desc: 'Exactly 3' },
			{ token: '{3,}', desc: '3 or more' },
			{ token: '{3,5}', desc: 'Between 3 and 5' },
			{ token: '*?', desc: 'Lazy 0 or more' },
			{ token: '+?', desc: 'Lazy 1 or more' },
		],
	},
	{
		title: 'Groups & Lookaround',
		items: [
			{ token: '(abc)', desc: 'Capturing group' },
			{ token: '(?:abc)', desc: 'Non-capturing group' },
			{ token: '(?<name>abc)', desc: 'Named capturing group' },
			{ token: 'a|b', desc: 'Alternation (a or b)' },
			{ token: '(?=abc)', desc: 'Positive lookahead' },
			{ token: '(?!abc)', desc: 'Negative lookahead' },
			{ token: '(?<=abc)', desc: 'Positive lookbehind' },
			{ token: '(?<!abc)', desc: 'Negative lookbehind' },
		],
	},
	{
		title: 'Flags',
		items: [
			{ token: 'g', desc: 'Global: find all matches' },
			{ token: 'i', desc: 'Case-insensitive matching' },
			{ token: 'm', desc: 'Multiline: ^ and $ match line boundaries' },
		],
	},
];

export class CheatSheetViewProvider implements vscode.WebviewViewProvider {
	public static readonly viewType = 'regexbookmark.cheatSheetView';

	constructor(private readonly onInsertToken: (token: string) => void) {}

	public resolveWebviewView(webviewView: vscode.WebviewView): void {
		webviewView.webview.options = {
			enableScripts: true,
		};
		webviewView.webview.html = this.getHtml(webviewView.webview);

		webviewView.webview.onDidReceiveMessage((message) => {
			if (message.type === 'insert' && typeof message.token === 'string') {
				this.onInsertToken(message.token);
			}
		});
	}

	private getHtml(webview: vscode.Webview): string {
		const nonce = getNonce();
		const sectionsJson = JSON.stringify(CHEAT_SECTIONS);

		return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Regex CheatSheet</title>
	<style>
		* { box-sizing: border-box; }
		body {
			padding: 8px 10px;
			margin: 0;
			font-family: var(--vscode-font-family);
			font-size: var(--vscode-font-size);
			color: var(--vscode-foreground);
		}
		.search-box {
			width: 100%;
			padding: 4px 8px;
			margin-bottom: 8px;
			background: var(--vscode-input-background);
			color: var(--vscode-input-foreground);
			border: 1px solid var(--vscode-input-border, transparent);
			border-radius: 2px;
			font-size: 12px;
			outline: none;
		}
		.search-box:focus {
			border-color: var(--vscode-focusBorder);
		}
		.section-title {
			font-size: 11px;
			font-weight: 600;
			text-transform: uppercase;
			letter-spacing: 0.04em;
			color: var(--vscode-descriptionForeground);
			margin: 10px 0 4px;
		}
		.item {
			display: flex;
			align-items: center;
			gap: 8px;
			padding: 3px 4px;
			border-radius: 2px;
			cursor: pointer;
			font-size: 12px;
		}
		.item:hover {
			background: var(--vscode-list-hoverBackground);
		}
		.token {
			font-family: var(--vscode-editor-font-family, monospace);
			background: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.18));
			padding: 1px 5px;
			border-radius: 3px;
			min-width: 58px;
			text-align: center;
			flex-shrink: 0;
			color: var(--vscode-textPreformat-foreground, var(--vscode-foreground));
		}
		.desc {
			color: var(--vscode-foreground);
			opacity: 0.9;
		}
		.hint {
			font-size: 11px;
			color: var(--vscode-descriptionForeground);
			margin-bottom: 6px;
		}
	</style>
</head>
<body>
	<input id="searchInput" class="search-box" type="text" placeholder="Filter cheatsheet..." />
	<div class="hint">Click any token to append to Regex Tester</div>
	<div id="content"></div>

	<script nonce="${nonce}">
		const vscode = acquireVsCodeApi();
		const sections = ${sectionsJson};
		const searchInput = document.getElementById('searchInput');
		const content = document.getElementById('content');

		function render(filter) {
			const query = (filter || '').trim().toLowerCase();
			content.innerHTML = '';

			for (const sec of sections) {
				const filtered = sec.items.filter(
					(it) =>
						!query ||
						it.token.toLowerCase().includes(query) ||
						it.desc.toLowerCase().includes(query) ||
						sec.title.toLowerCase().includes(query)
				);
				if (filtered.length === 0) continue;

				const h = document.createElement('div');
				h.className = 'section-title';
				h.textContent = sec.title;
				content.appendChild(h);

				for (const it of filtered) {
					const row = document.createElement('div');
					row.className = 'item';
					row.title = 'Insert ' + it.token;

					const tok = document.createElement('span');
					tok.className = 'token';
					tok.textContent = it.token;

					const desc = document.createElement('span');
					desc.className = 'desc';
					desc.textContent = it.desc;

					row.appendChild(tok);
					row.appendChild(desc);
					row.addEventListener('click', () => {
						if (sec.title !== 'Flags') {
							vscode.postMessage({ type: 'insert', token: it.token });
						}
					});
					content.appendChild(row);
				}
			}
		}

		searchInput.addEventListener('input', () => render(searchInput.value));
		render('');
	</script>
</body>
</html>`;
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
