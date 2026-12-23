import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * docs/decisions/0308 — a confirmed signup whose `next` is the root lands on
 * /my, not on the landing; a deeper `next` still wins, and the recorded
 * signup keeps the original `next`. Both success branches. Supabase is mocked,
 * as in route.acquisition.test.ts.
 */
const verifyOtp = vi.fn();
const exchangeCodeForSession = vi.fn();
const recordServerFunnelEvent = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { verifyOtp, exchangeCodeForSession },
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  }),
}));
vi.mock("@/lib/funnelEventServer", () => ({
  recordServerFunnelEvent: (...args: unknown[]) => recordServerFunnelEvent(...args),
}));

afterEach(() => {
  verifyOtp.mockReset();
  exchangeCodeForSession.mockReset();
  recordServerFunnelEvent.mockReset();
});

async function location(query: string) {
  const { GET } = await import("./route");
  return (await GET(new NextRequest(`http://localhost:3000/auth/confirm?${query}`))).headers.get("location");
}

describe("GET /auth/confirm — where a confirmed learner lands", () => {
  it.each([["next=%2F"], [""]])("token_hash, %s → / (the landing decides, 0353), and the signup is recorded at /", async (next) => {
    verifyOtp.mockResolvedValue({ error: null });
    expect(await location(`token_hash=abc&type=email&${next}`)).toBe("http://localhost:3000/");
    expect(recordServerFunnelEvent).toHaveBeenCalledWith("signup", expect.objectContaining({ path: "/" }));
  });

  it("code, next=/ → / (0353)", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null });
    expect(await location("code=xyz&next=%2F")).toBe("http://localhost:3000/");
  });

  it("a deeper next wins on both branches", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    exchangeCodeForSession.mockResolvedValue({ error: null });
    expect(await location("token_hash=abc&type=email&next=%2Fcourses%2Fc%2Fl")).toBe("http://localhost:3000/courses/c/l");
    expect(await location("code=xyz&next=%2Freset-password")).toBe("http://localhost:3000/reset-password");
  });

  it("a failed confirmation still goes to /login, never to /my", async () => {
    verifyOtp.mockResolvedValue({ error: { message: "expired" } });
    expect(await location("token_hash=abc&type=email&next=%2F")).toBe("http://localhost:3000/login?error=confirm_expired");
  });
});
