
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { 
  AlertCircle, 
  ArrowLeft, 
  Home, 
  Search,
  LayoutGrid
} from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-xl w-full text-center space-y-8">
        {/* Error Illustration */}
        <div className="relative">
          <div className="text-[180px] font-black text-slate-200/50 leading-none select-none">404</div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="bg-blue-600 p-6 rounded-[32px] shadow-2xl shadow-blue-600/30 text-white animate-bounce">
              <AlertCircle className="h-16 w-16" />
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="space-y-4">
          <h2 className="text-4xl font-black text-slate-900 uppercase tracking-tight">Oops! Page Lost in Space</h2>
          <p className="text-slate-500 font-medium text-lg max-w-md mx-auto leading-relaxed">
            The page you are looking for might have been removed, had its name changed, or is temporarily unavailable.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          <Button asChild variant="outline" className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest border-2 bg-white hover:bg-slate-50 transition-all active:scale-95 group">
            <Link href="/">
              <Home className="mr-3 h-5 w-5 text-slate-400 group-hover:text-blue-600 transition-colors" />
              Go to Home
            </Link>
          </Button>
          <Button asChild className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest bg-blue-600 hover:bg-blue-700 shadow-xl shadow-blue-600/20 transition-all active:scale-95 group">
            <Link href="/candidate/dashboard">
              <LayoutGrid className="mr-3 h-5 w-5 text-white/70 group-hover:text-white transition-colors" />
              My Dashboard
            </Link>
          </Button>
        </div>

        {/* Search Suggestion */}
        <div className="pt-8 border-t border-slate-200">
           <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">Try searching instead</p>
           <div className="relative max-w-sm mx-auto">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="What are you looking for?" 
                className="w-full h-12 bg-white border-2 border-slate-100 rounded-2xl pl-11 pr-4 font-bold text-sm focus:outline-none focus:border-blue-600 transition-colors"
              />
           </div>
        </div>
      </div>
    </div>
  );
}
