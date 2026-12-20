import { z } from 'zod';
import { NextResponse } from 'next/server';
import { verifyServerRequestAuth } from '@/lib/server-auth';

const GenerateApkSchema = z.object({
  businessName: z.string().min(1, { message: 'Business name is required.' }).max(120),
  logoUrl: z.string().url({ message: 'A valid logo URL is required.' }),
  shopUrl: z.string().url({ message: 'A valid shop URL is required.' }),
  version: z.string().max(24).optional().default('1.0.0'),
  themeColor: z
    .string()
    .regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, { message: 'Invalid hex color.' })
    .optional()
    .default('#29ABE2'),
});

export async function POST(request: Request) {
  try {
    const authResult = await verifyServerRequestAuth(request, { requireAdmin: true });
    if (!authResult.ok) {
      return NextResponse.json(
        { success: false, message: authResult.error },
        { status: authResult.status }
      );
    }

    const body = await request.json();
    const validationResult = GenerateApkSchema.safeParse(body);

    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          message: 'Invalid input.',
          errors: validationResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { businessName, version } = validationResult.data;
    const safeSlug = businessName.replace(/[^a-zA-Z0-9\-]/g, '-').slice(0, 60);

    return NextResponse.json(
      {
        success: true,
        message: 'APK build request validated.',
        requestedBy: authResult.uid,
        artifactSlug: `${safeSlug}-v${version}.apk`,
      },
      { status: 202 }
    );
  } catch (error) {
    console.error('APK Generation API Error:', error);
    return NextResponse.json(
      { success: false, message: 'An unexpected error occurred on the server.' },
      { status: 500 }
    );
  }
}
