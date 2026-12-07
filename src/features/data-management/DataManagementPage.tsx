import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Upload,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import {
  exportBodyCsv,
  exportJsonBackup,
  exportNutritionCsv,
  exportWorkoutsCsv,
  generatePrintablePdfReport,
  restoreJsonBackup,
} from '@/services/dataManagementService';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export const DataManagementPage: React.FC = () => {
  const { t, language } = useI18n();
  const { user } = useAuth();

  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [replaceConfirmText, setReplaceConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Database className="h-6 w-6" />}
          title={t('nav.dataManagement')}
          description={t('dataMgmt.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>, successKey: string) => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await fn();
      setStatusMsg(t(successKey));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    if (restoreMode === 'replace' && replaceConfirmText !== 'REPLACE') {
      setErrorMsg(t('dataMgmt.replaceConfirmError'));
      e.target.value = '';
      return;
    }

    setBusy(true);
    try {
      const text = await file.text();
      const { restoredRecords } = await restoreJsonBackup(user.id, text, file.size, restoreMode);
      setStatusMsg(`${t('dataMgmt.restoreSuccess')} (${restoredRecords})`);
      setReplaceConfirmText('');
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'file_too_large') setErrorMsg(t('dataMgmt.errTooLarge'));
      else if (code === 'invalid_json') setErrorMsg(t('dataMgmt.errInvalidJson'));
      else if (code === 'unsupported_schema') setErrorMsg(t('dataMgmt.errUnsupportedSchema'));
      else setErrorMsg(code || 'Restore failed');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
          {t('nav.dataManagement')}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">{t('dataMgmt.subtitle')}</p>
      </header>

      {statusMsg ? (
        <div className="rounded-control border border-success/40 bg-success/10 p-3 text-sm text-success">
          {statusMsg}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {errorMsg}
        </div>
      ) : null}

      {/* CSV & PDF Exports */}
      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
          <FileSpreadsheet className="h-5 w-5 text-accent" />
          {t('dataMgmt.exportsTitle')}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void runAction(() => exportWorkoutsCsv(user.id), 'dataMgmt.exportDone')}
          >
            <Download className="h-4 w-4" />
            {t('dataMgmt.exportWorkoutsCsv')}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void runAction(() => exportBodyCsv(user.id), 'dataMgmt.exportDone')}
          >
            <Download className="h-4 w-4" />
            {t('dataMgmt.exportBodyCsv')}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void runAction(() => exportNutritionCsv(user.id), 'dataMgmt.exportDone')}
          >
            <Download className="h-4 w-4" />
            {t('dataMgmt.exportNutritionCsv')}
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() =>
              void runAction(
                () => generatePrintablePdfReport(user.id, language),
                'dataMgmt.pdfReady'
              )
            }
          >
            <FileText className="h-4 w-4" />
            {t('dataMgmt.generatePdfReport')}
          </Button>
        </div>
      </Card>

      {/* Versioned JSON Backup & Restore (AUD-006) */}
      <Card className="space-y-5">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            <Database className="h-5 w-5 text-accent" />
            {t('dataMgmt.backupRestoreTitle')}
          </h2>
          <p className="mt-1 text-xs text-ink-muted">{t('dataMgmt.backupRestoreDesc')}</p>
        </div>

        <Button
          variant="primary"
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              await exportJsonBackup(user.id);
            }, 'dataMgmt.backupDone')
          }
        >
          <Download className="h-4 w-4" />
          {t('dataMgmt.downloadBackup')}
        </Button>

        <div className="space-y-3 border-t border-border pt-4">
          <p className="text-xs font-semibold text-ink">{t('dataMgmt.restoreModeLabel')}</p>
          <div className="flex flex-wrap gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
              <input
                type="radio"
                name="restoreMode"
                checked={restoreMode === 'merge'}
                onChange={() => setRestoreMode('merge')}
                className="accent-accent"
              />
              <span>{t('dataMgmt.modeMerge')}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-warning">
              <input
                type="radio"
                name="restoreMode"
                checked={restoreMode === 'replace'}
                onChange={() => setRestoreMode('replace')}
                className="accent-accent"
              />
              <span>{t('dataMgmt.modeReplace')}</span>
            </label>
          </div>

          {restoreMode === 'replace' ? (
            <div className="space-y-2 rounded-control border border-warning/40 bg-warning/10 p-3">
              <p className="flex items-center gap-1.5 text-xs text-warning">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {t('dataMgmt.replaceWarning')}
              </p>
              <input
                type="text"
                value={replaceConfirmText}
                onChange={(e) => setReplaceConfirmText(e.target.value)}
                placeholder={t('dataMgmt.replaceConfirmPlaceholder')}
                className="w-full rounded-control border border-border bg-surface px-3 py-1.5 text-xs text-ink"
              />
            </div>
          ) : null}

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-control border border-border bg-surface-elevated px-4 py-2 text-sm font-medium text-ink hover:bg-surface">
            <Upload className="h-4 w-4" />
            <span>{busy ? t('auth.loading') : t('dataMgmt.uploadRestoreBtn')}</span>
            <input
              type="file"
              accept="application/json,.json"
              disabled={busy || (restoreMode === 'replace' && replaceConfirmText !== 'REPLACE')}
              onChange={handleRestoreFile}
              className="sr-only"
            />
          </label>
        </div>
      </Card>
    </div>
  );
};
