import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { AchievementsPage } from '@/features/achievements/AchievementsPage';
import { AiCoachPage } from '@/features/ai-coach/AiCoachPage';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { BodyProgressPage } from '@/features/body-progress/BodyProgressPage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { DataManagementPage } from '@/features/data-management/DataManagementPage';
import { LiveWorkoutPage } from '@/features/live-workout/LiveWorkoutPage';
import { NutritionPage } from '@/features/nutrition/NutritionPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { ProgressPhotosPage } from '@/features/progress-photos/ProgressPhotosPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { WorkoutsPage } from '@/features/workouts/WorkoutsPage';

export const AppRouter: React.FC = () => {
  return (
    <HashRouter>
      <Routes>
        <Route path="/auth/login" element={<LoginPage />} />
        <Route path="/auth/register" element={<RegisterPage />} />
        <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/auth/reset-password" element={<ResetPasswordPage />} />

        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="workouts" element={<WorkoutsPage />} />
          <Route path="live-workout" element={<LiveWorkoutPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="body-progress" element={<BodyProgressPage />} />
          <Route path="progress-photos" element={<ProgressPhotosPage />} />
          <Route path="nutrition" element={<NutritionPage />} />
          <Route path="ai-coach" element={<AiCoachPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="achievements" element={<AchievementsPage />} />
          <Route path="data-management" element={<DataManagementPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
};
