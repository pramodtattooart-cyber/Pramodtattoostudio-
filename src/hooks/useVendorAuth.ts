
'use client';

import { useContext } from 'react';
import { AuthContext } from '@/contexts/AuthContext';

export const useVendorAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useVendorAuth must be used within an AuthProvider');
  }
  return context;
};
