
'use client';

import { useEffect, useRef, useState } from 'react';
import { onSnapshot, refEqual, type DocumentReference, type DocumentData, type DocumentSnapshot } from 'firebase/firestore';
import { errorEmitter } from '../error-emitter';
import { FirestorePermissionError } from '../errors';

export function useDoc<T = DocumentData>(docRef: DocumentReference<T> | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const docRefRef = useRef<DocumentReference<T> | null>(null);
  const isSameDoc =
    docRef === docRefRef.current ||
    (docRef !== null && docRefRef.current !== null && refEqual(docRefRef.current, docRef));

  if (!isSameDoc) {
    docRefRef.current = docRef;
  }

  const stableDocRef = docRefRef.current;

  useEffect(() => {
    if (!stableDocRef) {
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = onSnapshot(
      stableDocRef,
      (snapshot: DocumentSnapshot<T>) => {
        if (snapshot.exists()) {
          setData({ ...snapshot.data(), id: snapshot.id } as T);
        } else {
          setData(null);
        }
        setError(null);
        setLoading(false);
      },
      async (serverError: any) => {
        console.error('Firestore useDoc error:', serverError);
        if (serverError?.code === 'permission-denied') {
          const permissionError = new FirestorePermissionError({
            path: stableDocRef.path,
            operation: 'get',
          });
          errorEmitter.emit('permission-error', permissionError);
          setError(permissionError);
        } else {
          setError(serverError instanceof Error ? serverError : new Error(String(serverError)));
        }
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [stableDocRef]);

  return { data, loading, error };
}
