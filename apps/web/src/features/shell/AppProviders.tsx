'use client';

import { ToastProvider } from '@reino/ui';
import type { ReactNode } from 'react';

import { Celebrations } from '@/features/celebrations/Celebrations';
import { I18nProvider, useI18n } from '@/i18n/I18nProvider';
import { ProgressProvider } from '@/progress/ProgressProvider';

import { SiteShell } from './SiteShell';

function Inner({ children }: { readonly children: ReactNode }) {
  const { t } = useI18n();
  return (
    <ToastProvider closeLabel={t('common.closeToast')}>
      <ProgressProvider>
        <SiteShell>{children}</SiteShell>
        <Celebrations />
      </ProgressProvider>
    </ToastProvider>
  );
}

/** Every provider of the app plus the page frame. Mounted once, in the root layout. */
export function AppProviders({ children }: { readonly children: ReactNode }) {
  return (
    <I18nProvider>
      <Inner>{children}</Inner>
    </I18nProvider>
  );
}
