/**
 * Reusable building blocks for RFC 9457 (Problem Details for HTTP APIs)
 * with Effect HttpApi.
 *
 * @see https://www.rfc-editor.org/rfc/rfc9457.html
 * @since 1.0.0
 */
import {
	Array as Arr,
	Effect,
	ErrorReporter,
	Option,
	pipe,
	Record as Rec,
	Schema,
	SchemaIssue,
	String as Str,
} from 'effect'
import { HttpRouter, HttpServerRespondable, HttpServerResponse } from 'effect/http'
import { HttpApiError, HttpApiSchema } from 'effect/http-api'

/**
 * RFC 9110 reason phrases for all 4xx and 5xx status codes, used as the default
 * problem `title`.
 *
 * @since 1.0.0
 * @category constants
 */
export const statusTitles = {
	400: 'Bad Request',
	401: 'Unauthorized',
	402: 'Payment Required',
	403: 'Forbidden',
	404: 'Not Found',
	405: 'Method Not Allowed',
	406: 'Not Acceptable',
	407: 'Proxy Authentication Required',
	408: 'Request Timeout',
	409: 'Conflict',
	410: 'Gone',
	411: 'Length Required',
	412: 'Precondition Failed',
	413: 'Content Too Large',
	414: 'URI Too Long',
	415: 'Unsupported Media Type',
	416: 'Range Not Satisfiable',
	417: 'Expectation Failed',
	418: "I'm a Teapot",
	421: 'Misdirected Request',
	422: 'Unprocessable Content',
	423: 'Locked',
	424: 'Failed Dependency',
	425: 'Too Early',
	426: 'Upgrade Required',
	428: 'Precondition Required',
	429: 'Too Many Requests',
	431: 'Request Header Fields Too Large',
	451: 'Unavailable For Legal Reasons',
	500: 'Internal Server Error',
	501: 'Not Implemented',
	502: 'Bad Gateway',
	503: 'Service Unavailable',
	504: 'Gateway Timeout',
	505: 'HTTP Version Not Supported',
	506: 'Variant Also Negotiates',
	507: 'Insufficient Storage',
	508: 'Loop Detected',
	510: 'Not Extended',
	511: 'Network Authentication Required',
} as const

/**
 * A 4xx or 5xx status code with a known title.
 *
 * @since 1.0.0
 * @category models
 */
export type StatusCode = keyof typeof statusTitles

type ProblemBaseKeys = 'type' | 'title' | 'status' | 'detail' | 'instance'
type ProblemResponseBody = {
	readonly type: string
	readonly title: string
	readonly status: StatusCode
	readonly detail: string
	readonly instance?: string
} & Record<string, unknown>
type ProblemExtensions =
	& { readonly [K in ProblemBaseKeys]?: never }
	& Readonly<Record<string, unknown>>

type OpenApiSpec = Record<string, unknown>

const problemJsonContentType = 'application/problem+json'
const validationProblemSchemaName = 'HttpApiProblemDetailValidationError'
const validationProblemDetail = 'The request did not match the expected schema'
// Effect currently injects BadRequestFromSchemaError as this schema ref in 400 responses.
const effectValidationProblemSchemaRef = '#/components/schemas/effect_HttpApiSchemaError'
const validationProblemSchemaRef = `#/components/schemas/${validationProblemSchemaName}`
const standardSchemaV1Formatter = SchemaIssue.makeFormatterStandardSchemaV1()
const textDecoder = new TextDecoder()

const ValidationIssue = Schema.Struct({
	detail: Schema.String,
	pointer: Schema.optional(Schema.String),
})

const ProblemDetailWireShape = Schema.Struct({
	type: Schema.String,
	title: Schema.String,
	status: Schema.Finite,
	detail: Schema.String,
})

const decodeProblemDetailWireShape = Schema.decodeUnknownOption(
	Schema.fromJsonString(ProblemDetailWireShape),
)

function isStatusCode(status: number): status is StatusCode {
	return Rec.has<string, string>(statusTitles, String(status))
}

function slugify(value: string): string {
	return pipe(value, Str.toLowerCase, Str.replace(/[^a-z0-9]+/g, '-'), Str.replace(/^-+|-+$/g, ''))
}

function problemTypeFromStatus(status: StatusCode, prefix: string): string {
	return `${prefix}${slugify(statusTitles[status])}`
}

function isJsonContentType(contentType: string): boolean {
	return contentType === 'application/json' || Str.startsWith('application/json;')(contentType)
}

function makeProblemBody(
	status: StatusCode,
	detail: string,
	options?: {
		readonly type?: string
		readonly title?: string
		readonly instance?: string
		readonly extensions?: ProblemExtensions
	},
): ProblemResponseBody {
	return {
		...options?.extensions,
		type: options?.type ?? 'about:blank',
		title: options?.title ?? statusTitles[status],
		status,
		detail,
		instance: options?.instance,
	}
}

function makeProblemSchema<
	Tag extends string,
	S extends StatusCode,
	Fields extends Schema.Struct.Fields,
>(tag: Tag, status: S, extensions: Fields) {
	const type = Schema.withConstructorDefault<typeof Schema.String>(Effect.succeed('about:blank'))(
		Schema.String,
	)
	const title = Schema.withConstructorDefault<typeof Schema.String>(
		Effect.succeed(statusTitles[status]),
	)(Schema.String)
	const statusField = Schema.Literal(status)

	return Schema.Struct({
		_tag: Schema.tagDefaultOmit(tag),
		type,
		title,
		status: Schema.withConstructorDefault<typeof statusField>(Effect.succeed(status))(statusField),
		detail: Schema.String,
		instance: Schema.optional(Schema.String),
		...extensions,
	}).pipe(HttpApiSchema.asJson({ contentType: problemJsonContentType }))
}

function makeFallbackResponse(status: StatusCode, typePrefix: string) {
	const detail = status === 400
		? validationProblemDetail
		: status === 500
			? 'An unexpected error occurred'
			: statusTitles[status]
	const type = status === 400
		? `${typePrefix}schema-error`
		: problemTypeFromStatus(status, typePrefix)

	return HttpServerResponse.jsonUnsafe(makeProblemBody(status, detail, { type }), {
		status,
		contentType: problemJsonContentType,
	})
}

function isEffectValidationProblemSchema(schema: unknown): boolean {
	return (
		typeof schema === 'object' &&
		schema !== null &&
		'$ref' in schema &&
		(schema as { readonly $ref?: unknown }).$ref === effectValidationProblemSchemaRef
	)
}

function validationProblemContent() {
	return {
		schema: {
			$ref: validationProblemSchemaRef,
		},
	}
}

function mergeValidationProblemEntry(source: Record<string, unknown>): Record<string, unknown> {
	return {
		...source,
		schema: isEffectValidationProblemSchema(source.schema)
			? validationProblemContent().schema
			: source.schema,
	}
}

function rewriteValidationProblemContent(
	content: Record<string, unknown> | undefined,
): Record<string, unknown> {
	const { 'application/json': jsonEntry, ...rest } = content ?? {}
	const source = (rest[problemJsonContentType] ?? jsonEntry) as Record<string, unknown> | undefined

	return {
		...rest,
		[problemJsonContentType]: Option.fromNullishOr(source).pipe(
			Option.map(mergeValidationProblemEntry),
			Option.getOrElse(validationProblemContent),
		),
	}
}

function normalizeValidationDescription(description: unknown): string {
	if (typeof description !== 'string') {
		return 'Bad Request'
	}

	const cleaned = Arr.filter(
		Str.split(description, ' | '),
		(entry) => entry.length > 0 && entry !== 'BadRequest' && entry !== '<No Content>',
	)

	return cleaned.length > 0 ? Arr.join(cleaned, ' | ') : 'Bad Request'
}

function hasRequestValidation(operation: Record<string, unknown>): boolean {
	if (operation.requestBody !== undefined) {
		return true
	}
	const parameters = operation.parameters
	return Arr.isArray(parameters) && parameters.length > 0
}

function isProblemDetailJsonBody(status: number, body: Uint8Array): boolean {
	const decoded = decodeProblemDetailWireShape(textDecoder.decode(body))
	return Option.isSome(decoded) && decoded.value.status === status
}

function isValidationProblemError(
	error: unknown,
): error is Schema.SchemaError | HttpApiError.HttpApiSchemaError {
	return Schema.isSchemaError(error) || HttpApiError.HttpApiSchemaError.is(error)
}

function validationResponseFromError(
	error: Schema.SchemaError | HttpApiError.HttpApiSchemaError,
	typePrefix: string,
): HttpServerResponse.HttpServerResponse {
	const schemaError = Schema.isSchemaError(error) ? error : error.cause
	return ValidationProblem.toResponse(schemaError, { typePrefix })
}

/**
 * Create a problem-detail error class for a tag and status code.
 *
 * The returned function takes optional extension fields and returns a
 * `Schema.Error` class. Its instances are encoded as `application/problem+json`
 * with `type` defaulting to `about:blank` and `title` derived from the status.
 * The class can be used directly in `HttpApiEndpoint` error declarations.
 *
 * @example
 * ```ts
 * import { Schema } from 'effect'
 * import { HttpApiProblemDetail as ProblemDetail } from '@ballatech/effect-problem-json'
 *
 * const DuplicateTitle = ProblemDetail.ProblemError('DuplicateTitle', 422)({
 *   existingId: Schema.Number,
 * })
 *
 * const error = new DuplicateTitle({ detail: 'Title already exists', existingId: 42 })
 * ```
 *
 * @since 1.0.0
 * @category constructors
 */
export function ProblemError<Tag extends string, Status extends StatusCode>(
	tag: Tag,
	status: Status,
) {
	return <Fields extends Schema.Struct.Fields = Record<never, never>>(extensions?: Fields) => {
		const schema = makeProblemSchema(tag, status, (extensions ?? {}) as Fields)
		type ProblemBrand = {
			[HttpServerRespondable.symbol](): Effect.Effect<HttpServerResponse.HttpServerResponse>
		}
		type ProblemShape = typeof schema.Type & ProblemBrand

		const ProblemHttpError = Schema.Error<ProblemShape, ProblemBrand>(
			`@ballatech/effect-problem-json/${tag}`,
		)(schema, {
			description: tag,
			httpApiStatus: status,
		})
		const encode = Schema.encodeUnknownEffect(schema)
		// This patches the generated Error constructor with the runtime pieces
		// Effect HttpApi does not expose declaratively yet.
		const Prototype = ProblemHttpError as unknown as { prototype: ProblemShape }
		const descriptors: PropertyDescriptorMap = {
			[HttpServerRespondable.symbol]: {
				value(this: ProblemShape) {
					return encode(this).pipe(
						Effect.map((encoded) =>
							HttpServerResponse.jsonUnsafe(encoded, {
								status,
								contentType: problemJsonContentType,
							})
						),
						Effect.orDie,
					)
				},
			},
		}

		if (status < 500) {
			descriptors[ErrorReporter.ignore] = {
				value: true,
				writable: false,
				enumerable: true,
			}
		}

		Object.defineProperties(Prototype.prototype, descriptors)

		return ProblemHttpError
	}
}

/**
 * Create an ad-hoc `application/problem+json` response.
 *
 * @since 1.0.0
 * @category constructors
 */
export function makeResponse(
	status: StatusCode,
	detail: string,
	options?: {
		readonly type?: string
		readonly title?: string
		readonly instance?: string
		readonly extensions?: ProblemExtensions
	},
): HttpServerResponse.HttpServerResponse {
	return HttpServerResponse.jsonUnsafe(makeProblemBody(status, detail, options), {
		status,
		contentType: problemJsonContentType,
	})
}

/**
 * Convert a `SchemaError` into problem `errors` entries. Each entry has a
 * `detail` message and, when the issue has a path, a JSON Pointer in `pointer`.
 *
 * @since 1.0.0
 * @category utils
 */
export function formatSchemaIssues(
	error: Schema.SchemaError,
): Array<{ readonly detail: string; readonly pointer?: string }> {
	return Arr.map(
		standardSchemaV1Formatter(error.issue).issues,
		({ path, message }) =>
			path !== undefined && path.length > 0
				? { detail: message, pointer: `#/${Arr.join(Arr.map(path, String), '/')}` }
				: { detail: message },
	)
}

const ValidationProblemBase = ProblemError(
	'ValidationProblem',
	400,
)({
	errors: Schema.Array(ValidationIssue),
})

/**
 * `400` problem-detail error for schema validation failures, with an `errors`
 * array built by `formatSchemaIssues`.
 *
 * - `fromSchemaError` creates an error instance to fail with.
 * - `toResponse` creates an `HttpServerResponse` directly, for plain `HttpRouter` routes.
 *
 * @since 1.0.0
 * @category errors
 */
export const ValidationProblem = Object.assign(ValidationProblemBase, {
	fromSchemaError(
		error: Schema.SchemaError,
		options?: {
			readonly type?: string
			readonly detail?: string
			readonly instance?: string
		},
	) {
		return new ValidationProblemBase({
			type: options?.type ?? 'about:blank',
			detail: options?.detail ?? validationProblemDetail,
			instance: options?.instance,
			errors: formatSchemaIssues(error),
		})
	},

	toResponse(
		error: Schema.SchemaError,
		options?: {
			readonly typePrefix?: string
			readonly detail?: string
			readonly instance?: string
		},
	): HttpServerResponse.HttpServerResponse {
		return makeResponse(400, options?.detail ?? validationProblemDetail, {
			type: `${options?.typePrefix ?? '/problems/'}schema-error`,
			instance: options?.instance,
			extensions: {
				errors: formatSchemaIssues(error),
			},
		})
	},
})

/**
 * Global `HttpRouter` middleware that turns framework-generated errors into
 * problem+json responses.
 *
 * - Catches `SchemaError`s and returns a validation problem.
 * - Rewrites empty-body 4xx/5xx responses (including `HttpApi`'s built-in
 *   validation 400) to problem+json.
 * - Fixes the content type of JSON error responses that already have an RFC 9457 body.
 * - Logs defects and returns a safe `500` problem detail.
 *
 * @since 1.0.0
 * @category middleware
 */
export function middleware(options?: { readonly typePrefix?: string }) {
	const prefix = options?.typePrefix ?? '/problems/'
	const safeServerError = makeFallbackResponse(500, prefix)

	return HttpRouter.middleware<{
		provides: never
		handles: Schema.SchemaError | HttpApiError.HttpApiSchemaError
	}>()(
		(httpEffect) =>
			httpEffect.pipe(
				Effect.catchIf(
					isValidationProblemError,
					(error) => Effect.succeed(validationResponseFromError(error, prefix)),
				),
				Effect.map((response) => {
					if (
						response.body._tag === 'Empty' &&
						response.status >= 400 &&
						isStatusCode(response.status)
					) {
						const fallback = makeFallbackResponse(response.status, prefix)
						if (fallback.body._tag === 'Uint8Array') {
							return HttpServerResponse.uint8Array(fallback.body.body, {
								status: fallback.status,
								statusText: response.statusText,
								headers: response.headers,
								cookies: response.cookies,
								contentType: fallback.body.contentType,
							})
						}
						return fallback
					}
					if (
						response.status >= 400 &&
						isStatusCode(response.status) &&
						response.body._tag === 'Uint8Array' &&
						isJsonContentType(response.body.contentType) &&
						isProblemDetailJsonBody(response.status, response.body.body)
					) {
						return HttpServerResponse.uint8Array(response.body.body, {
							status: response.status,
							statusText: response.statusText,
							headers: response.headers,
							cookies: response.cookies,
							contentType: problemJsonContentType,
						})
					}
					return response
				}),
				Effect.catchDefect((defect) => {
					if (isValidationProblemError(defect)) {
						return Effect.succeed(validationResponseFromError(defect, prefix))
					}

					return Effect.as(Effect.logError(defect), safeServerError)
				}),
			),
		{ global: true },
	)
}

const validationProblemSchema = {
	type: 'object',
	properties: {
		type: { type: 'string' },
		title: { type: 'string', enum: ['Bad Request'] },
		status: { type: 'integer', enum: [400] },
		detail: { type: 'string' },
		errors: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					detail: { type: 'string' },
					pointer: { type: 'string' },
				},
				required: ['detail'],
				additionalProperties: false,
			},
		},
	},
	required: ['type', 'title', 'status', 'detail', 'errors'],
	additionalProperties: false,
} as const

/**
 * `OpenApi.Transform` that documents `400` responses as RFC 9457 validation
 * problems instead of `HttpApi`'s default validation error schema.
 *
 * @since 1.0.0
 * @category utils
 */
export function openApiTransform(spec: OpenApiSpec): OpenApiSpec {
	const result = structuredClone(spec)
	const components = (result.components as Record<string, unknown> | undefined) ?? {}
	result.components = components

	const schemas = (components.schemas as Record<string, unknown> | undefined) ?? {}
	components.schemas = schemas

	delete schemas.effect_HttpApiSchemaError
	schemas[validationProblemSchemaName] = validationProblemSchema

	const paths = result.paths as Record<string, Record<string, Record<string, unknown>>> | undefined

	for (const path of Rec.values(paths ?? {})) {
		for (const operation of Rec.values(path)) {
			const responses = operation.responses as Record<string, Record<string, unknown>> | undefined
			const response = responses?.['400']
			if (response === undefined) {
				if (!hasRequestValidation(operation)) continue
				const nextResponses = responses ?? {}
				operation.responses = nextResponses
				nextResponses['400'] = {
					description: 'Bad Request',
					content: rewriteValidationProblemContent(undefined),
				}
				continue
			}

			const content = response.content as Record<string, unknown> | undefined
			response.content = rewriteValidationProblemContent(content)
			response.description = normalizeValidationDescription(response.description)
		}
	}

	return result
}

/**
 * Built-in `400` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const BadRequest = ProblemError('BadRequest', 400)()
/**
 * Built-in `401` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const Unauthorized = ProblemError('Unauthorized', 401)()
/**
 * Built-in `402` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const PaymentRequired = ProblemError('PaymentRequired', 402)()
/**
 * Built-in `403` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const Forbidden = ProblemError('Forbidden', 403)()
/**
 * Built-in `404` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const NotFound = ProblemError('NotFound', 404)()
/**
 * Built-in `405` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const MethodNotAllowed = ProblemError('MethodNotAllowed', 405)()
/**
 * Built-in `409` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const Conflict = ProblemError('Conflict', 409)()
/**
 * Built-in `410` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const Gone = ProblemError('Gone', 410)()
/**
 * Built-in `422` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const UnprocessableContent = ProblemError('UnprocessableContent', 422)()
/**
 * Built-in `429` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const TooManyRequests = ProblemError('TooManyRequests', 429)()
/**
 * Built-in `500` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const InternalServerError = ProblemError('InternalServerError', 500)()
/**
 * Built-in `501` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const NotImplemented = ProblemError('NotImplemented', 501)()
/**
 * Built-in `502` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const BadGateway = ProblemError('BadGateway', 502)()
/**
 * Built-in `503` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const ServiceUnavailable = ProblemError('ServiceUnavailable', 503)()
/**
 * Built-in `504` problem-detail error.
 *
 * @since 1.0.0
 * @category errors
 */
export const GatewayTimeout = ProblemError('GatewayTimeout', 504)()
