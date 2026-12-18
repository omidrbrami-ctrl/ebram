import firebaseConfig from '../../firebase-applet-config.json';

export const BOOTSTRAP_ADMIN_EMAIL = 'omidrbrami@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function formatFriendlyFirestoreError(error: unknown, locale?: 'en' | 'fa'): string {
  const isFa =
    locale === 'fa' ||
    (locale === undefined && typeof document !== 'undefined' && document.documentElement.lang === 'fa');
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return isFa
      ? 'سهمیه رایگان روزانه پایگاه داده به پایان رسیده است و نیمه‌شب به وقت اقیانوس آرام بازنشانی می‌شود.'
      : `Database daily free-tier quota exceeded. It resets at midnight Pacific. Upgrade options: https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    return isFa
      ? 'شما مجوز انجام این عملیات را ندارید. لطفاً با حساب مجاز وارد شوید.'
      : 'You do not have permission for this action. Please sign in with an authorized account.';
  }
  return isFa
    ? 'انجام درخواست در پایگاه داده ناموفق بود. لطفاً دوباره تلاش کنید.'
    : 'Unable to complete the database request. Please try again.';
}
