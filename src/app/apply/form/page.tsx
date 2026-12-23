import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Loader2 } from 'lucide-react';
import {
  buildJobSocialDescription,
  fetchLatestPublicJob,
  fetchPublicJobByCode,
} from '@/lib/public-job-fetch';
import { resolveServerOrigin } from '@/lib/server-origin';
import { ApplyFormClient } from '@/components/ApplyFormClient';

export const dynamic = 'force-dynamic';

interface ApplyFormPageProps {
  searchParams: Promise<{ jobId?: string; ref?: string }>;
}

export async function generateMetadata({ searchParams }: ApplyFormPageProps): Promise<Metadata> {
  const resolved = await searchParams;
  const rawJobId = String(resolved?.jobId || '').trim();
  const rawRef = String(resolved?.ref || '').trim();

  const [job, origin] = await Promise.all([
    rawJobId && rawJobId !== 'general'
      ? fetchPublicJobByCode(rawJobId)
      : fetchLatestPublicJob(),
    resolveServerOrigin(),
  ]);

  const effectiveJob = job || (rawJobId && rawJobId !== 'general' ? await fetchLatestPublicJob() : null);
  const shareCode = effectiveJob?.shortCode || effectiveJob?.id || rawJobId || 'general';
  const posterImageUrl = `${origin}/api/jobs/poster/${encodeURIComponent(shareCode)}?v=2`;

  const urlParams = new URLSearchParams();
  if (effectiveJob?.id || rawJobId) {
    urlParams.set('jobId', effectiveJob?.id || rawJobId);
  }
  if (rawRef) {
    urlParams.set('ref', rawRef);
  }
  const qs = urlParams.toString();
  const pageUrl = `${origin}/apply/form${qs ? `?${qs}` : ''}`;

  const title = effectiveJob
    ? `${effectiveJob.title} – Apply Directly | ${effectiveJob.companyName || 'Dukaango Job Hub'}`
    : 'Direct Job Application Form – Apply Now | Dukaango Job Hub';

  const description = effectiveJob
    ? buildJobSocialDescription(effectiveJob)
    : 'Direct Job Application Form — बिना अकाउंट बनाए तुरंत ऑनलाइन आवेदन करें और जॉब पोस्टर देखें।';

  return {
    title,
    description,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      type: 'website',
      url: pageUrl,
      siteName: 'Dukaango Job Hub – JobConnect Pro',
      title,
      description,
      images: [
        {
          url: posterImageUrl,
          width: 1200,
          height: 630,
          alt: effectiveJob?.title || 'Job Opening Poster — Direct Apply',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [posterImageUrl],
    },
  };
}

export default function ApplyFormPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-br from-sky-50 via-white to-indigo-50">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        </div>
      }
    >
      <ApplyFormClient />
    </Suspense>
  );
}
