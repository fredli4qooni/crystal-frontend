import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemeMode = "light" | "dark";

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (next: ThemeMode) => void;
}

const THEME_STORAGE_KEY = "crystal_theme_v2";
const LEGACY_THEME_STORAGE_KEY = "crystal_theme";

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  try {
    localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch {
    // Gunakan tema bawaan gelap sesuai NEW-DESIGN.md jika localStorage tidak tersedia.
  }
  return "dark";
}

function persistTheme(next: ThemeMode) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi.
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const setTheme = (next: ThemeMode) => {
    persistTheme(next);
    setThemeState(next);
  };

  const toggleTheme = () =>
    setThemeState((prev) => {
      const next: ThemeMode = prev === "light" ? "dark" : "light";
      persistTheme(next);
      return next;
    });

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme harus dipakai di dalam ThemeProvider.");
  }
  return ctx;
}
