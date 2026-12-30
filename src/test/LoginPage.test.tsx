import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { ThemeProvider } from "../context/ThemeContext";
import { LoginPage } from "../pages/LoginPage";

function renderLogin() {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("LoginPage", () => {
  it("menampilkan validasi ketika email atau kata sandi kosong", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole("button", { name: /masuk ke sistem/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      /email kerja dan kata sandi wajib diisi/i,
    );
  });

  it("tidak menyediakan tombol quick login maupun kredensial terisi otomatis", () => {
    renderLogin();

    expect(screen.queryByText(/quick login/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/login cepat/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/email kerja/i)).toHaveValue("");
    expect(screen.getByLabelText("Kata Sandi")).toHaveValue("");
  });

  it("menampilkan pesan galat saat login ditolak server (401)", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: "Unauthorized",
          message: "Email atau kata sandi tidak sesuai.",
        }),
        {
          status: 401,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    renderLogin();
    await user.type(screen.getByLabelText(/email kerja/i), "admin@crystal.ai");
    await user.type(screen.getByLabelText("Kata Sandi"), "salah-sandi");
    await user.click(screen.getByRole("button", { name: /masuk ke sistem/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /email atau kata sandi tidak sesuai/i,
    );
    vi.restoreAllMocks();
  });

  it("menolak input yang hanya berisi spasi tanpa memanggil server", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      renderLogin();
      await user.type(screen.getByLabelText(/email kerja/i), "   ");
      await user.type(screen.getByLabelText("Kata Sandi"), "   ");
      await user.click(screen.getByRole("button", { name: /masuk ke sistem/i }));

      expect(screen.getByRole("alert")).toHaveTextContent(
        /email kerja dan kata sandi wajib diisi/i,
      );
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("membersihkan spasi tidak sengaja pada email dan kata sandi sebelum mengirim login", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: "Unauthorized",
          message: "Email atau kata sandi tidak sesuai.",
        }),
        {
          status: 401,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );
    try {
      renderLogin();
      const emailInput = screen.getByLabelText(/email kerja/i);
      const passwordInput = screen.getByLabelText("Kata Sandi");

      await user.type(emailInput, "  admin @crystal.ai  ");
      await user.type(passwordInput, "  CrystalAdmin!2026  ");

      expect(emailInput).toHaveValue("admin@crystal.ai");

      await user.click(screen.getByRole("button", { name: /masuk ke sistem/i }));

      expect(passwordInput).toHaveValue("CrystalAdmin!2026");
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(String(url)).toContain("/api/v1/auth/login");
      expect(JSON.parse(String(init?.body))).toEqual({
        email: "admin@crystal.ai",
        password: "CrystalAdmin!2026",
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
