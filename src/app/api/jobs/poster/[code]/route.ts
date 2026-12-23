import { NextRequest, NextResponse } from 'next/server';
import { ImageResponse } from 'next/og';
import React from 'react';
import { fetchLatestPublicJob, fetchPublicJobByCode } from '@/lib/public-job-fetch';

export const dynamic = 'force-dynamic';

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isSafeExternalImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function buildFallbackPosterSvg(params: {
  title: string;
  company: string;
  location: string;
  salary: string;
  jobType: string;
}): string {
  const title = escapeXml(params.title.slice(0, 46));
  const company = escapeXml(params.company.slice(0, 42));
  const location = escapeXml(params.location.slice(0, 34));
  const salary = escapeXml(params.salary.slice(0, 34));
  const jobType = escapeXml(params.jobType.slice(0, 24));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="55%" stop-color="#1e3a8a"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
    <linearGradient id="cta" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1050" cy="110" r="220" fill="#38bdf8" opacity="0.14"/>
  <circle cx="140" cy="540" r="190" fill="#818cf8" opacity="0.16"/>
  <rect x="64" y="56" width="290" height="48" rx="24" fill="#10b981"/>
  <text x="209" y="88" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="2">HIRING NOW • LIVE</text>
  <text x="64" y="168" font-family="Arial, Helvetica, sans-serif" font-size="28" font-weight="800" fill="#bae6fd">${company}</text>
  <text x="64" y="255" font-family="Arial, Helvetica, sans-serif" font-size="56" font-weight="900" fill="#ffffff">${title}</text>
  <rect x="64" y="310" width="460" height="72" rx="18" fill="#ffffff" opacity="0.14"/>
  <text x="92" y="356" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="900" fill="#6ee7b7">${salary}</text>
  <rect x="548" y="310" width="380" height="72" rx="18" fill="#ffffff" opacity="0.14"/>
  <text x="576" y="356" font-family="Arial, Helvetica, sans-serif" font-size="28" font-weight="800" fill="#e0f2fe">${location}</text>
  <rect x="64" y="420" width="240" height="54" rx="16" fill="#38bdf8" opacity="0.22"/>
  <text x="184" y="455" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="800" fill="#ffffff" text-anchor="middle">${jobType}</text>
  <rect x="64" y="505" width="360" height="76" rx="22" fill="url(#cta)"/>
  <text x="244" y="553" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="900" fill="#ffffff" text-anchor="middle">APPLY NOW →</text>
  <text x="1136" y="560" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="800" fill="#cbd5e1" text-anchor="end">JOBCONNECT PRO</text>
</svg>`;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const cleanCode = String(code || '').trim();

  if (!cleanCode || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanCode)) {
    return new NextResponse('Invalid job code', { status: 400 });
  }

  const job =
    cleanCode.toLowerCase() === 'general'
      ? await fetchLatestPublicJob()
      : (await fetchPublicJobByCode(cleanCode)) || (await fetchLatestPublicJob());
  const rawPoster = job ? job.posterUrl || job.photoUrl || job.bannerUrl || '' : '';

  // Case 1: Inline base64 data URI -> serve raw image bytes so Facebook, Instagram, YouTube & WhatsApp crawlers display the poster thumbnail
  if (rawPoster.startsWith('data:image/')) {
    const match = rawPoster.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      const mimeType = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Content-Length': String(buffer.byteLength),
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        },
      });
    }
  }

  // Case 2: External HTTPS image URL -> proxy image bytes directly for rock-solid social crawler compatibility
  if (rawPoster && isSafeExternalImageUrl(rawPoster)) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const upstream = await fetch(rawPoster, {
        signal: controller.signal,
        headers: {
          Accept: 'image/*,*/*;q=0.8',
          'User-Agent': 'JobConnectPro-OG-Image/1.0',
        },
      });
      clearTimeout(timeout);

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (upstream.ok && contentType.startsWith('image/')) {
        const bytes = await upstream.arrayBuffer();
        return new NextResponse(bytes, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=3600, s-maxage=3600',
          },
        });
      }
    } catch {
      // Fall through to generated PNG poster card
    }
  }

  const salaryText =
    job && (job.salaryMin > 0 || job.salaryMax > 0)
      ? `Rs. ${job.salaryMin.toLocaleString('en-IN')} - ${job.salaryMax.toLocaleString('en-IN')} / ${job.salaryPeriod || 'Month'}`
      : 'Attractive Salary + Incentives';
  const titleText = (job?.title || 'Job Opening — Direct Apply Now').slice(0, 64);
  const companyText = (job?.companyName || 'Dukaango Job Hub • JobConnect Pro').slice(0, 50);
  const locationText = (job?.location || 'Pan India').slice(0, 40);
  const jobTypeText = (job?.jobType || 'Full Time').slice(0, 24);

  // Case 3: Crisp 1200x630 PNG job poster via ImageResponse (WhatsApp / Facebook / Telegram / X compatible)
  try {
    return new ImageResponse(
      React.createElement(
        'div',
        {
          style: {
            width: '1200px',
            height: '630px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '54px 64px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #0284c7 100%)',
            color: '#ffffff',
            fontFamily: 'sans-serif',
          },
        },
        React.createElement(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
          React.createElement(
            'div',
            {
              style: {
                display: 'flex',
                backgroundColor: '#10b981',
                color: '#ffffff',
                padding: '12px 26px',
                borderRadius: '999px',
                fontSize: '22px',
                fontWeight: 900,
                letterSpacing: '2px',
              },
            },
            'HIRING NOW • DIRECT APPLY FORM'
          ),
          React.createElement(
            'div',
            {
              style: {
                display: 'flex',
                backgroundColor: 'rgba(255,255,255,0.16)',
                color: '#e0f2fe',
                padding: '10px 22px',
                borderRadius: '14px',
                fontSize: '20px',
                fontWeight: 800,
              },
            },
            jobTypeText.toUpperCase()
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
          React.createElement(
            'div',
            { style: { display: 'flex', fontSize: '28px', fontWeight: 800, color: '#7dd3fc' } },
            companyText
          ),
          React.createElement(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: '56px',
                fontWeight: 900,
                lineHeight: 1.12,
                color: '#ffffff',
              },
            },
            titleText
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: '20px' } },
          React.createElement(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: 'rgba(255,255,255,0.14)',
                padding: '18px 28px',
                borderRadius: '20px',
                flex: 1,
              },
            },
            React.createElement(
              'div',
              { style: { display: 'flex', fontSize: '16px', color: '#bae6fd', fontWeight: 700 } },
              'SALARY / EARNING'
            ),
            React.createElement(
              'div',
              { style: { display: 'flex', fontSize: '30px', color: '#6ee7b7', fontWeight: 900, marginTop: '4px' } },
              salaryText
            )
          ),
          React.createElement(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: 'rgba(255,255,255,0.14)',
                padding: '18px 28px',
                borderRadius: '20px',
                minWidth: '340px',
              },
            },
            React.createElement(
              'div',
              { style: { display: 'flex', fontSize: '16px', color: '#bae6fd', fontWeight: 700 } },
              'JOB LOCATION'
            ),
            React.createElement(
              'div',
              { style: { display: 'flex', fontSize: '28px', color: '#ffffff', fontWeight: 900, marginTop: '4px' } },
              locationText
            )
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
          React.createElement(
            'div',
            {
              style: {
                display: 'flex',
                backgroundColor: '#10b981',
                color: '#ffffff',
                padding: '16px 34px',
                borderRadius: '18px',
                fontSize: '28px',
                fontWeight: 900,
              },
            },
            'APPLY DIRECTLY NOW ->'
          ),
          React.createElement(
            'div',
            { style: { display: 'flex', fontSize: '24px', fontWeight: 800, color: '#cbd5e1' } },
            'DUKAANGO • JOBCONNECT PRO'
          )
        )
      ),
      {
        width: 1200,
        height: 630,
        headers: {
          'Cache-Control': 'public, max-age=1800, s-maxage=1800',
        },
      }
    );
  } catch {
    const svg = buildFallbackPosterSvg({
      title: titleText,
      company: companyText,
      location: locationText,
      salary: salaryText,
      jobType: jobTypeText,
    });

    return new NextResponse(svg, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=600, s-maxage=600',
      },
    });
  }
}
