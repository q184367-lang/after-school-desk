import { expect, it } from "vitest";
// @ts-expect-error JavaScript service boundary
import {
  allowRequest,
  clientIp,
  rateLimitSize,
  resetRateLimits,
} from "../server/rate-limit.mjs";

it("没有可信代理时忽略可伪造的转发地址，并使用套接字地址", () => {
  const headers = { "x-forwarded-for": "203.0.113.9, 10.0.0.1", "x-real-ip": "203.0.113.8" };
  expect(clientIp(headers, { trustForwarded: false, socketAddress: "127.0.0.1" })).toBe("127.0.0.1");
  expect(clientIp(headers, { trustForwarded: true, socketAddress: "127.0.0.1" })).toBe("203.0.113.9");
  expect(
    clientIp(
      { "cf-connecting-ip": "198.51.100.8", "x-forwarded-for": "203.0.113.9" },
      { trustForwarded: false, socketAddress: "127.0.0.1" },
    ),
  ).toBe("198.51.100.8");
});

it("过期的地址计数会被清掉，避免表无限变大", () => {
  resetRateLimits();
  expect(allowRequest("stale-ip", 0)).toBe(true);
  expect(rateLimitSize()).toBe(1);
  expect(allowRequest("fresh-ip", 60_001)).toBe(true);
  expect(rateLimitSize()).toBe(1);
  resetRateLimits();
});
