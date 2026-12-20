import { getPrimaryAdmin, primaryAuth } from './firebase-admin-auth';
import { createProjectBFirestoreClient, getSecondaryCredentials } from './project-b-firestore';

/**
 * @fileOverview Lightweight server-side Firebase facade.
 * Uses firebase-admin-auth for verifyIdToken() and zero-dependency REST for Project B Firestore
 * to prevent pulling @google-cloud/firestore, google-gax, and @grpc into build traces.
 */
export { getPrimaryAdmin, primaryAuth };

export const isSecondaryConfigured = () => Boolean(getSecondaryCredentials());

export const secondaryFirestore = () => createProjectBFirestoreClient();
