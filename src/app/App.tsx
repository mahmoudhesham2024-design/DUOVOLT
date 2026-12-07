import React from 'react';
import { AuthProvider } from '@/app/providers/AuthProvider';
import { I18nProvider } from '@/app/providers/I18nProvider';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AppRouter } from '@/app/router';

// AuthProvider wraps ThemeProvider and I18nProvider (AUD-014) so per-user
// theme and language settings sync with Supabase on sign-in and update.
export const App: React.FC = () => {
  return (
    <AuthProvider>
      <ThemeProvider>
        <I18nProvider>
          <AppRouter />
        </I18nProvider>
      </ThemeProvider>
    </AuthProvider>
  );
};

export default App;
