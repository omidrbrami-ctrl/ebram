/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { EASE_OUT_EXPO } from './components/MotionPrimitives';
import { AuthProvider } from './firebase/auth';
import { I18nProvider, useI18n } from './i18n';
import { StoreProvider, useStore } from './store/useStore';
import { HomePage } from './pages/HomePage';

const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const AdminConsolePage = lazy(() =>
  import('./pages/AdminConsolePage').then((m) => ({ default: m.AdminConsolePage })),
);
const CartPage = lazy(() => import('./pages/CartPage').then((m) => ({ default: m.CartPage })));
const CatalogPage = lazy(() => import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const ComparePage = lazy(() => import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })));
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })),
);
const SupportPage = lazy(() => import('./pages/SupportPage').then((m) => ({ default: m.SupportPage })));
const VendorPortalPage = lazy(() =>
  import('./pages/VendorPortalPage').then((m) => ({ default: m.VendorPortalPage })),
);

function RouteFallback() {
  return (
    <div className="min-h-[65vh] max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-16 space-y-6" aria-busy="true">
      <div className="h-8 w-56 bg-[#EFEFEE] animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-3">
            <div className="aspect-[4/3] bg-[#EFEFEE] animate-pulse" />
            <div className="h-4 w-2/3 bg-[#EFEFEE] animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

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
        <Suspense fallback={<RouteFallback />}>{view}</Suspense>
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
