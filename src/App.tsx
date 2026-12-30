import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { StateNotice } from "./components/ui/StateNotice";
import { useAuth } from "./context/AuthContext";
import { AppealsPage } from "./pages/AppealsPage";
import { FairnessModelCardPage } from "./pages/FairnessModelCardPage";
import { LoginPage } from "./pages/LoginPage";
import { MlopsPage } from "./pages/MlopsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { ScoringPage } from "./pages/ScoringPage";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="min-h-dvh flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md">
          <StateNotice
            variant="loading"
            title="Memeriksa sesi autentikasi"
            description="Sistem sedang memvalidasi token akses Anda dengan gateway CRYSTAL.AI."
          />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/scoring" element={<ScoringPage />} />
        <Route path="/appeals" element={<AppealsPage />} />
        <Route path="/mlops" element={<MlopsPage />} />
        <Route path="/fairness" element={<FairnessModelCardPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
