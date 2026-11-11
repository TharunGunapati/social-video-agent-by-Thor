import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/app/(app)/actions", () => ({}));

import { ActionForm, SubmitButton } from "@/components/forms";

describe("ActionForm", () => {
  it("shows a success toast even if the form unmounts after the action", async () => {
    const action = vi.fn(async () => ({ ok: true, message: "Approved." }));
    const { unmount } = render(
      <ActionForm action={action}><SubmitButton>Go</SubmitButton></ActionForm>,
    );
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Go" })); });
    unmount();
    expect(action).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith("Approved.");
  });

  it("shows an error toast when the server refuses", async () => {
    const action = vi.fn(async () => ({ ok: false, message: "this version is out of date" }));
    render(<ActionForm action={action}><SubmitButton>Go</SubmitButton></ActionForm>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Go" })); });
    expect(toast.error).toHaveBeenCalledWith("this version is out of date");
  });
});
