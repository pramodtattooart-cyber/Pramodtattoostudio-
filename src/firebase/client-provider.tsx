
'use client';

import React, { useEffect, useState } from 'react';
import { initializeFirebase } from './index';
import { FirebaseProvider } from './provider';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';

export function FirebaseClientProvider({ children }: { children: React.ReactNode }) {
  const [firebaseInstance, setFirebaseInstance] = useState<ReturnType<typeof initializeFirebase> | null>(null);

  useEffect(() => {
    setFirebaseInstance(initializeFirebase());
  }, []);

  if (!firebaseInstance) {
    return null;
  }

  return (
    <FirebaseProvider
      firebaseApp={firebaseInstance.firebaseApp}
      firestore={firebaseInstance.firestore}
      auth={firebaseInstance.auth}
      storage={firebaseInstance.storage}
    >
      <FirebaseErrorListener />
      {children}
    </FirebaseProvider>
  );
}
