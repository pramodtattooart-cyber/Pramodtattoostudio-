'use server';

/**
 * @fileOverview Generates a shareable business card image via Gemini REST API
 * without pulling the heavy Genkit/OpenTelemetry tree into production traces.
 */

import { z } from 'zod';

const GenerateShareImageInputSchema = z.object({
  businessName: z.string().describe('The name of the business.'),
  tagline: z.string().optional().describe('A catchy tagline for the business.'),
  logoDataUri: z
    .string()
    .url()
    .describe("A data URI of the business logo. Format: 'data:<mimetype>;base64,<encoded_data>'."),
  shopUrl: z.string().url().describe("The URL to the vendor's shop page, for the QR code."),
  address: z.string().optional().describe('The physical address of the business.'),
  phone: z.string().optional().describe('The contact phone number.'),
  instagramHandle: z.string().optional().describe("The business's Instagram handle, e.g., @username."),
  youtubeHandle: z.string().optional().describe("The business's YouTube channel handle or a website URL."),
});
export type GenerateShareImageInput = z.infer<typeof GenerateShareImageInputSchema>;

const GenerateShareImageOutputSchema = z.object({
  imageDataUri: z.string().url().describe('The generated image as a data URI.'),
});
export type GenerateShareImageOutput = z.infer<typeof GenerateShareImageOutputSchema>;

function parseDataUri(uri: string): { mimeType: string; data: string } | null {
  const match = uri.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

export async function generateShareImage(
  input: GenerateShareImageInput
): Promise<GenerateShareImageOutput> {
  const parsed = GenerateShareImageInputSchema.parse(input);
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY;
  if (!apiKey) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  const promptParts = [
    'You are a talented graphic designer. Your task is to create a professional and visually appealing digital business card as a vertical image.',
    "Analyze the provided business logo. Based on the logo's colors, choose a suitable theme (either light or dark) that creates a modern, clean, and high-contrast design. Ensure all text is easily readable.",
    'The card MUST include the business logo provided in the image input.',
    `The card MUST include a prominent QR Code that encodes this exact URL: ${parsed.shopUrl}`,
    `Below the QR code, clearly display the shop's URL as text: ${parsed.shopUrl.replace(/^(https?:\/\/)/, '')}`,
    '\nBusiness Details to include:',
    `- Business Name: ${parsed.businessName}`,
  ];

  if (parsed.tagline) promptParts.push(`- Tagline: "${parsed.tagline}"`);
  if (parsed.phone) promptParts.push(`- Phone: ${parsed.phone}`);
  if (parsed.address) promptParts.push(`- Address: ${parsed.address}`);
  if (parsed.instagramHandle) promptParts.push(`- Instagram: ${parsed.instagramHandle}`);
  if (parsed.youtubeHandle) promptParts.push(`- YouTube: ${parsed.youtubeHandle}`);

  const parts: Array<Record<string, unknown>> = [];
  const logoInline = parseDataUri(parsed.logoDataUri);
  if (logoInline) {
    parts.push({ inlineData: logoInline });
  }
  parts.push({ text: promptParts.join('\n') });

  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-image:generateContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
        },
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Image generation failed (${response.status}): ${errText || response.statusText}`);
  }

  const data = await response.json();
  const responseParts: Array<{ inlineData?: { mimeType?: string; data?: string } }> =
    data?.candidates?.[0]?.content?.parts || [];
  const imagePart = responseParts.find((p) => p.inlineData?.data);

  if (!imagePart?.inlineData?.data) {
    throw new Error('Image generation failed. The model did not return an image.');
  }

  const mimeType = imagePart.inlineData.mimeType || 'image/png';
  return { imageDataUri: `data:${mimeType};base64,${imagePart.inlineData.data}` };
}
