import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_TRUST_CF = process.env.TRUST_CF_CONNECTING_IP;
const headersMock = vi.fn<() => Promise<Headers>>();

vi.mock("next/headers", () => ({
  headers: () => headersMock(),
}));

describe("getClientRateLimitIdentifier", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.TRUST_CF_CONNECTING_IP;
  });

  afterEach(() => {
    if (ORIGINAL_TRUST_CF === undefined) {
      delete process.env.TRUST_CF_CONNECTING_IP;
    } else {
      process.env.TRUST_CF_CONNECTING_IP = ORIGINAL_TRUST_CF;
    }
  });

  it("produces identical buckets across User-Agent and Accept-Language rotations", async () => {
    const { getClientRateLimitIdentifier } = await import("./rateLimit");

    headersMock.mockResolvedValueOnce(
      new Headers({
        "accept-language": "en-US",
        "user-agent": "Mozilla/5.0 (Attempt 1)",
        "x-vercel-forwarded-for": "203.0.113.10",
      }),
    );
    const first = await getClientRateLimitIdentifier();

    headersMock.mockResolvedValueOnce(
      new Headers({
        "accept-language": "nl-BE",
        "user-agent": "curl/8.7.1 (Attempt 2)",
        "x-vercel-forwarded-for": "203.0.113.10",
      }),
    );
    const second = await getClientRateLimitIdentifier();

    expect(first).toBe(second);
  });

  it("ignores spoofed cf-connecting-ip and x-forwarded-for on Vercel by default", async () => {
    const { getClientRateLimitIdentifier } = await import("./rateLimit");

    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "192.0.2.1",
        "x-forwarded-for": "10.0.0.1, 198.51.100.42",
        "x-vercel-forwarded-for": "198.51.100.42",
      }),
    );
    const firstAttempt = await getClientRateLimitIdentifier();

    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "192.0.2.99",
        "x-forwarded-for": "172.16.0.9, 198.51.100.42",
        "x-vercel-forwarded-for": "198.51.100.42",
      }),
    );
    const secondAttempt = await getClientRateLimitIdentifier();

    expect(firstAttempt).toBe(secondAttempt);
  });

  it("honors cf-connecting-ip only when TRUST_CF_CONNECTING_IP=true is explicitly enabled", async () => {
    process.env.TRUST_CF_CONNECTING_IP = "true";
    const { getClientRateLimitIdentifier } = await import("./rateLimit");

    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "203.0.113.77",
        "x-vercel-forwarded-for": "172.68.10.1",
      }),
    );
    const cloudflareBucket = await getClientRateLimitIdentifier();

    delete process.env.TRUST_CF_CONNECTING_IP;
    headersMock.mockResolvedValueOnce(
      new Headers({
        "x-vercel-forwarded-for": "203.0.113.77",
      }),
    );
    const directSameIpBucket = await getClientRateLimitIdentifier();

    expect(cloudflareBucket).toBe(directSameIpBucket);
  });
});
