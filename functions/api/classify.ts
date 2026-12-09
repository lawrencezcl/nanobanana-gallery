import { GoogleGenAI, Type } from '@google/genai';

interface Env {
  GEMINI_API_KEY?: string;
}

const CATEGORY_LIST = [
  '1: 人像与自拍 (Portraits & Selfies)',
  '2: 产品与电商 (Product & E-Commerce)',
  '3: 海报与版式 (Posters & Layout)',
  '4: 插画与艺术 (Illustration & Art)',
  '5: 摄影风格 (Photography)',
  '6: 角色与 IP (Characters & IP)',
  '7: 3D 与渲染 (3D & Rendering)',
  '8: 文字设计 (Typography Design)',
  '9: 贴纸与素材 (Stickers & Assets)',
  '10: 场景与环境 (Scenes & Environments)',
  '11: 梗图与趣味 (Memes & Fun)',
  '12: 科幻与奇幻 (Sci-Fi & Fantasy)',
].join('\n');

/**
 * Cloudflare Pages Function: POST /api/classify
 * Server-side Gemini classification of a raw prompt into the 12-category NanoBanana taxonomy.
 */
export const onRequestPost = async (context: { request: Request; env: Env }) => {
  try {
    const apiKey = context.env.GEMINI_API_KEY;
    if (!apiKey) {
      return Response.json(
        { error: 'GEMINI_API_KEY is not configured in Cloudflare Pages environment secrets.' },
        { status: 503 },
      );
    }

    const body = (await context.request.json()) as { promptText?: string };
    const promptText = (body?.promptText || '').trim();
    if (promptText.length < 12) {
      return Response.json({ error: 'promptText must be at least 12 characters.' }, { status: 400 });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Classify this Nano Banana image generation prompt into exactly one category ID (1-12), extract 3-5 concise lowercase style tags, and score prompt specificity (0-100).\n\nCategories:\n${CATEGORY_LIST}\n\nPrompt:\n${promptText}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            categoryId: { type: Type.INTEGER },
            styleTags: { type: Type.ARRAY, items: { type: Type.STRING } },
            qualityScore: { type: Type.INTEGER },
            isSafe: { type: Type.BOOLEAN },
          },
          required: ['categoryId', 'styleTags', 'qualityScore', 'isSafe'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return Response.json(parsed, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Classification failed';
    return Response.json({ error: message }, { status: 500 });
  }
};
