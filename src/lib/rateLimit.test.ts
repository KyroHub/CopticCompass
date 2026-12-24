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

  it("ignores spoofed cf-connecting-ip when x-vercel-forwarded-for is not a Cloudflare proxy IP", async () => {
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

  it("automatically restores cf-connecting-ip when x-vercel-forwarded-for belongs to Cloudflare IPv4 or IPv6 CIDRs", async () => {
    const { getClientRateLimitIdentifier, isCloudflareProxyIp } =
      await import("./rateLimit");

    expect(isCloudflareProxyIp("172.71.30.107")).toBe(true);
    expect(isCloudflareProxyIp("::ffff:104.23.111.28")).toBe(true);
    expect(isCloudflareProxyIp("2606:4700::6810:1")).toBe(true);
    expect(isCloudflareProxyIp("198.51.100.42")).toBe(false);

    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "203.0.113.77",
        "x-vercel-forwarded-for": "172.71.30.107",
      }),
    );
    const cloudflareIpv4Bucket = await getClientRateLimitIdentifier();

    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "203.0.113.77",
        "x-vercel-forwarded-for": "2606:4700::6810:1",
      }),
    );
    const cloudflareIpv6Bucket = await getClientRateLimitIdentifier();

    headersMock.mockResolvedValueOnce(
      new Headers({
        "x-vercel-forwarded-for": "203.0.113.77",
      }),
    );
    const directSameIpBucket = await getClientRateLimitIdentifier();

    expect(cloudflareIpv4Bucket).toBe(directSameIpBucket);
    expect(cloudflareIpv6Bucket).toBe(directSameIpBucket);
  });

  it("supports explicit TRUST_CF_CONNECTING_IP=true and TRUST_CF_CONNECTING_IP=false overrides", async () => {
    const { getClientRateLimitIdentifier } = await import("./rateLimit");

    process.env.TRUST_CF_CONNECTING_IP = "true";
    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "203.0.113.77",
        "x-real-ip": "198.51.100.10",
      }),
    );
    const forcedTrustedBucket = await getClientRateLimitIdentifier();

    delete process.env.TRUST_CF_CONNECTING_IP;
    headersMock.mockResolvedValueOnce(
      new Headers({
        "x-vercel-forwarded-for": "203.0.113.77",
      }),
    );
    const directBucket = await getClientRateLimitIdentifier();
    expect(forcedTrustedBucket).toBe(directBucket);

    process.env.TRUST_CF_CONNECTING_IP = "false";
    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "203.0.113.77",
        "x-vercel-forwarded-for": "172.71.30.107",
      }),
    );
    const forcedDisabledBucket = await getClientRateLimitIdentifier();
    expect(forcedDisabledBucket).not.toBe(directBucket);
  });
});
