export interface RegexOptions {
	caseSensitive: boolean;
	global: boolean;
	multiline: boolean;
}

export interface RegexMatch {
	text: string;
	index: number;
	length: number;
	/** 1-based line number */
	line: number;
	/** 1-based column number */
	column: number;
	groups: string[];
}

export interface RegexResult {
	valid: boolean;
	error?: string;
	flags: string;
	matches: RegexMatch[];
	truncated?: boolean;
}

const MAX_MATCHES = 10000;

export function buildFlags(options: RegexOptions): string {
	let flags = '';
	if (options.global) {
		flags += 'g';
	}
	if (!options.caseSensitive) {
		flags += 'i';
	}
	if (options.multiline) {
		flags += 'm';
	}
	return flags;
}

function buildLineStarts(text: string): number[] {
	const starts = [0];
	for (let i = 0; i < text.length; i++) {
		if (text.charCodeAt(i) === 10) { // '\n'
			starts.push(i + 1);
		}
	}
	return starts;
}

function offsetToLineColumn(lineStarts: number[], offset: number): { line: number; column: number } {
	let low = 0;
	let high = lineStarts.length - 1;
	while (low <= high) {
		const mid = (low + high) >>> 1;
		if (lineStarts[mid] <= offset) {
			low = mid + 1;
		} else {
			high = mid - 1;
		}
	}
	const lineIndex = Math.max(0, high);
	return {
		line: lineIndex + 1,
		column: offset - lineStarts[lineIndex] + 1,
	};
}

export function evaluateRegex(pattern: string, text: string, options: RegexOptions): RegexResult {
	const flags = buildFlags(options);
	if (!pattern) {
		return { valid: true, flags, matches: [] };
	}

	let regex: RegExp;
	try {
		regex = new RegExp(pattern, flags);
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		return { valid: false, error: message, flags, matches: [] };
	}

	const lineStarts = buildLineStarts(text);
	const matches: RegexMatch[] = [];
	let truncated = false;

	if (options.global) {
		let match: RegExpExecArray | null;
		while ((match = regex.exec(text)) !== null) {
			const pos = offsetToLineColumn(lineStarts, match.index);
			matches.push({
				text: match[0],
				index: match.index,
				length: match[0].length,
				line: pos.line,
				column: pos.column,
				groups: match.slice(1).map((g) => g ?? ''),
			});

			if (matches.length >= MAX_MATCHES) {
				truncated = true;
				break;
			}

			// Avoid infinite loop on zero-length matches
			if (match[0].length === 0) {
				if (regex.lastIndex >= text.length) {
					break;
				}
				regex.lastIndex++;
			}
		}
	} else {
		const match = regex.exec(text);
		if (match !== null) {
			const pos = offsetToLineColumn(lineStarts, match.index);
			matches.push({
				text: match[0],
				index: match.index,
				length: match[0].length,
				line: pos.line,
				column: pos.column,
				groups: match.slice(1).map((g) => g ?? ''),
			});
		}
	}

	return { valid: true, flags, matches, truncated };
}

export function formatOccurrences(matches: RegexMatch[]): string {
	return matches.map((m) => m.text).join('\n');
}
