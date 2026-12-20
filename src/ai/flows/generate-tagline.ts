'use server';

/**
 * @fileOverview Generates catchy business taglines via Gemini REST API
 * without pulling the heavy Genkit/OpenTelemetry tree into production traces.
 */

import { z } from 'zod';

const GenerateTaglineInputSchema = z.object({
  businessName: z.string().describe('The name of the business.'),
  businessDescription: z.string().describe('A short description of the business.'),
  businessCategory: z.string().describe('The category of the business.'),
});
export type GenerateTaglineInput = z.infer<typeof GenerateTaglineInputSchema>;

const GenerateTaglineOutputSchema = z.object({
  taglines: z.array(z.string()).describe('An array of generated taglines.'),
});
export type GenerateTaglineOutput = z.infer<typeof GenerateTaglineOutputSchema>;

export async function generateTagline(
  input: GenerateTaglineInput
): Promise<GenerateTaglineOutput> {
  const parsed = GenerateTaglineInputSchema.parse(input);
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY;
  if (!apiKey) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  const prompt = `You are a marketing expert specializing in creating catchy taglines for businesses. Generate 3 taglines for the following business:

Business Name: ${parsed.businessName}
Business Description: ${parsed.businessDescription}
Business Category: ${parsed.businessCategory}

Return strictly valid JSON with shape {"taglines": ["...", "...", "..."]}.`;

  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              taglines: {
                type: 'ARRAY',
                items: { type: 'STRING' },
              },
            },
            required: ['taglines'],
          },
        },
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Tagline generation failed (${response.status}): ${errText || response.statusText}`);
  }

  const data = await response.json();
  const rawText: string =
    data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
  const json = JSON.parse(rawText);
  return GenerateTaglineOutputSchema.parse(json);
}
