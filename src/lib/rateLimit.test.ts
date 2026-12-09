import { beforeEach, describe, expect, it, vi } from "vitest";

const headersMock = vi.fn<() => Promise<Headers>>();

vi.mock("next/headers", () => ({
  headers: () => headersMock(),
}));

describe("getClientRateLimitIdentifier", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("produces identical buckets across User-Agent and Accept-Language rotations", async () => {
    const { getClientRateLimitIdentifier } = await import("./rateLimit");

    headersMock.mockResolvedValueOnce(
      new Headers({
        "accept-language": "en-US",
        "cf-connecting-ip": "203.0.113.10",
        "user-agent": "Mozilla/5.0 (Attempt 1)",
      }),
    );
    const first = await getClientRateLimitIdentifier();

    headersMock.mockResolvedValueOnce(
      new Headers({
        "accept-language": "nl-BE",
        "cf-connecting-ip": "203.0.113.10",
        "user-agent": "curl/8.7.1 (Attempt 2)",
      }),
    );
    const second = await getClientRateLimitIdentifier();

    expect(first).toBe(second);
  });

  it("prefers trusted Cloudflare/Vercel IP headers over spoofed X-Forwarded-For", async () => {
    const { getClientRateLimitIdentifier } = await import("./rateLimit");

    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "198.51.100.42",
        "x-forwarded-for": "10.0.0.1, 198.51.100.42",
      }),
    );
    const spoofAttempt = await getClientRateLimitIdentifier();

    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "198.51.100.42",
        "x-forwarded-for": "172.16.0.9, 198.51.100.42",
      }),
    );
    const secondSpoofAttempt = await getClientRateLimitIdentifier();

    expect(spoofAttempt).toBe(secondSpoofAttempt);
  });
});
