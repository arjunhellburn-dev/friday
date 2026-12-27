import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { GuildSelectPage } from './pages/GuildSelectPage';
import { OverviewPage } from './pages/OverviewPage';
import { ModerationPage } from './pages/ModerationPage';
import { ProtectionPage } from './pages/ProtectionPage';
import { CommunityPage } from './pages/CommunityPage';
import { RolesEconomyPage } from './pages/RolesEconomyPage';
import { CommandsPage } from './pages/CommandsPage';
import { CustomBrandingPage } from './pages/CustomBrandingPage';
import { CustomBrandingBuyPage } from './pages/CustomBrandingBuyPage';
import { DeveloperPage } from './pages/DeveloperPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs font-mono text-arc-cyan">
        INITIALIZING F.R.I.D.A.Y HUD...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => (
  <AuthProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/guilds" replace />} />
          <Route path="guilds" element={<GuildSelectPage />} />
          <Route path="guilds/:guildId/overview" element={<OverviewPage />} />
          <Route path="guilds/:guildId/moderation" element={<ModerationPage />} />
          <Route path="guilds/:guildId/protection" element={<ProtectionPage />} />
          <Route path="guilds/:guildId/community" element={<CommunityPage />} />
          <Route path="guilds/:guildId/roles-economy" element={<RolesEconomyPage />} />
          <Route path="guilds/:guildId/commands" element={<CommandsPage />} />
          <Route path="guilds/:guildId/custom-branding" element={<CustomBrandingPage />} />
          <Route path="guilds/:guildId/custom-branding/buy" element={<CustomBrandingBuyPage />} />
          <Route path="developer" element={<DeveloperPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/guilds" replace />} />
      </Routes>
    </BrowserRouter>
  </AuthProvider>
);

export default App;
