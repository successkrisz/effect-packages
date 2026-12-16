import { assert, describe, it } from '@effect/vitest'
import {
	Arbitrary,
	Array as Arr,
	Cause,
	Effect,
	Exit,
	Number as Num,
	Option,
	Record as Rec,
	Result,
	Schema,
	String as Str,
	Stream,
} from 'effect'
import * as Csv from '../src/Csv.ts'
import * as Parser from '../src/internal/parser.ts'
import { type Outcome, parseChunks, reasonFields } from './utils.ts'

// Every character that is special in some generated dialect, plus ordinary text, whitespace and a surrogate pair.
const Token = Schema.Literals([
	'a',
	'b',
	' ',
	'\u00A0',
	',',
	';',
	'\t',
	'"',
	"'",
	'\\',
	'#',
	'\r',
	'\n',
	'\uFEFF',
	'😀',
])

const text = (maxLength: number) =>
	Arbitrary.array(Arbitrary.schema(Token), { maxLength }).pipe(
		Arbitrary.map((tokens) => Arr.join(tokens, '')),
	)

const chunks = Arbitrary.array(text(8), { maxLength: 12 })

const boolean = Arbitrary.schema(Schema.Boolean)

/** Every decoding option, in every valid combination of the characters above. */
const dialect: Arbitrary.Arbitrary<Csv.DecodeOptions> = Arbitrary.all({
	delimiter: Arbitrary.schema(Schema.Literals([',', ';', '\t'])),
	quote: Schema.Literals(['"', "'"]).pipe(Schema.NullOr, Arbitrary.schema),
	escape: Schema.Literal('\\').pipe(Schema.UndefinedOr, Arbitrary.schema),
	comment: Schema.Literals(['#', '\\']).pipe(Schema.UndefinedOr, Arbitrary.schema),
	relaxColumnCount: boolean,
	maxRecordSize: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 12 })).pipe(
		Schema.UndefinedOr,
		Arbitrary.schema,
	),
	trim: boolean,
	skipEmptyLines: boolean,
	relaxQuotes: boolean,
})

const cuts = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000 })).pipe(
	Schema.Array,
	Arbitrary.schema,
)

/** Start and end offsets of the pieces obtained by cutting `length` units at `positions`. */
const pieces = (length: number, positions: ReadonlyArray<number>) => {
	const sorted = Arr.sort(
		Arr.map(positions, (position) => position % (length + 1)),
		Num.Order,
	)
	return Arr.map([0, ...sorted], (start, i) => [start, sorted[i] ?? length] as const)
}

const splitString = (input: string, positions: ReadonlyArray<number>) =>
	Arr.map(pieces(input.length, positions), ([start, end]) => Str.slice(start, end)(input))

const splitBytes = (input: Uint8Array, positions: ReadonlyArray<number>) =>
	Arr.map(pieces(input.length, positions), ([start, end]) => input.subarray(start, end))

const joined = (alphabet: ReadonlyArray<string>, maxLength: number) =>
	Arbitrary.array(Arbitrary.schema(Schema.Literals(alphabet)), { maxLength }).pipe(
		Arbitrary.map((tokens) => Arr.join(tokens, '')),
	)

const field = Arbitrary.all({
	quoted: boolean,
	unquoted: joined(['a', 'b', ' ', '😀'], 4),
	quotedValue: joined(['a', ' ', ',', ';', '\t', '"', '\\', '#', '\r', '\n'], 6),
	// Whitespace written around the field when `trim` is on.
	before: joined([' ', '\u00A0'], 2),
	after: joined([' ', '\u00A0'], 2),
}).pipe(
	Arbitrary.map(({ quoted, unquoted, quotedValue, before, after }) => ({
		quoted,
		value: quoted ? quotedValue : unquoted,
		before,
		after,
	})),
)

const documentLine = Arbitrary.all({
	kind: Arbitrary.schema(Schema.Literals(['record', 'comment', 'empty'])),
	fields: Arbitrary.array(field, { minLength: 1, maxLength: 4 }),
	// Whitespace written before a comment or on an empty line when `trim` is on.
	indent: joined([' ', '\u00A0'], 2),
	commentText: joined(['a', ',', '"', '#', ' '], 4),
})

const lineBreakCount = (text: string) =>
	Option.getOrNull(Str.match(/\r\n|\r|\n/g)(text))?.length ?? 0

/**
 * Well-formed records with 1 to 4 fields in a random dialect, where quoted
 * fields may contain line breaks, with the rows and the line on which each row
 * starts computed from the generated structure.
 *
 * With `withLineOptions`, the dialect also has random `trim`, `comment` and
 * `skipEmptyLines` options, and the document has comment lines, empty lines
 * and whitespace around fields.
 */
const makeRecords = (withLineOptions: boolean) =>
	Arbitrary.all({
		lines: Arbitrary.array(documentLine, { maxLength: 8 }),
		terminator: Arbitrary.schema(Schema.Literals(['\n', '\r\n', '\r'])),
		delimiter: Arbitrary.schema(Schema.Literals([',', ';', '\t'])),
		escape: Arbitrary.schema(Schema.Literals(['"', '\\'])),
		trim: withLineOptions ? boolean : Arbitrary.Constant(false),
		comment: withLineOptions ? boolean : Arbitrary.Constant(false),
		skipEmptyLines: withLineOptions ? boolean : Arbitrary.Constant(false),
	}).pipe(
		Arbitrary.map(({ lines, terminator, delimiter, escape: escapeChar, trim, ...flags }) => {
			const comment = flags.comment ? '#' : undefined
			const quote = (value: string) =>
				escapeChar === '"'
					? `"${Str.replaceAll('"', '""')(value)}"`
					: `"${Str.replaceAll('"', '\\"')(Str.replaceAll('\\', '\\\\')(value))}"`
			const pad = (whitespace: string) => (trim ? whitespace : '')
			let input = ''
			const rows: Array<Csv.Row> = []
			const rowLines: Array<number> = []
			for (const { kind, fields, indent, commentText } of lines) {
				const rowLine = 1 + lineBreakCount(input)
				if (kind === 'comment' && comment !== undefined) {
					input += pad(indent) + comment + commentText + terminator
					continue
				}
				const record = withLineOptions ? kind === 'record' : true
				input += record
					? Arr.join(
							Arr.map(
								fields,
								(f) => pad(f.before) + (f.quoted ? quote(f.value) : f.value) + pad(f.after),
							),
							delimiter,
						)
					: pad(indent)
				input += terminator
				const row = record
					? Arr.map(fields, (f) => (trim && !f.quoted ? Str.trim(f.value) : f.value))
					: ['']
				// A line that holds one unquoted field, empty after trimming, has no characters other than whitespace.
				const quotedFirst = record && fields[0]?.quoted === true
				const isEmptyLine = !quotedFirst && row.length === 1 && row[0] === ''
				if (!(isEmptyLine && flags.skipEmptyLines)) {
					rows.push(row)
					rowLines.push(rowLine)
				}
			}
			return {
				input,
				options: {
					delimiter,
					escape: escapeChar,
					comment,
					trim,
					skipEmptyLines: flags.skipEmptyLines,
				} satisfies Csv.DecodeOptions,
				rows,
				lines: rowLines,
			}
		}),
	)

const records = makeRecords(false)

const dialectRecords = makeRecords(true)

/**
 * Well-formed records followed by an unclosed quote, with the line of the
 * failing record computed from the generated structure.
 */
const document = dialectRecords.pipe(
	Arbitrary.map(({ input, options, rows }) => ({
		input: `${input}"unclosed`,
		options: { ...options, relaxColumnCount: true },
		rows,
		line: 1 + lineBreakCount(input),
	})),
)

/** Runs the pure parser over `chunks`, collecting each row with the line on which it starts. */
const parseLines = (chunks: Iterable<string>, options: Csv.DecodeOptions) => {
	const rows: Array<Csv.Row> = []
	const lines: Array<number> = []
	const parser = Parser.make(options, (row, line) => {
		rows.push(row)
		lines.push(line)
		return undefined
	})
	let error: Csv.CsvError | undefined
	for (const chunk of chunks) {
		error = parser.feed(chunk)
		if (error !== undefined) break
	}
	error ??= parser.end()
	return { rows, lines, error: error === undefined ? undefined : reasonFields(error) }
}

const runChannel = Effect.fnUntraced(function* <E>(stream: Stream.Stream<Csv.Row, E>) {
	const rows: Array<Csv.Row> = []
	const exit = yield* stream.pipe(
		Stream.runForEach((row) =>
			Effect.sync(() => {
				rows.push(row)
			}),
		),
		Effect.exit,
	)
	if (Exit.isSuccess(exit)) return { rows, error: undefined } satisfies Outcome
	const error = Cause.findError(exit.cause)
	assert.isTrue(Result.isSuccess(error), Cause.pretty(exit.cause))
	return {
		rows,
		error:
			Result.isSuccess(error) && Csv.isCsvError(error.success)
				? reasonFields(error.success)
				: undefined,
	} satisfies Outcome
})

describe('chunk invariance', () => {
	it.prop(
		'decodes well-formed records and reports the line of the failing record for any split',
		{ document, cuts },
		({ document: { input, options, rows, line }, cuts }) => {
			const expected: Outcome = { rows, error: { _tag: 'UnclosedQuote', line } }
			assert.deepStrictEqual(parseChunks([input], options), expected)
			assert.deepStrictEqual(
				parseChunks(input.length === 0 ? [] : Str.split(input, ''), options),
				expected,
			)
			assert.deepStrictEqual(parseChunks(splitString(input, cuts), options), expected)
		},
		{ arbitrary: { runs: 1000, size: 20 } },
	)

	it.prop(
		'reports the line on which each record starts, counting skipped lines, for any split',
		{ records: dialectRecords, cuts },
		({ records: { input, options, rows, lines }, cuts }) => {
			const relaxed = { ...options, relaxColumnCount: true }
			const expected = { rows, lines, error: undefined }
			assert.deepStrictEqual(parseLines([input], relaxed), expected)
			assert.deepStrictEqual(
				parseLines(input.length === 0 ? [] : Str.split(input, ''), relaxed),
				expected,
			)
			assert.deepStrictEqual(parseLines(splitString(input, cuts), relaxed), expected)
		},
		{ arbitrary: { runs: 1000, size: 20 } },
	)

	it.prop(
		'parsing chunks matches parsing their concatenation',
		{ chunks, options: dialect },
		({ chunks, options }) => {
			assert.deepStrictEqual(
				parseChunks(chunks, options),
				parseChunks([Arr.join(chunks, '')], options),
			)
		},
		{ arbitrary: { runs: 2000, size: 20 } },
	)

	it.prop(
		'parsing one code unit at a time matches parsing the whole input',
		{ input: text(60), options: dialect },
		({ input, options }) => {
			assert.deepStrictEqual(
				parseChunks(input.length === 0 ? [] : Str.split(input, ''), options),
				parseChunks([input], options),
			)
		},
		{ arbitrary: { runs: 2000, size: 20 } },
	)

	it.effect.prop(
		'decodeString matches the parser on the whole input',
		{ chunks, options: dialect },
		Effect.fnUntraced(function* ({ chunks, options }) {
			const outcome = yield* runChannel(
				Stream.fromIterable(chunks).pipe(
					Stream.rechunk(1),
					Stream.pipeThroughChannel(Csv.decodeString(options)),
				),
			)
			assert.deepStrictEqual(outcome, parseChunks([Arr.join(chunks, '')], options))
		}),
		{ arbitrary: { runs: 300, size: 20 } },
	)

	it.effect.prop(
		'decode matches the parser for any byte split',
		{ input: text(40), cuts, options: dialect },
		Effect.fnUntraced(function* ({ input, cuts, options }) {
			const outcome = yield* runChannel(
				Stream.fromIterable(splitBytes(new TextEncoder().encode(input), cuts)).pipe(
					Stream.rechunk(1),
					Stream.pipeThroughChannel(Csv.decode(options)),
				),
			)
			assert.deepStrictEqual(outcome, parseChunks([input], options))
		}),
		{ arbitrary: { runs: 300, size: 20 } },
	)

	it.effect.prop(
		'toObjects reports the rows and the field count mismatch of the strict parser',
		{ records },
		Effect.fnUntraced(function* ({ records: { input, options, rows } }) {
			const [first] = rows
			if (first === undefined) return
			const columns = Arr.map(first, (_, i) => `c${i}`)
			const outcome = yield* runChannel(
				Stream.fromIterable(rows).pipe(
					Stream.rechunk(2),
					Stream.pipeThroughChannel(Csv.toObjects({ columns })),
					Stream.map(Rec.values),
				),
			)
			assert.deepStrictEqual(outcome, parseChunks([input], options))
		}),
		{ arbitrary: { runs: 1000, size: 20 } },
	)

	it.effect.prop(
		'parse matches the parser on the whole input',
		{ input: text(60), options: dialect },
		Effect.fnUntraced(function* ({ input, options }) {
			const expected = parseChunks([input], options)
			const exit = yield* Effect.exit(Csv.parse(input, options))
			if (expected.error === undefined) {
				assert.deepStrictEqual(exit, Exit.succeed(expected.rows))
			} else {
				assert.isTrue(Exit.isFailure(exit))
				const error = Exit.isFailure(exit) ? Cause.findError(exit.cause) : undefined
				assert.isTrue(error !== undefined && Result.isSuccess(error))
				if (error !== undefined && Result.isSuccess(error)) {
					assert.deepStrictEqual(reasonFields(error.success), expected.error)
				}
			}
		}),
		{ arbitrary: { runs: 300, size: 20 } },
	)
})

// Every character that is special in some generated encoding dialect, plus ordinary text, a formula start and a surrogate pair.
const encodedField = joined(
	['a', ' ', '=', ',', ';', '\t', '|', '"', "'", '$', '\\', '#', '\r', '\n', '\uFEFF', '😀'],
	5,
)

/** Rows that all have the same number of fields, from 1 to 4. */
const table = Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 4 }))).pipe(
	Arbitrary.flatMap((width) =>
		Arbitrary.array(Arbitrary.array(encodedField, { minLength: width, maxLength: width }), {
			maxLength: 6,
		}),
	),
)

/** Every lossless encoding option; `escapeFormulae` changes fields, so it is tested with examples. */
const encodeDialect: Arbitrary.Arbitrary<Csv.EncodeOptions> = Arbitrary.all({
	delimiter: Arbitrary.schema(Schema.Literals([',', ';', '\t', '|'])),
	quote: Arbitrary.schema(Schema.Literals(['"', "'", '$'])),
	escape: Schema.Literal('\\').pipe(Schema.UndefinedOr, Arbitrary.schema),
	recordDelimiter: Arbitrary.schema(Schema.Literals(['\n', '\r\n'])),
	quoteMode: Arbitrary.schema(Schema.Literals(['needed', 'all'])),
	bom: boolean,
	comment: Schema.Literals(['#', '=']).pipe(Schema.UndefinedOr, Arbitrary.schema),
})

/**
 * Decoding options that cannot change the rows of encoded output: the encoder
 * quotes lone fields that are empty or only whitespace, fields that contain a
 * quote, and, with the same `comment`, fields that start with the comment
 * character after any whitespace. `trim` is lossy, so it has its own property.
 */
const losslessDecodeOptions = Arbitrary.all({
	skipEmptyLines: boolean,
	relaxQuotes: boolean,
})

const decodeOptions = (
	{ delimiter, quote, escape: escapeChar, comment }: Csv.EncodeOptions,
	lossless: Csv.DecodeOptions,
): Csv.DecodeOptions => ({ ...lossless, delimiter, quote, escape: escapeChar, comment })

describe('round trip', () => {
	it.prop(
		'parsing the output of stringify gives back the rows in any dialect',
		{ rows: table, options: encodeDialect, lossless: losslessDecodeOptions },
		({ rows, options, lossless }) => {
			const outcome = parseChunks([Csv.stringify(rows, options)], decodeOptions(options, lossless))
			assert.deepStrictEqual(outcome, { rows, error: undefined })
		},
		{ arbitrary: { runs: 3000, size: 20 } },
	)

	it.prop(
		'decoding the output of stringify with trim keeps every row and only trims unquoted fields',
		{ rows: table, options: encodeDialect, lossless: losslessDecodeOptions },
		({ rows, options, lossless }) => {
			const outcome = parseChunks([Csv.stringify(rows, options)], {
				...decodeOptions(options, lossless),
				trim: true,
			})
			// A field is either quoted and kept, or unquoted and trimmed; map trimmed fields back to the original.
			const untrimmed = Arr.map(outcome.rows, (row, i) =>
				Arr.map(row, (value, j) => {
					const original = rows[i]?.[j]
					return original !== undefined && value === Str.trim(original) ? original : value
				}),
			)
			assert.deepStrictEqual({ rows: untrimmed, error: outcome.error }, { rows, error: undefined })
		},
		{ arbitrary: { runs: 3000, size: 20 } },
	)

	it.effect.prop(
		'encodeString matches stringify for any chunking of the rows',
		{
			rows: table,
			options: encodeDialect,
			chunkSize: Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 4 }))),
		},
		Effect.fnUntraced(function* ({ rows, options, chunkSize }) {
			const text = yield* Stream.fromIterable(rows).pipe(
				Stream.rechunk(chunkSize),
				Stream.pipeThroughChannel(Csv.encodeString(options)),
				Stream.mkString,
			)
			assert.strictEqual(text, Csv.stringify(rows, options))
		}),
		{ arbitrary: { runs: 300, size: 20 } },
	)

	it.effect.prop(
		'decode gives back the rows encoded by encode for any byte split',
		{ rows: table, options: encodeDialect, lossless: losslessDecodeOptions, cuts },
		Effect.fnUntraced(function* ({ rows, options, lossless, cuts }) {
			const chunks = yield* Stream.fromIterable(rows).pipe(
				Stream.pipeThroughChannel(Csv.encode(options)),
				Stream.runCollect,
			)
			const bytes = new Uint8Array(Arr.flatMap(chunks, (chunk) => [...chunk]))
			const outcome = yield* runChannel(
				Stream.fromIterable(splitBytes(bytes, cuts)).pipe(
					Stream.rechunk(1),
					Stream.pipeThroughChannel(Csv.decode(decodeOptions(options, lossless))),
				),
			)
			assert.deepStrictEqual(outcome, { rows, error: undefined })
		}),
		{ arbitrary: { runs: 300, size: 20 } },
	)

	it.effect.prop(
		'toObjects gives back the objects converted by fromObjects',
		{ rows: table },
		Effect.fnUntraced(function* ({ rows }) {
			const objects = Arr.map(rows, (row) =>
				Rec.fromEntries(Arr.map(row, (value, i) => [`c${i}`, value])),
			)
			const decoded = yield* Stream.fromIterable(objects).pipe(
				Stream.pipeThroughChannel(Csv.fromObjects()),
				Stream.pipeThroughChannel(Csv.encodeString()),
				Stream.pipeThroughChannel(Csv.decodeString()),
				Stream.pipeThroughChannel(Csv.toObjects()),
				Stream.runCollect,
			)
			assert.deepStrictEqual(decoded, objects)
		}),
		{ arbitrary: { runs: 300, size: 20 } },
	)
})
