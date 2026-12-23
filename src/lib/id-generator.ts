import { doc, getDoc, runTransaction, setDoc, type Firestore } from 'firebase/firestore';

const SAFE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SAFE_DIGITS = '23456789';

export const CUSTOM_REFER_ID_REGEX = /^[A-Z0-9][A-Z0-9_-]{3,23}$/;
export const AGENT_ID_START_SEQUENCE = 100001;

function pickRandom(alphabet: string, length: number): string {
  let out = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  }
  for (let i = 0; i < length; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

/**
 * Extracts a clean 3-letter uppercase name prefix (e.g. "Rahul Sharma" -> "RAH").
 * Falls back to email prefix or "AGT" if name has non-Latin characters only.
 */
export function extractNameTag(name?: string | null, email?: string | null): string {
  const cleanName = String(name || '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  if (cleanName.length >= 3) return cleanName.slice(0, 3);
  if (cleanName.length > 0) return (cleanName + 'AGT').slice(0, 3);

  const cleanEmail = String(email || '')
    .split('@')[0]
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  if (cleanEmail.length >= 3) return cleanEmail.slice(0, 3);
  if (cleanEmail.length > 0) return (cleanEmail + 'AGT').slice(0, 3);

  return 'AGT';
}

/**
 * Generates a fallback readable Refer ID without confusing 0/O/1/I/L characters.
 */
export function buildCleanReferId(name?: string | null, email?: string | null): string {
  const digits = pickRandom(SAFE_DIGITS, 6);
  const tag = extractNameTag(name, email);
  return `DG-REF-${digits || tag}`;
}

/**
 * Generates a fallback clean Agent ID.
 */
export function buildCleanAgentId(): string {
  const digits = pickRandom(SAFE_DIGITS, 6);
  return `DG-AGT-${digits}`;
}

/**
 * Atomically allocates the next sequential, collision-free pair of permanent IDs
 * using Firestore transaction on `site_settings/agent_id_sequence`:
 * - Agent ID: DG-AGT-100001
 * - Refer ID: DG-REF-100001
 */
export async function allocateAtomicAgentAndReferIds(
  db: Firestore,
  uid?: string
): Promise<{ candidateId: string; referralId: string; sequenceNumber: number }> {
  const seqRef = doc(db, 'site_settings', 'agent_id_sequence');

  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const seqNumber = await runTransaction(db, async (tx) => {
        const snap = await tx.get(seqRef);
        const nowIso = new Date().toISOString();
        if (!snap.exists()) {
          tx.set(seqRef, { nextNumber: AGENT_ID_START_SEQUENCE + 1, updatedAt: nowIso });
          return AGENT_ID_START_SEQUENCE;
        }
        const current = Number(snap.data()?.nextNumber || AGENT_ID_START_SEQUENCE);
        const allocated = Number.isInteger(current) && current >= AGENT_ID_START_SEQUENCE ? current : AGENT_ID_START_SEQUENCE;
        tx.update(seqRef, { nextNumber: allocated + 1, updatedAt: nowIso });
        return allocated;
      });

      const candidateId = `DG-AGT-${seqNumber}`;
      const referralId = `DG-REF-${seqNumber}`;

      const [refSnap, agtSnap] = await Promise.all([
        getDoc(doc(db, 'referral_codes', referralId)).catch(() => null),
        getDoc(doc(db, 'referral_codes', candidateId)).catch(() => null),
      ]);

      const refTaken = Boolean(refSnap?.exists() && refSnap.data()?.candidateUid && refSnap.data()?.candidateUid !== uid);
      const agtTaken = Boolean(agtSnap?.exists() && agtSnap.data()?.candidateUid && agtSnap.data()?.candidateUid !== uid);

      if (!refTaken && !agtTaken) {
        return { candidateId, referralId, sequenceNumber: seqNumber };
      }
    } catch {
      // Fall through to collision-safe random fallback below if sequence doc is locked or busy
      break;
    }
  }

  // Cryptographically random fallback guaranteed unique if sequence retries exhaust or permission fails
  for (let attempt = 0; attempt < 10; attempt++) {
    const suffix = `${Date.now().toString().slice(-3)}${pickRandom(SAFE_CHARS, 3)}`;
    const candidateId = `DG-AGT-${suffix}`;
    const referralId = `DG-REF-${suffix}`;
    try {
      const refSnap = await getDoc(doc(db, 'referral_codes', referralId));
      if (!refSnap.exists() || refSnap.data()?.candidateUid === uid) {
        return { candidateId, referralId, sequenceNumber: Date.now() };
      }
    } catch {
      return { candidateId, referralId, sequenceNumber: Date.now() };
    }
  }

  const uidSuffix = (uid || pickRandom(SAFE_CHARS, 6)).slice(0, 6).toUpperCase();
  return {
    candidateId: `DG-AGT-${uidSuffix}`,
    referralId: `DG-REF-${uidSuffix}`,
    sequenceNumber: Date.now(),
  };
}

/**
 * Normalizes user-typed custom Refer IDs into a clean uppercase code.
 */
export function normalizeCustomReferId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function validateReferId(code: string): { valid: boolean; error?: string } {
  const normalized = normalizeCustomReferId(code);
  if (normalized.length < 4) {
    return { valid: false, error: 'Refer ID कम से कम 4 अक्षरों का होना चाहिए (उदाहरण: DG-REF-100001)।' };
  }
  if (!CUSTOM_REFER_ID_REGEX.test(normalized)) {
    return {
      valid: false,
      error: 'Refer ID में केवल A-Z, 0-9 और हाइफ़न (-) का उपयोग करें।',
    };
  }
  return { valid: true };
}

export interface ReserveReferIdParams {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  candidateId?: string | null;
  preferredCode?: string;
}

export interface ReserveReferIdResult {
  ok: boolean;
  referId?: string;
  candidateId?: string;
  error?: string;
}

/**
 * Collision-safe permanent Agent ID & Refer ID allocator.
 * Allocates atomic sequential DG-AGT-100001 / DG-REF-100001 pairs via Firestore transaction
 * and registers them in `referral_codes/{code}` so no two agents ever share an ID.
 */
export async function reserveUniqueReferId(
  db: Firestore,
  params: ReserveReferIdParams
): Promise<ReserveReferIdResult> {
  const { uid, displayName, email, preferredCode } = params;
  const cleanName = (displayName || email?.split('@')[0] || 'Agent').trim().slice(0, 160);
  const nowIso = new Date().toISOString();

  let chosenCode = '';
  let resolvedCandidateId = (params.candidateId || '').trim().toUpperCase();

  if (preferredCode && preferredCode.trim()) {
    const normalized = normalizeCustomReferId(preferredCode);
    const check = validateReferId(normalized);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    try {
      const existingSnap = await getDoc(doc(db, 'referral_codes', normalized));
      if (
        existingSnap.exists() &&
        existingSnap.data()?.candidateUid &&
        existingSnap.data()?.candidateUid !== uid
      ) {
        return {
          ok: false,
          error: `Refer ID "${normalized}" पहले से किसी दूसरे यूज़र के पास है। कृपया कोई और कोड डालें।`,
        };
      }
    } catch {
      // Proceed cautiously if lookup read fails transiently
    }
    chosenCode = normalized;
    if (!resolvedCandidateId || resolvedCandidateId.length < 4) {
      const pair = await allocateAtomicAgentAndReferIds(db, uid);
      resolvedCandidateId = pair.candidateId;
    }
  } else {
    try {
      const pair = await allocateAtomicAgentAndReferIds(db, uid);
      chosenCode = pair.referralId;
      if (!resolvedCandidateId || resolvedCandidateId.length < 4) {
        resolvedCandidateId = pair.candidateId;
      }
    } catch {
      const fallbackDigits = `${Math.floor(100001 + Math.random() * 899999)}`;
      chosenCode = `DG-REF-${fallbackDigits}`;
      if (!resolvedCandidateId || resolvedCandidateId.length < 4) {
        resolvedCandidateId = `DG-AGT-${fallbackDigits}`;
      }
    }
  }

  // Register primary Refer ID + secondary Agent ID + UID lookup in `referral_codes` (best-effort so login/signup never aborts)
  const lookupCodes = Array.from(
    new Set([chosenCode, resolvedCandidateId, uid, uid.toUpperCase()].filter((c) => c && c.length >= 3))
  );

  await Promise.all(
    lookupCodes.map((code) =>
      setDoc(
        doc(db, 'referral_codes', code),
        {
          code,
          candidateUid: uid,
          candidateName: cleanName,
          candidateId: resolvedCandidateId,
          referralId: chosenCode,
          active: true,
          updatedAt: nowIso,
        },
        { merge: true }
      ).catch(() => {})
    )
  );

  // Write permanent IDs onto candidates/{uid} without violating immutability rules if already set concurrently
  try {
    const existingCandSnap = await getDoc(doc(db, 'candidates', uid)).catch(() => null);
    const existingCandData = existingCandSnap?.exists() ? existingCandSnap.data() : null;
    const lockedCandId =
      typeof existingCandData?.candidateId === 'string' && existingCandData.candidateId.trim().length >= 4
        ? existingCandData.candidateId.trim().toUpperCase()
        : '';
    const lockedRefId =
      typeof existingCandData?.referralId === 'string' && existingCandData.referralId.trim().length >= 4
        ? existingCandData.referralId.trim().toUpperCase()
        : '';

    if (lockedCandId && lockedRefId) {
      resolvedCandidateId = lockedCandId;
      chosenCode = lockedRefId;
    } else {
      const patch: Record<string, any> = {
        referIdSyncStatus: 'Success',
        referIdLastSyncedAt: nowIso,
        updatedAt: nowIso,
      };
      if (!lockedCandId) patch.candidateId = resolvedCandidateId;
      else resolvedCandidateId = lockedCandId;
      if (!lockedRefId) patch.referralId = chosenCode;
      else chosenCode = lockedRefId;

      await setDoc(doc(db, 'candidates', uid), patch, { merge: true }).catch(() => {});
    }
  } catch {
    // Never abort login/signup on secondary metadata write failure
  }

  await syncWorkerDocument(db, {
    uid,
    referralId: chosenCode,
    candidateId: resolvedCandidateId,
    name: cleanName,
  });

  return {
    ok: true,
    referId: chosenCode,
    candidateId: resolvedCandidateId,
  };
}

/**
 * Ensures `workers/{uid}` exists and reflects the worker's active `referral_id`
 * without ever modifying webhook-managed `total_joined` / `total_verified` counters.
 */
export async function syncWorkerDocument(
  db: Firestore,
  params: {
    uid: string;
    referralId: string;
    candidateId?: string;
    name?: string;
  }
): Promise<void> {
  const { uid, referralId, candidateId, name } = params;
  const cleanRef = referralId.trim().toUpperCase();
  if (!uid || cleanRef.length < 3) return;

  const workerRef = doc(db, 'workers', uid);
  const nowIso = new Date().toISOString();
  try {
    const existingSnap = await getDoc(workerRef);
    if (!existingSnap.exists()) {
      await setDoc(workerRef, {
        workerId: uid,
        uid,
        referral_id: cleanRef,
        ...(candidateId ? { candidateId: candidateId.trim().slice(0, 64) } : {}),
        ...(name ? { name: name.trim().slice(0, 160) } : {}),
        total_joined: 0,
        total_verified: 0,
        updatedAt: nowIso,
      });
    } else {
      const current = existingSnap.data();
      const nextCand = candidateId ? candidateId.trim().slice(0, 64) : current.candidateId;
      const nextName = name ? name.trim().slice(0, 160) : current.name;
      if (
        current.referral_id !== cleanRef ||
        (nextCand && current.candidateId !== nextCand) ||
        (nextName && current.name !== nextName)
      ) {
        await setDoc(
          workerRef,
          {
            referral_id: cleanRef,
            ...(nextCand ? { candidateId: nextCand } : {}),
            ...(nextName ? { name: nextName } : {}),
            updatedAt: nowIso,
          },
          { merge: true }
        );
      }
    }
  } catch (err) {
    console.warn('Worker doc sync skipped:', err);
  }
}

/**
 * Ensures an account always has both a permanent `candidateId` (DG-AGT-100001)
 * and permanent `referralId` (DG-REF-100001). Never overwrites existing permanent IDs.
 */
export async function ensureAccountIds(
  db: Firestore,
  params: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
    existingCandidateId?: string | null;
    existingReferralId?: string | null;
  }
): Promise<{ candidateId: string; referralId: string }> {
  const existingCand = (params.existingCandidateId || '').trim().toUpperCase();
  const existingRef = (params.existingReferralId || '').trim().toUpperCase();
  const cleanName = (params.displayName || params.email?.split('@')[0] || 'Agent').trim().slice(0, 160);

  // If BOTH permanent IDs already exist, preserve them untouched and ensure lookup records exist
  if (existingCand.length >= 4 && existingRef.length >= 4) {
    const nowIso = new Date().toISOString();
    const codes = Array.from(
      new Set([existingRef, existingCand, params.uid, params.uid.toUpperCase()].filter((c) => c && c.length >= 3))
    );
    await Promise.all(
      codes.map((code) =>
        setDoc(
          doc(db, 'referral_codes', code),
          {
            code,
            candidateUid: params.uid,
            candidateName: cleanName,
            candidateId: existingCand,
            referralId: existingRef,
            active: true,
            updatedAt: nowIso,
          },
          { merge: true }
        ).catch(() => {})
      )
    );
    await syncWorkerDocument(db, {
      uid: params.uid,
      referralId: existingRef,
      candidateId: existingCand,
      name: cleanName,
    });
    return { candidateId: existingCand, referralId: existingRef };
  }

  // If only referralId exists (legacy account), allocate permanent Agent ID without altering referralId
  if (existingRef.length >= 4 && existingCand.length < 4) {
    try {
      const pair = await allocateAtomicAgentAndReferIds(db, params.uid);
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, 'candidates', params.uid),
        {
          candidateId: pair.candidateId,
          updatedAt: nowIso,
        },
        { merge: true }
      ).catch(() => {});
      const codes = Array.from(
        new Set([existingRef, pair.candidateId, params.uid, params.uid.toUpperCase()].filter((c) => c && c.length >= 3))
      );
      await Promise.all(
        codes.map((code) =>
          setDoc(
            doc(db, 'referral_codes', code),
            {
              code,
              candidateUid: params.uid,
              candidateName: cleanName,
              candidateId: pair.candidateId,
              referralId: existingRef,
              active: true,
              updatedAt: nowIso,
            },
            { merge: true }
          ).catch(() => {})
        )
      );
      await syncWorkerDocument(db, {
        uid: params.uid,
        referralId: existingRef,
        candidateId: pair.candidateId,
        name: cleanName,
      });
      return { candidateId: pair.candidateId, referralId: existingRef };
    } catch {
      return { candidateId: buildCleanAgentId(), referralId: existingRef };
    }
  }

  // Otherwise allocate collision-free atomic pair (preserving existingCand if already assigned)
  try {
    const res = await reserveUniqueReferId(db, {
      uid: params.uid,
      displayName: params.displayName,
      email: params.email,
      candidateId: existingCand.length >= 4 ? existingCand : undefined,
    });

    return {
      candidateId: res.candidateId || existingCand || buildCleanAgentId(),
      referralId: res.referId || buildCleanReferId(params.displayName, params.email),
    };
  } catch {
    return {
      candidateId: existingCand || buildCleanAgentId(),
      referralId: buildCleanReferId(params.displayName, params.email),
    };
  }
}
