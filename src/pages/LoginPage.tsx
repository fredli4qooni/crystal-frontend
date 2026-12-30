import { Suspense, lazy, useState, type ClipboardEvent, type FormEvent } from "react";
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

const NeuralBrainCanvas = lazy(() =>
  import("../components/visuals/NeuralBrainCanvas").then((mod) => ({
    default: mod.NeuralBrainCanvas,
  })),
);

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handlePasswordPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text");
    if (/^\s|\s$/.test(pasted)) {
      event.preventDefault();
      const cleaned = pasted.trim();
      const input = event.currentTarget;
      const start = input.selectionStart ?? password.length;
      const end = input.selectionEnd ?? password.length;
      setPassword(`${password.slice(0, start)}${cleaned}${password.slice(end)}`);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanedEmail = email.replace(/\s+/g, "");
    const trimmedPassword = password.trim();
    if (cleanedEmail !== email) {
      setEmail(cleanedEmail);
    }
    if (trimmedPassword !== password) {
      setPassword(trimmedPassword);
    }
    if (!cleanedEmail || !trimmedPassword) {
      setErrorMessage("Email kerja dan kata sandi wajib diisi.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setErrorMessage("Format email tidak valid. Masukkan alamat email yang lengkap.");
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);
    try {
      await login(cleanedEmail, trimmedPassword);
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
    <div className="min-h-dvh flex flex-col bg-void-atmosphere text-[var(--text-primary)] overflow-x-clip">
      <header className="relative z-20 w-full bg-[var(--bg-canvas)]/95 border-b border-[var(--border-subtle)]">
        <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 min-h-[66px] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-[var(--brand-ember)]">
              <CrystalLogoMark className="w-7 h-7" />
            </span>
            <span className="font-medium tracking-tight text-base text-[var(--text-heading)]">
              CRYSTAL.AI
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            aria-label={theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"}
            className="inline-flex items-center gap-2 px-3 min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-muted-shell)] text-sm font-normal text-[var(--text-heading)] hover:bg-[var(--bg-subtle)]"
            style={{ boxShadow: "var(--shadow-ghost)" }}
          >
            {theme === "light" ? (
              <IconMoon className="w-4 h-4 shrink-0" />
            ) : (
              <IconSun className="w-4 h-4 shrink-0" />
            )}
            <span>{theme === "light" ? "Mode Gelap" : "Mode Terang"}</span>
          </button>
        </div>
      </header>

      <div className="relative flex-1 flex items-center overflow-hidden">
        <Suspense fallback={null}>
          <NeuralBrainCanvas theme={theme} />
        </Suspense>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{
            background:
              "radial-gradient(60% 72% at 24% 48%, color-mix(in srgb, var(--bg-canvas) 66%, transparent) 0%, transparent 72%)",
          }}
        />

        <main className="relative z-10 pointer-events-none w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start lg:items-center">
          <section className="pointer-events-auto lg:col-span-6 space-y-6">
            <h1
              className="max-w-xl"
              style={{
                fontSize: "clamp(2.1rem, 1.4rem + 2.1vw, 3.25rem)",
                lineHeight: 0.96,
                letterSpacing: "-0.02em",
                fontWeight: 300,
              }}
            >
              Penilaian risiko kredit yang terukur dan dapat dijelaskan
            </h1>
            <p className="text-base font-normal text-[var(--text-primary)] max-w-xl leading-relaxed">
              CRYSTAL.AI membantu tim risiko perbankan menjalankan simulasi skor kredit berbasis
              ONNX Runtime melalui gRPC, memeriksa alasan keputusan SHAP, meninjau keberatan
              nasabah sesuai Pasal 10 UU No. 27 Tahun 2022, serta memantau drift PSI dan keadilan
              model secara berkelanjutan.
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5 border-t border-[var(--border-subtle)] max-w-xl">
              <div className="space-y-1">
                <dt className="text-xs font-medium text-[var(--brand-accent)]">
                  Privasi & Kendali Akses
                </dt>
                <dd className="text-sm text-[var(--text-secondary)]">
                  Penyamaran PII sebelum inferensi, JWT, dan RBAC 3 peran terpisah.
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs font-medium text-[var(--brand)]">
                  Transparansi & Audit
                </dt>
                <dd className="text-sm text-[var(--text-secondary)]">
                  Jejak keputusan, alasan SHAP Bahasa Indonesia, dan Fairness Gate.
                </dd>
              </div>
            </dl>
          </section>

          <section className="pointer-events-auto lg:col-span-6 lg:max-w-md lg:justify-self-end w-full">
            <div className="panel-glow p-7 sm:p-9 space-y-6 bg-[var(--bg-surface)]/92 backdrop-blur-[6px]">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-normal text-[var(--text-heading)]">
                  Masuk ke CRYSTAL.AI
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Gunakan email kerja dan kata sandi sesuai peran operasional Anda.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-[8px] border border-[var(--risk-reject)] bg-[var(--risk-reject-bg)] text-sm text-[var(--risk-reject)]"
                >
                  <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-normal text-[var(--text-primary)]"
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
                    onChange={(e) => setEmail(e.target.value.replace(/\s+/g, ""))}
                    onBlur={() => setEmail((prev) => prev.replace(/\s+/g, ""))}
                    disabled={submitting}
                    className="control-input"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-normal text-[var(--text-primary)]"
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
                      onBlur={() => setPassword((prev) => prev.trim())}
                      onPaste={handlePasswordPaste}
                      disabled={submitting}
                      className="control-input pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                      aria-pressed={showPassword}
                      className="absolute right-0 inline-flex items-center justify-center w-[44px] h-[44px] text-[var(--text-secondary)] hover:text-[var(--text-heading)]"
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

              <p className="text-xs text-[var(--text-secondary)] pt-4 border-t border-[var(--border-subtle)]">
                Untuk pengujian lokal, gunakan akun peran terdaftar yang didokumentasikan pada
                berkas README repositori.
              </p>
            </div>
          </section>
        </div>
      </main>
      </div>
    </div>
  );
}
