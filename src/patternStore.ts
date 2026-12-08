import * as vscode from 'vscode';
import { RegexOptions } from './regexEngine';

export interface SavedPattern extends RegexOptions {
	id: string;
	name: string;
	pattern: string;
	tags: string[];
	createdAt: number;
	updatedAt: number;
}

export type NewPatternInput = Omit<SavedPattern, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdatePatternInput = Partial<NewPatternInput>;

const STORAGE_KEY = 'regexbookmark.savedPatterns';

export function normalizeTags(raw: string | string[]): string[] {
	const items = Array.isArray(raw) ? raw : raw.split(',');
	const seen = new Set<string>();
	const result: string[] = [];
	for (const item of items) {
		const trimmed = item.trim();
		if (trimmed && !seen.has(trimmed.toLowerCase())) {
			seen.add(trimmed.toLowerCase());
			result.push(trimmed);
		}
	}
	return result;
}

export class PatternStore implements vscode.Disposable {
	private readonly _onDidChange = new vscode.EventEmitter<void>();
	public readonly onDidChange = this._onDidChange.event;

	constructor(private readonly state: vscode.Memento) {}

	public getAll(): SavedPattern[] {
		const stored = this.state.get<SavedPattern[]>(STORAGE_KEY, []);
		return [...stored].sort((a, b) => a.name.localeCompare(b.name));
	}

	public getById(id: string): SavedPattern | undefined {
		return this.getAll().find((p) => p.id === id);
	}

	public getAllTags(): string[] {
		const tagSet = new Set<string>();
		for (const p of this.getAll()) {
			for (const t of p.tags) {
				tagSet.add(t);
			}
		}
		return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
	}

	public async add(input: NewPatternInput): Promise<SavedPattern> {
		const now = Date.now();
		const entry: SavedPattern = {
			id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
			name: input.name.trim(),
			pattern: input.pattern,
			caseSensitive: input.caseSensitive,
			global: input.global,
			multiline: input.multiline,
			tags: normalizeTags(input.tags),
			createdAt: now,
			updatedAt: now,
		};

		const current = this.state.get<SavedPattern[]>(STORAGE_KEY, []);
		await this.state.update(STORAGE_KEY, [...current, entry]);
		this._onDidChange.fire();
		return entry;
	}

	public async update(id: string, patch: UpdatePatternInput): Promise<SavedPattern | undefined> {
		const current = this.state.get<SavedPattern[]>(STORAGE_KEY, []);
		const index = current.findIndex((p) => p.id === id);
		if (index === -1) {
			return undefined;
		}

		const existing = current[index];
		const updated: SavedPattern = {
			...existing,
			...patch,
			name: patch.name !== undefined ? patch.name.trim() : existing.name,
			tags: patch.tags !== undefined ? normalizeTags(patch.tags) : existing.tags,
			updatedAt: Date.now(),
		};

		const next = [...current];
		next[index] = updated;
		await this.state.update(STORAGE_KEY, next);
		this._onDidChange.fire();
		return updated;
	}

	public async remove(id: string): Promise<boolean> {
		const current = this.state.get<SavedPattern[]>(STORAGE_KEY, []);
		const next = current.filter((p) => p.id !== id);
		if (next.length === current.length) {
			return false;
		}
		await this.state.update(STORAGE_KEY, next);
		this._onDidChange.fire();
		return true;
	}

	public dispose(): void {
		this._onDidChange.dispose();
	}
}
