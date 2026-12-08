import * as assert from 'assert';
import * as vscode from 'vscode';
import { PatternStore, normalizeTags } from '../patternStore';

class MemoryMemento implements vscode.Memento {
	private data = new Map<string, unknown>();

	keys(): readonly string[] {
		return Array.from(this.data.keys());
	}

	get<T>(key: string, defaultValue?: T): T {
		return (this.data.has(key) ? this.data.get(key) : defaultValue) as T;
	}

	async update(key: string, value: unknown): Promise<void> {
		this.data.set(key, value);
	}
}

suite('Extension Test Suite', () => {
	test('normalizeTags trims, deduplicates, and ignores empty items', () => {
		assert.deepStrictEqual(normalizeTags(' date, validation , DATE, , logs '), ['date', 'validation', 'logs']);
	});

	test('PatternStore adds, updates, lists tags, and removes patterns', async () => {
		const store = new PatternStore(new MemoryMemento());

		const added = await store.add({
			name: 'Digits',
			pattern: '\\d+',
			caseSensitive: true,
			global: true,
			multiline: false,
			tags: ['numbers', 'basic'],
		});

		assert.strictEqual(store.getAll().length, 1);
		assert.deepStrictEqual(store.getAllTags(), ['basic', 'numbers']);

		const updated = await store.update(added.id, {
			name: 'Integers',
			tags: ['numbers', 'int'],
		});
		assert.ok(updated);
		assert.strictEqual(updated.name, 'Integers');
		assert.deepStrictEqual(store.getAllTags(), ['int', 'numbers']);

		const removed = await store.remove(added.id);
		assert.strictEqual(removed, true);
		assert.strictEqual(store.getAll().length, 0);

		store.dispose();
	});

	test('All core RegexBookmark commands are registered', async () => {
		const ext = vscode.extensions.getExtension('undefined_publisher.regexbookmark');
		if (ext && !ext.isActive) {
			await ext.activate();
		}
		const commands = await vscode.commands.getCommands(true);
		for (const cmd of [
			'regexbookmark.run',
			'regexbookmark.save',
			'regexbookmark.copyAllOccurences',
			'regexbookmark.newFileWithAllOccurences',
		]) {
			assert.ok(commands.includes(cmd), `Expected command ${cmd} to be registered`);
		}
	});
});
