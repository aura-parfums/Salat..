import type { Request, Response } from 'express';
import { serverAppPromise } from '../server';

// Vercel routes every /api/* request through this Express application.
export default async function handler(req: Request, res: Response): Promise<void> {
  try {
    const app = await serverAppPromise;
    app(req, res);
  } catch (error) {
    console.error('[Vercel API bootstrap error]', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'تعذر تشغيل خدمة الخادم حالياً' });
    }
  }
}
