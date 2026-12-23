'use client';

import { useUser } from '@/firebase';
import { ScriptNotebook } from '@/components/notebook/ScriptNotebook';

export default function AdminScriptNotebookPage() {
  const { user } = useUser();
  return (
    <ScriptNotebook
      mode="admin"
      ownerName={user?.displayName || user?.email || 'Admin'}
    />
  );
}
