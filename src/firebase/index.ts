'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, browserLocalPersistence, setPersistence } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

let persistenceInitialized = false;

export function initializeFirebase() {
  const firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  const firestore = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  const auth = getAuth(firebaseApp);
  const storage = getStorage(firebaseApp);

  if (typeof window !== 'undefined' && !persistenceInitialized) {
    persistenceInitialized = true;
    setPersistence(auth, browserLocalPersistence).catch(() => {});
  }

  return { firebaseApp, firestore, auth, storage };
}

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './auth/use-user';
