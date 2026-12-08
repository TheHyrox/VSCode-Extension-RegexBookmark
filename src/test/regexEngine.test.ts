import * as assert from 'assert';
import { buildFlags, evaluateRegex, formatOccurrences } from '../regexEngine';

suite('RegexEngine Test Suite', () => {
	test('buildFlags builds expected flag combinations', () => {
		assert.strictEqual(buildFlags({ caseSensitive: true, global: true, multiline: false }), 'g');
		assert.strictEqual(buildFlags({ caseSensitive: false, global: true, multiline: true }), 'gim');
		assert.strictEqual(buildFlags({ caseSensitive: true, global: false, multiline: false }), '');
	});

	test('evaluateRegex respects case sensitivity', () => {
		const text = 'Foo foo FOO';
		const sensitive = evaluateRegex('foo', text, { caseSensitive: true, global: true, multiline: false });
		assert.strictEqual(sensitive.valid, true);
		assert.strictEqual(sensitive.matches.length, 1);
		assert.strictEqual(sensitive.matches[0].text, 'foo');

		const insensitive = evaluateRegex('foo', text, { caseSensitive: false, global: true, multiline: false });
		assert.strictEqual(insensitive.matches.length, 3);
	});

	test('evaluateRegex respects global vs non-global', () => {
		const text = 'cat bat cat';
		const single = evaluateRegex('cat', text, { caseSensitive: true, global: false, multiline: false });
		assert.strictEqual(single.matches.length, 1);

		const all = evaluateRegex('cat', text, { caseSensitive: true, global: true, multiline: false });
		assert.strictEqual(all.matches.length, 2);
	});

	test('evaluateRegex respects multiline flag', () => {
		const text = 'first\nsecond\nthird';
		const noMultiline = evaluateRegex('^second$', text, { caseSensitive: true, global: true, multiline: false });
		assert.strictEqual(noMultiline.matches.length, 0);

		const withMultiline = evaluateRegex('^second$', text, { caseSensitive: true, global: true, multiline: true });
		assert.strictEqual(withMultiline.matches.length, 1);
		assert.strictEqual(withMultiline.matches[0].line, 2);
		assert.strictEqual(withMultiline.matches[0].column, 1);
	});

	test('evaluateRegex handles zero-length matches without infinite loop', () => {
		const res = evaluateRegex('a*', 'bb', { caseSensitive: true, global: true, multiline: false });
		assert.strictEqual(res.valid, true);
		assert.ok(res.matches.length > 0 && res.matches.length <= 3);
	});

	test('evaluateRegex reports invalid regex cleanly', () => {
		const res = evaluateRegex('[unclosed', 'abc', { caseSensitive: true, global: true, multiline: false });
		assert.strictEqual(res.valid, false);
		assert.ok(res.error);
		assert.strictEqual(res.matches.length, 0);
	});

	test('formatOccurrences joins matches with newlines', () => {
		const res = evaluateRegex('\\d+', 'a1 b22 c333', { caseSensitive: true, global: true, multiline: false });
		assert.strictEqual(formatOccurrences(res.matches), '1\n22\n333');
	});
});
