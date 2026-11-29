import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceTaskBlockView } from "./blocks/VoiceTaskBlock";
import type { VoiceTaskBlock } from "@/lib/lessons";
import type { VoiceTasksContext } from "@/lib/voice/taskContext";

/**
 * A voice exercise with one AI check (docs/decisions/0261 step 3): Check in place of Send, an
 * in-place confirm, the recorder stepping aside once a take is checked and coming back when the
 * analysis is withdrawn, practice only with the analysis off, and "Sign in to check". The
 * database's half is supabase/verify/114_voice_single_check.sql.
 */

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: "jwt" } } }) } }),
}));

const upload = vi.fn();
const submit = vi.fn();
vi.mock("@/lib/voice/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/voice/send")>()),
  uploadVoiceTake: (...args: unknown[]) => upload(...args),
  postVoiceSubmission: (...args: unknown[]) => submit(...args),
}));

const base = { id: "v1", kind: "task", type: "voice", prompt: [{ text: "Tell us about your week." }], maxSeconds: 150 };
const exercise = { ...base, singleCheck: true, listenFor: ["give it a go"] } as unknown as VoiceTaskBlock;
const weekly = base as unknown as VoiceTaskBlock;

const signedIn = (over: Partial<Extract<VoiceTasksContext, { mode: "send" }>> = {}): VoiceTasksContext => ({
  mode: "send",
  analysis: true,
  slot: "self_paced",
  lessonId: "33333333-3333-4333-8333-333333333333",
  courseId: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222",
  submissions: {},
  ...over,
});
const checkedTake = { v1: { id: "s1", playbackUrl: "https://signed/x", removed: false, feedback: null } };

class FakeRecorder {
  static isTypeSupported = () => true;
  mimeType = "audio/ogg";
  state = "inactive";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 2, 0, 0])]) });
    this.onstop?.();
  }
}

const fetchMock = vi.fn();
const status = (s: string) => ({ ok: true, json: async () => ({ ok: true, status: s }) });

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(status("pending"));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }) },
  });
  URL.createObjectURL = vi.fn(() => "blob:take");
  URL.revokeObjectURL = vi.fn();
  upload.mockReset().mockResolvedValue("uploaded");
  submit.mockReset().mockResolvedValue({ status: 200, error: null });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

async function recordTake() {
  fireEvent.click(await screen.findByRole("button", { name: /^Record/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
  await screen.findByRole("button", { name: "Record again" });
}

describe("a voice exercise with one check (0261)", () => {
  it("is labelled an exercise and offers Check, after a confirm, never on the first tap", async () => {
    render(<VoiceTaskBlockView block={exercise} context={signedIn()} />);
    expect(screen.getByText("Voice exercise")).toBeDefined();
    expect(screen.getByText(/then check the best one/)).toBeDefined();
    await recordTake();
    expect(screen.queryByRole("button", { name: "Send this take" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Check this take" }));
    expect(screen.getByText(/You can check one take of this exercise/)).toBeDefined();
    expect(submit).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes, check it" })));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Checked.")).toBeDefined();
    // The recorder steps aside: no Record, no Check, no "then check the best one".
    expect(screen.queryByRole("button", { name: /^Record/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Check this take" })).toBeNull();
    expect(screen.queryByText(/then check the best one/)).toBeNull();
  });

  it("Cancel closes the confirm and sends nothing", async () => {
    render(<VoiceTaskBlockView block={exercise} context={signedIn()} />);
    await recordTake();
    fireEvent.click(screen.getByRole("button", { name: "Check this take" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(/You can check one take of this exercise/)).toBeNull();
    expect(screen.getByRole("button", { name: "Check this take" })).toBeDefined();
    expect(submit).not.toHaveBeenCalled();
  });

  it("a checked take with a finished analysis: no recorder", async () => {
    fetchMock.mockResolvedValue(status("analysing"));
    render(<VoiceTaskBlockView block={exercise} context={signedIn({ submissions: checkedTake })} />);
    await act(async () => {});
    expect(screen.getByText("Checked.")).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Record/ })).toBeNull();
    expect(screen.queryByText(/You can check again/)).toBeNull();
  });

  it("comes back once the analysis is withdrawn (control: the same take while analysing, above)", async () => {
    fetchMock.mockResolvedValue(status("withdrawn"));
    render(<VoiceTaskBlockView block={exercise} context={signedIn({ submissions: checkedTake })} />);
    expect(await screen.findByText(/You can check again/)).toBeDefined();
    await recordTake();
    expect(screen.getByRole("button", { name: "Check this take" })).toBeDefined();
  });

  it("a refusal for already_checked says so and drops Check", async () => {
    submit.mockResolvedValueOnce({ status: 409, error: "already_checked" });
    render(<VoiceTaskBlockView block={exercise} context={signedIn()} />);
    await recordTake();
    fireEvent.click(screen.getByRole("button", { name: "Check this take" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes, check it" })));
    expect(await screen.findByText(/already has its AI check/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Check this take" })).toBeNull();
  });

  it("with the analysis off it is practice only, cohort enrolee included", async () => {
    render(<VoiceTaskBlockView block={exercise} context={signedIn({ analysis: false, slot: "enrolment" })} />);
    await recordTake();
    expect(screen.queryByRole("button", { name: "Check this take" })).toBeNull();
    expect(screen.getByText(/AI checks are switched off/)).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an anonymous visitor gets 'Sign in to check' back to the task", async () => {
    render(
      <VoiceTaskBlockView block={exercise} context={{ mode: "practice", analysis: true, signInNext: "/courses/c/l" }} />,
    );
    expect(screen.getByTestId("voice-sign-in").textContent).toContain("Sign in to check");
    await recordTake();
    const link = screen.getByRole("link", { name: "Sign in to check" });
    expect(link.getAttribute("href")).toBe(`/login?next=${encodeURIComponent("/courses/c/l#voice-v1")}`);
  });

  it("control: a weekly task keeps Send, with no confirm and no exercise copy", async () => {
    render(<VoiceTaskBlockView block={weekly} context={signedIn()} />);
    expect(screen.getByText("Voice task")).toBeDefined();
    await recordTake();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send this take" })));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/check/i)).toBeNull();
  });
});
