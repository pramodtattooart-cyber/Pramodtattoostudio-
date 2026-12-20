import { Suspense } from 'react';
import type { Metadata } from 'next';
import { fetchPublicJobByCode, buildJobSocialDescription } from '@/lib/public-job-fetch';
import { resolveServerOrigin } from '@/lib/server-origin';
import { PublicJobLandingClient } from '@/components/PublicJobLandingClient';
import { Loader2 } from 'lucide-react';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const cleanCode = String(code || '').trim();
  const [job, origin] = await Promise.all([
    fetchPublicJobByCode(cleanCode),
    resolveServerOrigin(),
  ]);

  const shareCode = job?.shortCode || job?.id || cleanCode;
  const pageUrl = `${origin}/j/${encodeURIComponent(shareCode)}`;
  const posterImageUrl = `${origin}/api/jobs/poster/${encodeURIComponent(shareCode)}`;

  const title = job
    ? `${job.title} – ${job.companyName || 'JobConnect Pro'} | Apply Now`
    : 'Job Opening – Apply Directly | JobConnect Pro';

  const description = job
    ? buildJobSocialDescription(job)
    : 'Direct Job Application on JobConnect Pro — click to view job poster and apply immediately.';

  return {
    title,
    description,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      type: 'website',
      url: pageUrl,
      siteName: 'JobConnect Pro',
      title,
      description,
      images: [
        {
          url: posterImageUrl,
          width: 1200,
          height: 630,
          alt: job?.title || 'Job Opening Poster',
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

export default async function ShortJobLinkPage({ params }: PageProps) {
  const { code } = await params;
  const cleanCode = String(code || '').trim();
  const [job, origin] = await Promise.all([
    fetchPublicJobByCode(cleanCode),
    resolveServerOrigin(),
  ]);

  const shareCode = job?.shortCode || job?.id || cleanCode;
  const posterImageUrl = `${origin}/api/jobs/poster/${encodeURIComponent(shareCode)}`;

  const jsonLd = job
    ? {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: job.title,
        description: job.description || buildJobSocialDescription(job),
        datePosted: job.createdAt || new Date().toISOString(),
        employmentType: job.jobType || 'FULL_TIME',
        hiringOrganization: {
          '@type': 'Organization',
          name: job.companyName || 'JobConnect Pro Partner',
        },
        jobLocation: {
          '@type': 'Place',
          address: {
            '@type': 'PostalAddress',
            addressLocality: job.location || 'India',
            addressCountry: 'IN',
          },
        },
        image: posterImageUrl,
        ...(job.salaryMax > 0
          ? {
              baseSalary: {
                '@type': 'MonetaryAmount',
                currency: 'INR',
                value: {
                  '@type': 'QuantitativeValue',
                  minValue: job.salaryMin || job.salaryMax,
                  maxValue: job.salaryMax,
                  unitText: 'MONTH',
                },
              },
            }
          : {}),
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <Suspense
        fallback={
          <div className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-br from-sky-50 via-white to-indigo-50">
            <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
          </div>
        }
      >
        <PublicJobLandingClient initialJob={job} code={cleanCode} />
      </Suspense>
    </>
  );
}
