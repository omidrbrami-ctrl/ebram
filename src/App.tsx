/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { EASE_OUT_EXPO } from './components/MotionPrimitives';
import { AuthProvider } from './firebase/auth';
import { I18nProvider, useI18n } from './i18n';
import { StoreProvider, useStore } from './store/useStore';
import { AccountPage } from './pages/AccountPage';
import { AdminConsolePage } from './pages/AdminConsolePage';
import { CartPage } from './pages/CartPage';
import { CatalogPage } from './pages/CatalogPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ComparePage } from './pages/ComparePage';
import { HomePage } from './pages/HomePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { SupportPage } from './pages/SupportPage';
import { VendorPortalPage } from './pages/VendorPortalPage';

function NotFoundView() {
  const { t } = useI18n();
  const { navigate } = useStore();
  return (
    <div className="max-w-xl mx-auto px-4 py-28 text-center space-y-4">
      <p className="text-xs font-mono-num text-[#787C82]">404</p>
      <h1 className="font-display text-4xl font-bold text-[#111214]">
        {t('Page not found', 'صفحه مورد نظر یافت نشد')}
      </h1>
      <p className="text-sm text-[#55585E]">
        {t('The requested route does not exist in the Arsenal store.', 'نشانی درخواستی در فروشگاه آرسنال وجود ندارد.')}
      </p>
      <div className="pt-2">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-6 py-3 text-xs font-medium bg-[#111214] text-white hover:bg-[#C8102E] transition-colors"
        >
          {t('Return home', 'بازگشت به صفحه اصلی')}
        </button>
      </div>
    </div>
  );
}

function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function AppRoutes() {
  const { path } = useStore();
  const clean = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;

  let view: React.ReactNode = <NotFoundView />;
  let routeKey = clean;

  if (clean === '/') {
    view = <HomePage />;
  } else if (clean === '/shop' || clean === '/collections') {
    view = <CatalogPage />;
    routeKey = '/shop';
  } else if (clean.startsWith('/product/')) {
    const slug = safeDecode(clean.slice('/product/'.length));
    if (slug) {
      view = <ProductDetailPage slug={slug} />;
      routeKey = `/product/${slug}`;
    }
  } else if (clean === '/cart') {
    view = <CartPage />;
  } else if (clean === '/compare') {
    view = <ComparePage />;
  } else if (clean === '/checkout') {
    view = <CheckoutPage />;
  } else if (clean === '/account') {
    view = <AccountPage initialTab="overview" />;
  } else if (clean === '/account/orders') {
    view = <AccountPage initialTab="orders" />;
  } else if (clean === '/vendors') {
    view = <VendorPortalPage />;
  } else if (clean === '/support') {
    view = <SupportPage />;
  } else if (clean === '/console' || clean.startsWith('/console/')) {
    view = <AdminConsolePage />;
    routeKey = '/console';
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={routeKey}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
      >
        {view}
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user" transition={{ ease: EASE_OUT_EXPO }}>
        <I18nProvider>
          <AuthProvider>
            <StoreProvider>
              <Layout>
                <AppRoutes />
              </Layout>
            </StoreProvider>
          </AuthProvider>
        </I18nProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
