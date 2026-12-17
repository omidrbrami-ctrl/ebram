/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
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
      <h1 className="font-display text-3xl font-medium text-[#141517]">
        {t('Page not found', 'صفحه مورد نظر یافت نشد')}
      </h1>
      <p className="text-sm text-[#585B60]">
        {t('The requested route does not exist in the Arsenal store.', 'نشانی درخواستی در فروشگاه آرسنال وجود ندارد.')}
      </p>
      <div className="pt-2">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 text-xs font-medium bg-[#111214] text-white hover:bg-[#C8102E]"
        >
          {t('Return home', 'بازگشت به صفحه اصلی')}
        </button>
      </div>
    </div>
  );
}

function AppRoutes() {
  const { path } = useStore();
  const clean = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;

  if (clean === '/') return <HomePage />;
  if (clean === '/shop' || clean === '/collections') return <CatalogPage />;
  if (clean.startsWith('/product/')) {
    const slug = decodeURIComponent(clean.slice('/product/'.length));
    if (slug) return <ProductDetailPage slug={slug} />;
  }
  if (clean === '/cart') return <CartPage />;
  if (clean === '/compare') return <ComparePage />;
  if (clean === '/checkout') return <CheckoutPage />;
  if (clean === '/account') return <AccountPage initialTab="overview" />;
  if (clean === '/account/orders') return <AccountPage initialTab="orders" />;
  if (clean === '/vendors') return <VendorPortalPage />;
  if (clean === '/support') return <SupportPage />;
  if (clean === '/console' || clean.startsWith('/console/')) return <AdminConsolePage />;

  return <NotFoundView />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <AuthProvider>
          <StoreProvider>
            <Layout>
              <AppRoutes />
            </Layout>
          </StoreProvider>
        </AuthProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
