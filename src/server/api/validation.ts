import { z } from "zod";
import { ApiError } from "./errors";

export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ApiError(422, "VALIDATION_ERROR", "Request validation failed.", result.error.issues.map((issue) => ({
      field: issue.path.join("."), message: issue.message,
    })));
  }
  return result.data;
}

const MAX_JSON_BYTES = 64 * 1024;

export async function parseJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_JSON_BYTES) throw new ApiError(413, "VALIDATION_ERROR", "Request body too large.");
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "VALIDATION_ERROR", "Expected application/json.");
  }
  let body: unknown;
  const reader = request.body?.getReader();
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0, text = "";
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_JSON_BYTES) {
          void reader.cancel().catch(() => undefined);
          throw new ApiError(413, "VALIDATION_ERROR", "Request body too large.");
        }
        text += decoder.decode(value, { stream: true });
      }
    }
    text += decoder.decode();
    body = JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (reader) void reader.cancel().catch(() => undefined);
    throw new ApiError(400, "VALIDATION_ERROR", "Malformed JSON request.");
  } finally {
    reader?.releaseLock();
  }
  return parseInput(schema, body);
}
