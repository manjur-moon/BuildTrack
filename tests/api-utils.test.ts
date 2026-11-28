import { describe, it, expect } from "vitest";
import { z } from "zod";
import { ApiError } from "../src/server/api/errors";
import { parseInput, parseJson } from "../src/server/api/validation";
import { parsePagination } from "../src/server/api/pagination";

describe("API foundation validation", () => {
  it("rejects unknown request properties", () => {
    expect(() => parseInput(z.strictObject({ name: z.string() }), { name: "A", organizationId: "spoofed" })).toThrow(ApiError);
  });
  it("defaults to 20 rows and page 1", () => {
    expect(parsePagination(new URLSearchParams())).toEqual({ page: 1, limit: 20, skip: 0, take: 20 });
  });
  it("rejects 101 rows", () => {
    expect(() => parsePagination(new URLSearchParams("limit=101"))).toThrow(ApiError);
  });
  it("rejects invalid page", () => {
    expect(() => parsePagination(new URLSearchParams("page=0"))).toThrow(ApiError);
  });
});

describe("Bounded JSON request reading", () => {
  const schema = z.strictObject({ name: z.string() });
  const json = (body: string, headers: Record<string, string> = {}) => new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body });
  it("accepts UTF-8 JSON and media-type parameters", async () => {
    await expect(parseJson(json(JSON.stringify({ name: "বাংলা" }), { "Content-Type": "application/json; charset=utf-8" }), schema)).resolves.toEqual({ name: "বাংলা" });
  });
  it("rejects oversized input without a Content-Length header", async () => {
    await expect(parseJson(json(JSON.stringify({ name: "x".repeat(65536) })), schema)).rejects.toMatchObject({ status: 413 });
  });
  it("counts UTF-8 bytes, not characters", async () => {
    await expect(parseJson(json(JSON.stringify({ name: "আ".repeat(23000) })), schema)).rejects.toMatchObject({ status: 413 });
  });
  it("rejects a false small Content-Length", async () => {
    await expect(parseJson(json(JSON.stringify({ name: "x".repeat(65536) }), { "Content-Length": "1" }), schema)).rejects.toMatchObject({ status: 413 });
  });
  it("rejects malformed JSON and incorrect media types", async () => {
    await expect(parseJson(json("{"), schema)).rejects.toMatchObject({ status: 400 });
    await expect(parseJson(json("{}", { "Content-Type": "text/application/json" }), schema)).rejects.toMatchObject({ status: 415 });
  });
});
