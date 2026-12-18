import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  limit,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ReferralRecord } from '../types';

export const REFERRER_REWARD_COINS = 100;
export const REFERRED_REWARD_COINS = 50;
export const PENDING_REFERRAL_STORAGE_KEY = 'boardbeacon_pending_ref_code';

export function normalizeReferralCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export function isValidReferralCodeFormat(code: string): boolean {
  return /^[A-Z0-9]{6,12}$/.test(code);
}

export function deriveReferralCodeFromUid(uid: string): string {
  // Deterministic 8-character uppercase alphanumeric code (prefix BB + 6 chars)
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < uid.length; i += 1) {
    const ch = uid.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  let suffix = '';
  let state = (h1 ^ h2) >>> 0;
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[state % alphabet.length];
    state = (Math.imul(state ^ (i + 1), 0x45d9f3b) + (h1 >>> (i * 3))) >>> 0;
  }
  return `BB${suffix}`;
}

export function savePendingReferralCode(raw: string): string | null {
  const clean = normalizeReferralCode(raw);
  if (!isValidReferralCodeFormat(clean)) return null;
  try {
    localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, clean);
  } catch {
    // Ignore storage unavailability
  }
  return clean;
}

export function readPendingReferralCode(): string | null {
  try {
    const raw = localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY);
    if (!raw) return null;
    const clean = normalizeReferralCode(raw);
    return isValidReferralCodeFormat(clean) ? clean : null;
  } catch {
    return null;
  }
}

export function clearPendingReferralCode(): void {
  try {
    localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore storage unavailability
  }
}

export function captureReferralCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref');
    if (refParam) {
      const saved = savePendingReferralCode(refParam);
      if (saved) return saved;
    }
  } catch {
    // Ignore URL parsing issues
  }
  return readPendingReferralCode();
}

export function buildReferralShareUrl(code: string): string {
  try {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('ref', code);
    return url.toString();
  } catch {
    return `${window.location.origin}/?ref=${encodeURIComponent(code)}`;
  }
}

function toTimestampMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as any).toMillis === 'function') {
    return (val as any).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function parseReferralDoc(data: Record<string, unknown>): ReferralRecord {
  return {
    referredUid: String(data.referredUid || ''),
    referredName: String(data.referredName || 'Challenger').slice(0, 32),
    referrerUid: String(data.referrerUid || ''),
    code: String(data.code || ''),
    referrerCoins: Number(data.referrerCoins) || REFERRER_REWARD_COINS,
    referredCoins: Number(data.referredCoins) || REFERRED_REWARD_COINS,
    referrerClaimed: Boolean(data.referrerClaimed),
    createdAt: toTimestampMs(data.createdAt),
  };
}

/**
 * Ensures the signed-in verified player owns a unique /referralCodes/{code} document.
 */
export async function ensureReferralCodeForUser(uid: string, username: string): Promise<string> {
  const safeName = (username || 'Challenger').trim().slice(0, 32) || 'Challenger';
  const baseCode = deriveReferralCodeFromUid(uid);
  const candidates = [
    baseCode,
    `${baseCode}${uid.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 2) || 'X1'}`.slice(0, 10),
    `${baseCode}${uid.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(-2) || 'Z9'}`.slice(0, 10),
  ];

  for (const code of candidates) {
    if (!isValidReferralCodeFormat(code)) continue;
    const ref = doc(db, 'referralCodes', code);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as Record<string, unknown>;
        if (data.ownerUid === uid) {
          if (data.ownerName !== safeName) {
            await updateDoc(ref, {
              ownerName: safeName,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          return code;
        }
        // Hash collision with another player — try next candidate
        continue;
      }

      await setDoc(ref, {
        code,
        ownerUid: uid,
        ownerName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return code;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `referralCodes/${code}`);
    }
  }

  return baseCode;
}

/**
 * Updates the display name stored on the user's referral code document.
 */
export async function syncReferralCodeOwnerName(
  uid: string,
  code: string,
  newName: string
): Promise<void> {
  const cleanCode = normalizeReferralCode(code);
  const safeName = newName.trim().slice(0, 32);
  if (!uid || !isValidReferralCodeFormat(cleanCode) || !safeName) return;
  try {
    await updateDoc(doc(db, 'referralCodes', cleanCode), {
      ownerName: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: code name updates best-effort
  }
}

export interface RedeemReferralResult {
  status: 'redeemed' | 'already_redeemed' | 'invalid_code' | 'self_referral' | 'not_new_user';
  code?: string;
  referrerName?: string;
  coinsAwarded?: number;
}

/**
 * Redeems a referral code for a brand-new verified account.
 * Creates /referrals/{referredUid} (immutable one-time record) with referrerCoins=100, referredCoins=50.
 */
export async function redeemReferralCode(params: {
  newUserUid: string;
  newUserName: string;
  rawCode: string;
  isNewAccount: boolean;
}): Promise<RedeemReferralResult> {
  const cleanCode = normalizeReferralCode(params.rawCode);
  if (!isValidReferralCodeFormat(cleanCode)) {
    return { status: 'invalid_code' };
  }

  const referralDocRef = doc(db, 'referrals', params.newUserUid);
  let existingReferralSnap;
  try {
    existingReferralSnap = await getDoc(referralDocRef);
  } catch {
    // If not found or read fails on non-existent doc, continue to check carefully
    existingReferralSnap = null;
  }

  if (existingReferralSnap && existingReferralSnap.exists()) {
    return { status: 'already_redeemed' };
  }

  if (!params.isNewAccount) {
    return { status: 'not_new_user' };
  }

  const codeRef = doc(db, 'referralCodes', cleanCode);
  let codeSnap;
  try {
    codeSnap = await getDoc(codeRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `referralCodes/${cleanCode}`);
  }

  if (!codeSnap.exists()) {
    return { status: 'invalid_code', code: cleanCode };
  }

  const codeData = codeSnap.data() as Record<string, unknown>;
  const referrerUid = String(codeData.ownerUid || '');
  const referrerName = String(codeData.ownerName || 'Friend').slice(0, 32);

  if (!referrerUid || referrerUid === params.newUserUid) {
    return { status: 'self_referral', code: cleanCode };
  }

  const safeNewName = (params.newUserName || 'Challenger').trim().slice(0, 32) || 'Challenger';

  try {
    await setDoc(referralDocRef, {
      referredUid: params.newUserUid,
      referredName: safeNewName,
      referrerUid,
      code: cleanCode,
      referrerCoins: REFERRER_REWARD_COINS,
      referredCoins: REFERRED_REWARD_COINS,
      referrerClaimed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `referrals/${params.newUserUid}`);
  }

  return {
    status: 'redeemed',
    code: cleanCode,
    referrerName,
    coinsAwarded: REFERRED_REWARD_COINS,
  };
}

/**
 * Fetches whether the current user joined using a referral code (read-only).
 */
export async function fetchMyJoinedReferral(uid: string): Promise<ReferralRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'referrals', uid));
    if (!snap.exists()) return null;
    return parseReferralDoc(snap.data() as Record<string, unknown>);
  } catch {
    // Non-existent doc fails rule check when existing() is evaluated on get; safely return null
    return null;
  }
}

/**
 * Subscribes to all referral records where this user is the referrer (bounded to 100).
 */
export function subscribeToSentReferrals(
  referrerUid: string,
  onUpdate: (referrals: ReferralRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'referrals'),
    where('referrerUid', '==', referrerUid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const records = snap.docs
        .map((d) => parseReferralDoc(d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(records);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'referrals');
    }
  );
}

/**
 * Marks a referral document as claimed by the referrer (false -> true, one-time transition).
 */
export async function markReferralClaimedByReferrer(referredUid: string): Promise<void> {
  const ref = doc(db, 'referrals', referredUid);
  try {
    await updateDoc(ref, {
      referrerClaimed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `referrals/${referredUid}`);
  }
}
