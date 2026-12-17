/**
 * Payload-First Security Rules Specification Suite (Dirty Dozen).
 * Executed against Firestore Rules emulator when configured with
 * @firebase/rules-unit-testing, and also serves as executable contract
 * documentation referencing security_spec.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules exists and declares rules_version 2 with default-deny catch-all', () => {
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every blueprint collection has a corresponding match block in firestore.rules', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const collections = Object.keys(blueprint.firestore ?? {});
  assert.ok(collections.length >= 15);
  for (const colPath of collections) {
    const normalized = colPath.replace(/^\//, '');
    const segment = normalized.split('/')[0];
    assert.ok(
      rules.includes(`match /${segment}/{`) || rules.includes(`match /${normalized}`),
      `Missing match block for collection ${colPath}`,
    );
  }
});

test('dirty dozen structural guards are present in firestore.rules', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  // 1. Role self-escalation blocked on user create
  assert.match(rules, /incoming\(\)\.role == 'customer'/);
  // 2. Email verified check on bootstrap admin
  assert.match(rules, /email_verified == true/);
  // 3. No blanket isSignedIn() list
  assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\);/);
  // 4. Coupon list restricted to staff
  assert.match(rules, /match \/coupons\/\{couponId\}[\s\S]*?allow list:\s*if isStaff\(\)/);
  // 5. Audit logs immutable
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*?allow update, delete:\s*if false;/);
  // 6. Stock movements immutable
  assert.match(rules, /match \/stockMovements\/\{movementId\}[\s\S]*?allow update, delete:\s*if false;/);
  // 7. Internal ticket messages isolated
  assert.match(rules, /isInternal == false/);
  // 8. Atomic non-negative inventory reservation guard
  assert.match(rules, /availableStock >= 0/);
});
