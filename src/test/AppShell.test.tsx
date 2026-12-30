import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../components/layout/AppShell";
import { ThemeProvider } from "../context/ThemeContext";
import type { AuthUser } from "../types/api";

let mockUser: AuthUser = {
  id: "u1",
  email: "admin@crystal.ai",
  full_name: "Administrator MLOps & Risiko",
  role: "admin",
};

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: mockUser,
    token: "tok",
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

function renderShell() {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <AppShell>
          <div>Konten Uji</div>
        </AppShell>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.setAttribute("data-theme", "dark");
  });

  it("menyembunyikan menu MLOps untuk frontliner dan menampilkannya untuk admin", () => {
    mockUser = {
      id: "u2",
      email: "frontliner@crystal.ai",
      full_name: "Petugas Lini Depan",
      role: "frontliner",
    };
    const { unmount } = renderShell();
    expect(screen.queryByRole("link", { name: /mlops & drift/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /penilaian kredit/i })).toBeInTheDocument();
    unmount();

    mockUser = {
      id: "u1",
      email: "admin@crystal.ai",
      full_name: "Administrator MLOps & Risiko",
      role: "admin",
    };
    renderShell();
    expect(screen.getByRole("link", { name: /mlops & drift/i })).toBeInTheDocument();
  });

  it("mengubah aria-expanded saat sidebar diciutkan dan beralih tema light/dark", async () => {
    const user = userEvent.setup();
    renderShell();

    const collapseBtn = screen.getByRole("button", { name: /ciutkan sidebar navigasi/i });
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
    await user.click(collapseBtn);
    expect(
      screen.getByRole("button", { name: /perluas sidebar navigasi/i }),
    ).toHaveAttribute("aria-expanded", "false");

    const themeBtn = screen.getByRole("button", { name: /aktifkan mode terang/i });
    await user.click(themeBtn);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(localStorage.getItem("crystal_theme_v2")).toBe("light");
    expect(screen.getByRole("button", { name: /aktifkan mode gelap/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("tetap memakai tema gelap sebagai bawaan walau kunci lama bernilai light", () => {
    localStorage.setItem("crystal_theme", "light");
    renderShell();

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem("crystal_theme")).toBeNull();
    expect(localStorage.getItem("crystal_theme_v2")).toBeNull();
    expect(screen.getByRole("button", { name: /aktifkan mode terang/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
