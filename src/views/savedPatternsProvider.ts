import * as vscode from 'vscode';
import { PatternStore, SavedPattern } from '../patternStore';
import { buildFlags } from '../regexEngine';

export class TagGroupItem extends vscode.TreeItem {
	constructor(public readonly tag: string, count: number) {
		super(tag === '' ? 'Untagged' : tag, vscode.TreeItemCollapsibleState.Expanded);
		this.contextValue = 'tagGroup';
		this.description = `${count}`;
		this.iconPath = new vscode.ThemeIcon(tag === '' ? 'circle-outline' : 'tag');
	}
}

export class PatternItem extends vscode.TreeItem {
	constructor(public readonly patternData: SavedPattern) {
		super(patternData.name, vscode.TreeItemCollapsibleState.None);
		const flags = buildFlags(patternData);
		const tagSuffix = patternData.tags.length > 0 ? ` [${patternData.tags.join(', ')}]` : '';

		this.contextValue = 'pattern';
		this.description = `/${patternData.pattern}/${flags}${tagSuffix}`;
		this.iconPath = new vscode.ThemeIcon('regex');

		const md = new vscode.MarkdownString();
		md.appendMarkdown(`**${patternData.name}**\n\n`);
		md.appendMarkdown(`- Pattern: \`/${patternData.pattern}/${flags}\`\n`);
		md.appendMarkdown(`- Case Sensitive: ${patternData.caseSensitive ? 'Yes' : 'No'}\n`);
		md.appendMarkdown(`- Global: ${patternData.global ? 'Yes' : 'No'}\n`);
		md.appendMarkdown(`- Multiline: ${patternData.multiline ? 'Yes' : 'No'}\n`);
		if (patternData.tags.length > 0) {
			md.appendMarkdown(`- Tags: ${patternData.tags.join(', ')}\n`);
		}
		this.tooltip = md;

		this.command = {
			command: 'regexbookmark.loadPattern',
			title: 'Load Pattern',
			arguments: [patternData],
		};
	}
}

export type SavedTreeElement = TagGroupItem | PatternItem;

export class SavedPatternsProvider implements vscode.TreeDataProvider<SavedTreeElement>, vscode.Disposable {
	private readonly _onDidChangeTreeData = new vscode.EventEmitter<SavedTreeElement | undefined | void>();
	public readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

	private groupByTag = false;
	private activeTagFilter: string | undefined;
	private readonly storeSubscription: vscode.Disposable;

	constructor(private readonly store: PatternStore) {
		this.storeSubscription = this.store.onDidChange(() => {
			this.refresh();
		});
	}

	public refresh(): void {
		this._onDidChangeTreeData.fire();
	}

	public isGroupedByTag(): boolean {
		return this.groupByTag;
	}

	public toggleGroupByTag(): boolean {
		this.groupByTag = !this.groupByTag;
		this.refresh();
		return this.groupByTag;
	}

	public getTagFilter(): string | undefined {
		return this.activeTagFilter;
	}

	public async setTagFilter(tag: string | undefined): Promise<void> {
		this.activeTagFilter = tag;
		await vscode.commands.executeCommand('setContext', 'regexbookmark.hasTagFilter', Boolean(tag));
		this.refresh();
	}

	public getTreeItem(element: SavedTreeElement): vscode.TreeItem {
		return element;
	}

	public getChildren(element?: SavedTreeElement): SavedTreeElement[] {
		const all = this.getFilteredPatterns();

		if (!this.groupByTag) {
			if (element) {
				return [];
			}
			return all.map((p) => new PatternItem(p));
		}

		if (!element) {
			const tagCounts = new Map<string, number>();
			for (const p of all) {
				if (p.tags.length === 0) {
					tagCounts.set('', (tagCounts.get('') ?? 0) + 1);
				} else {
					for (const t of p.tags) {
						tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
					}
				}
			}

			const tags = Array.from(tagCounts.keys()).sort((a, b) => {
				if (a === '') {
					return 1;
				}
				if (b === '') {
					return -1;
				}
				return a.localeCompare(b);
			});

			return tags.map((t) => new TagGroupItem(t, tagCounts.get(t) ?? 0));
		}

		if (element instanceof TagGroupItem) {
			const matching =
				element.tag === ''
					? all.filter((p) => p.tags.length === 0)
					: all.filter((p) => p.tags.includes(element.tag));
			return matching.map((p) => new PatternItem(p));
		}

		return [];
	}

	private getFilteredPatterns(): SavedPattern[] {
		const all = this.store.getAll();
		if (!this.activeTagFilter) {
			return all;
		}
		return all.filter((p) => p.tags.includes(this.activeTagFilter!));
	}

	public dispose(): void {
		this.storeSubscription.dispose();
		this._onDidChangeTreeData.dispose();
	}
}
