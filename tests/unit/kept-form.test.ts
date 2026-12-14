import { beforeEach, describe, expect, it, vi } from "vitest";

const ref = { current: null as null | { reset: () => void } };
vi.mock("react", () => ({
  useRef: () => ref,
  useEffect: (effect: () => void) => effect(),
  startTransition: (run: () => void) => run(),
}));

const { useKeptForm } = await import("@/components/forms/kept-form");
const { CONTROL } = await import("@/components/forms/control");

class FakeFormData {
  constructor(
    readonly form: unknown,
    readonly submitter?: unknown,
  ) {}
}

function submit(submitter: unknown) {
  const preventDefault = vi.fn();
  return { preventDefault, currentTarget: "form", nativeEvent: { submitter } };
}

describe("useKeptForm", () => {
  beforeEach(() => {
    vi.stubGlobal("FormData", FakeFormData);
    ref.current = { reset: vi.fn() };
  });

  it("submits without the automatic reset and passes the button that was pressed", () => {
    const action = vi.fn();
    const { onSubmit } = useKeptForm(action, undefined);
    const event = submit("button");
    onSubmit(event as never);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(action).toHaveBeenCalledWith(new FakeFormData("form", "button"));
    expect(ref.current?.reset).not.toHaveBeenCalled();
  });

  it("reads the form alone when no button is named", () => {
    const action = vi.fn();
    useKeptForm(action, undefined).onSubmit(submit(null) as never);
    expect(action).toHaveBeenCalledWith(new FakeFormData("form"));
  });

  it("keeps the values after a refusal and clears the form after a success", () => {
    const done = (state: { status: string }) => state.status === "done";
    useKeptForm(vi.fn(), { status: "refused" }, done);
    expect(ref.current?.reset).not.toHaveBeenCalled();
    useKeptForm(vi.fn(), { status: "done" }, done);
    expect(ref.current?.reset).toHaveBeenCalledOnce();
  });

  it("does nothing on success before the form is mounted", () => {
    ref.current = null;
    expect(() => useKeptForm(vi.fn(), true, (state) => state)).not.toThrow();
  });

  it("shares one control style that turns red when invalid", () => {
    expect(CONTROL).toContain("aria-invalid:border-destructive");
    expect(CONTROL).toContain("h-(--control-height)");
  });
});
