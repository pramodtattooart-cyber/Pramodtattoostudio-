
'use client';

import { useEffect, useRef, useState } from 'react';
import { onSnapshot, queryEqual, type Query, type DocumentData, type QuerySnapshot } from 'firebase/firestore';
import { errorEmitter } from '../error-emitter';
import { FirestorePermissionError } from '../errors';

export function useCollection<T = DocumentData>(query: Query<T> | null) {
  const [data, setData] = useState<T[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const queryRef = useRef<Query<T> | null>(null);
  const isSameQuery =
    query === queryRef.current ||
    (query !== null && queryRef.current !== null && queryEqual(queryRef.current, query));

  if (!isSameQuery) {
    queryRef.current = query;
  }

  const stableQuery = queryRef.current;

  useEffect(() => {
    if (!stableQuery) {
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = onSnapshot(
      stableQuery,
      (snapshot: QuerySnapshot<T>) => {
        const items = snapshot.docs.map((doc) => ({
          ...doc.data(),
          id: doc.id,
        }));
        setData(items);
        setError(null);
        setLoading(false);
      },
      async (serverError: any) => {
        console.error('Firestore useCollection error:', serverError);
        if (serverError?.code === 'permission-denied') {
          const permissionError = new FirestorePermissionError({
            path: (stableQuery as any)._query?.path?.toString() || 'unknown_collection',
            operation: 'list',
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
  }, [stableQuery]);

  return { data, loading, error };
}
