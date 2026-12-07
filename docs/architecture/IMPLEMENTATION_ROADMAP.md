# DUOVOLT — Implementation Roadmap

**Start Date:** 2026-12-07  
**Methodology:** Phased Engineering Delivery with Continuous Verification

---

## Feature Dependency Order
1. **Foundation (Phase 1):** Project scaffolding, TypeScript, Tailwind, Theme Engine (Owner/Saeed/Default), i18n (AR RTL / EN LTR), Router, App Shell.
2. **Backend & Auth (Phase 2):** SQL Migrations, RLS, Storage Policies, Auth flows, Profile & Onboarding. *(Requires Supabase Project URL & Anon Key for live verification).*
3. **Workout Core (Phase 3):** Exercise Library, Split Manager with Versioning, Initial 32-Exercise Template Provisioning, Live Workout with Autosave/Recovery, Rest Timer.
4. **Analytics & Body Progress (Phase 4):** Strength Charts, 1RM Estimator, PR Tracking, Progressive Overload Engine, Body Measurements, Private Progress Photos + Comparison Slider.
5. **Nutrition (Phase 5):** BMR/TDEE Calculator, Macro Targets, Meal/Food Logger, Daily/Weekly Summaries.
6. **AI Coach (Phase 6):** Supabase Edge Function (`ai-coach`), Consent Gate, Data Transparency, Bilingual Chat, Proposal Preview. *(Requires Gemini API Key in Supabase Secrets).*
7. **Calendar & Advanced (Phase 7):** Weekly/Monthly Calendar, Rest-Aware Streaks, Personal Achievements, Notifications, Cautious Recovery Indicators.
8. **Data Management (Phase 8):** CSV Export, PDF Reports, JSON Backup/Restore with Integrity Validation, Account Deletion Edge Function.
9. **QA & Security Audit (Phase 9):** Unit & integration test suite, RLS audit, Edge Function audit, RTL/LTR & Responsive audit.
10. **Final Delivery (Phase 10):** Documentation suite (EN/AR User Guides, Deployment Guide, Handover) & verified `DUOVOLT_COMPLETE.zip`.

---

## Phase Schedule & External Owner Actions
| Phase | Focus | External Action Needed from Owner |
|---|---|---|
| Phase 0 | Requirements, Architecture, DB Design | None (Completed immediately) |
| Phase 1 | Frontend Foundation, Themes, i18n, Shell | None (Starts right after Phase 0) |
| Phase 2 | Supabase Backend, Migrations, Auth | **Step 1:** Create free Supabase project & run SQL migration |
| Phase 3–5 | Workouts, Live Tracker, Analytics, Body, Nutrition | None (Built locally & verified against schema) |
| Phase 6 | Gemini AI Coach Edge Function | **Step 2:** Create Gemini API Key in Google AI Studio & add to Supabase Secrets |
| Phase 7–9 | Calendar, Data Export/Backup, Testing, Security | None |
| Phase 10 | GitHub Pages Deployment & Final ZIP | **Step 3:** Create GitHub repo & enable GitHub Pages |
