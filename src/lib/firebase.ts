
/**
 * @fileOverview Centralized Firebase initialization.
 * This file is now a proxy to the standardized @/firebase/index.ts
 * to prevent duplicate app initialization errors.
 */

import { initializeFirebase } from '@/firebase';

const { firebaseApp, firestore, auth, storage } = initializeFirebase();

// Compatibility layer for older imports
const app = firebaseApp;
const db = firestore;

export { app, db, auth, storage };
