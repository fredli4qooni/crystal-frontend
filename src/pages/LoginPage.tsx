import { useState, type FormEvent } from "react";
import {
  CrystalLogoMark,
  IconAlert,
  IconEye,
  IconEyeOff,
  IconMoon,
  IconSun,
} from "../components/icons/CrystalIcons";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { ApiError } from "../lib/api";

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Email kerja dan kata sandi wajib diisi.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage("Format email tidak valid. Masukkan alamat email yang lengkap.");
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Terjadi kendala saat masuk ke sistem. Silakan coba kembali.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="text-[var(--brand)]">
            <CrystalLogoMark className="w-7 h-7" />
          </span>
          <span className="font-bold tracking-tight text-base">CRYSTAL.AI</span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-pressed={theme === "dark"}
          aria-label={theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"}
          className="inline-flex items-center gap-2 px-3 min-h-[44px] rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          {theme === "light" ? (
            <IconMoon className="w-4 h-4 shrink-0" />
          ) : (
            <IconSun className="w-4 h-4 shrink-0" />
          )}
          <span>{theme === "light" ? "Mode Gelap" : "Mode Terang"}</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start lg:items-center">
          <section className="lg:col-span-6 space-y-5">
            <h1 className="max-w-lg">
              Penilaian Risiko Kredit yang Terukur dan Dapat Dijelaskan
            </h1>
            <p className="text-base text-[var(--text-secondary)] max-w-xl">
              CRYSTAL.AI membantu tim risiko perbankan menjalankan simulasi skor kredit berbasis
              ONNX Runtime melalui gRPC, memeriksa alasan keputusan SHAP, meninjau keberatan
              nasabah sesuai Pasal 10 UU No. 27 Tahun 2022, serta memantau drift PSI dan keadilan
              model secara berkelanjutan.
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)] max-w-xl">
              <div>
                <dt className="text-xs font-semibold text-[var(--text-secondary)]">
                  Privasi & Kendali Akses
                </dt>
                <dd className="text-sm text-[var(--text-primary)] mt-1">
                  Penyamaran PII sebelum inferensi, JWT, dan RBAC 3 peran terpisah.
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[var(--text-secondary)]">
                  Transparansi & Audit
                </dt>
                <dd className="text-sm text-[var(--text-primary)] mt-1">
                  Jejak keputusan, alasan SHAP Bahasa Indonesia, dan Fairness Gate.
                </dd>
              </div>
            </dl>
          </section>

          <section className="lg:col-span-6 lg:max-w-md lg:justify-self-end w-full">
            <div className="panel-surface p-6 sm:p-8 space-y-6">
              <div className="space-y-1">
                <h2 className="text-xl font-semibold">Masuk ke CRYSTAL.AI</h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Gunakan email kerja dan kata sandi sesuai peran operasional Anda.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-[6px] border border-[var(--risk-reject)] bg-[var(--risk-reject-bg)] text-sm text-[var(--risk-reject)]"
                >
                  <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Email Kerja
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="nama@organisasi.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                    className="control-input"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Masukkan kata sandi"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={submitting}
                      className="control-input pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                      aria-pressed={showPassword}
                      className="absolute right-0 inline-flex items-center justify-center w-[44px] h-[44px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? (
                        <IconEyeOff className="w-5 h-5" />
                      ) : (
                        <IconEye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={submitting} className="btn-primary w-full mt-2">
                  {submitting ? "Memverifikasi kredensial..." : "Masuk ke Sistem"}
                </button>
              </form>

              <p className="text-xs text-[var(--text-secondary)] pt-3 border-t border-[var(--border-subtle)]">
                Untuk pengujian lokal, gunakan akun peran terdaftar yang didokumentasikan pada
                berkas README repositori.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
