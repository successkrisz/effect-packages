import { Effect, Schema, String as Str } from 'effect'
import type { AwsAPIGatewayProxyEvent, AwsAPIGatewayProxyEventV2 } from '../aws.ts'

/** Determine if a content type should be treated as JSON. */
export const isJsonContentType = (contentType: string | undefined): boolean => {
	if (contentType === undefined || contentType.length === 0) return false
	const normalized = Str.toLowerCase(contentType)
	return (
		Str.includes('application/json')(normalized) ||
		Str.includes('application/vnd.api+json')(normalized) ||
		Str.endsWith('+json')(normalized)
	)
}

/**
 * Parse JSON request bodies for API Gateway proxy events.
 *
 * - Respects `isBase64Encoded` by decoding the body when true
 * - Accepts any media type ending with `+json` or common JSON content types
 * - Returns the parsed JSON and preserves the original body at `rawBody`
 */

export const jsonBodyParser = <T extends AwsAPIGatewayProxyEvent | AwsAPIGatewayProxyEventV2>(
	event: T,
): Effect.Effect<Omit<T, 'body'> & { body?: unknown; rawBody?: T['body'] }, Schema.SchemaError> => {
	if (
		// v1 has null when absent, v2 is undefined when absent
		event.body != null &&
		isJsonContentType(event.headers['content-type'])
	) {
		const { body } = event
		const decodedBody = event.isBase64Encoded === true
			? Buffer.from(body, 'base64').toString()
			: body
		return Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown))(decodedBody).pipe(
			Effect.map((jsonBody) => ({
				...event,
				body: jsonBody,
				rawBody: body,
			})),
		)
	}

	return Effect.succeed(event)
}
