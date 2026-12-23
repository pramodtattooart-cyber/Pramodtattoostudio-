'use client';

import { useUser } from '@/firebase';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { ScriptNotebook } from '@/components/notebook/ScriptNotebook';

export default function CandidateScriptNotebookPage() {
  const { user } = useUser();
  const { currentUser } = useVendorAuth();
  return (
    <ScriptNotebook
      mode="owner"
      ownerName={currentUser?.ownerName || user?.displayName || user?.email || 'Agent'}
    />
  );
}
