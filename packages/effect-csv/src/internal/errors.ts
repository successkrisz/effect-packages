/**
 * Errors raised while decoding CSV.
 *
 * @since 0.1.0
 */
import { Predicate, Schema } from 'effect'

const TypeId = '~effect-csv/Csv/CsvError'

/**
 * Error reason raised when the input ends inside a quoted field.
 *
 * @category errors
 * @since 0.1.0
 */
export class UnclosedQuote extends Schema.TaggedError<
	UnclosedQuote,
	{ readonly brand: unique symbol }
>()('UnclosedQuote', { line: Schema.Finite }) {
	override get message() {
		return `Unclosed quote in the record starting on line ${this.line}`
	}
}

/**
 * Error reason raised when a quote appears where RFC 4180 does not allow one.
 *
 * **Details**
 *
 * That is either a character other than a delimiter or line break after a
 * closing quote, or a quote inside an unquoted field. With `trim`, whitespace
 * other than the quote character is allowed after a closing quote, and with
 * `relaxQuotes`, a quote inside an unquoted field is kept as text. `fieldIndex` is the 0-based index of the
 * field within its record.
 *
 * @category errors
 * @since 0.1.0
 */
export class InvalidQuote extends Schema.TaggedError<
	InvalidQuote,
	{ readonly brand: unique symbol }
>()('InvalidQuote', { line: Schema.Finite, fieldIndex: Schema.Finite }) {
	override get message() {
		return `Invalid quote in field ${this.fieldIndex} of the record starting on line ${this.line}`
	}
}

/**
 * Error reason raised when a record has a different number of fields than the
 * first record, or than the columns of `toObjects`, and `relaxColumnCount` is
 * off.
 *
 * @category errors
 * @since 0.1.0
 */
export class FieldCountMismatch extends Schema.TaggedError<
	FieldCountMismatch,
	{ readonly brand: unique symbol }
>()('FieldCountMismatch', {
	line: Schema.Finite,
	expected: Schema.Finite,
	actual: Schema.Finite,
}) {
	override get message() {
		return `Expected ${this.expected} fields but found ${this.actual} in the record starting on line ${this.line}`
	}
}

/**
 * Error reason raised when a record grows beyond `maxRecordSize` UTF-16 code
 * units.
 *
 * @category errors
 * @since 0.1.0
 */
export class RecordTooLarge extends Schema.TaggedError<
	RecordTooLarge,
	{ readonly brand: unique symbol }
>()('RecordTooLarge', { line: Schema.Finite, maxRecordSize: Schema.Finite }) {
	override get message() {
		return `The record starting on line ${this.line} exceeds the maximum size of ${this.maxRecordSize} UTF-16 code units`
	}
}

/**
 * Error reason raised when a header row cannot name the columns of an object.
 *
 * **Details**
 *
 * `problem` is `"Empty"` for an empty column name and `"Duplicate"` for a name
 * that an earlier column already uses. `fieldIndex` is the 0-based index of
 * the offending field, and `name` is its value.
 *
 * @category errors
 * @since 0.1.0
 */
// @effect-diagnostics-next-line errorPayloadShadowsName:off -- The public error exposes the CSV header as name, including when it is empty.
export class InvalidHeader extends Schema.TaggedError<
	InvalidHeader,
	{ readonly brand: unique symbol }
>()('InvalidHeader', {
	line: Schema.Finite,
	fieldIndex: Schema.Finite,
	name: Schema.String,
	problem: Schema.Literals(['Empty', 'Duplicate']),
}) {
	override get message() {
		const column = this.problem === 'Empty'
			? 'Empty column name'
			: `Duplicate column name "${this.name}"`
		return `${column} in field ${this.fieldIndex} of the header on line ${this.line}`
	}
}

/**
 * Union of CSV decoding error reasons.
 *
 * @category errors
 * @since 0.1.0
 */
export type CsvErrorReason =
	| UnclosedQuote
	| InvalidQuote
	| FieldCountMismatch
	| RecordTooLarge
	| InvalidHeader

/**
 * Error raised when CSV input is malformed.
 *
 * **Details**
 *
 * The `reason` identifies the problem. Every reason carries `line`, the
 * 1-based physical line on which the failing record starts, counting line
 * breaks inside quoted fields. Use `Effect.catchReason` or
 * `Stream.catchReason` to handle one reason.
 *
 * @category errors
 * @since 0.1.0
 */
export class CsvError extends Schema.TaggedError<CsvError, { readonly brand: unique symbol }>()(
	'CsvError',
	{
		reason: Schema.Union([
			UnclosedQuote,
			InvalidQuote,
			FieldCountMismatch,
			RecordTooLarge,
			InvalidHeader,
		]),
	},
) {
	/**
	 * Marks this value as a CSV error for runtime guards.
	 *
	 * @since 0.1.0
	 */
	readonly [TypeId] = TypeId

	/**
	 * Delegates the public message to the underlying reason.
	 *
	 * @since 0.1.0
	 */
	override get message() {
		return this.reason.message
	}
}

/**
 * Checks whether a value is a `CsvError`.
 *
 * @category guards
 * @since 0.1.0
 */
export const isCsvError = (u: unknown): u is CsvError => Predicate.hasProperty(u, TypeId)
