import { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

const capabilitySchema = z.object({
  name: z.string(),
  description: z.string(),
  value: z.number(),
  status: z.string(),
  dcfMidUsd: z.number(),
  notes: z.string(),
});

const capabilitiesSchema = z.array(capabilitySchema);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const capabilities = await prisma.capability.findMany();
      const validatedCapabilities = capabilitiesSchema.parse(capabilities);
      res.status(200).json(validatedCapabilities);
    } catch (error) {
      res.status(500).json({ error: 'Internal Server Error' });
    }
  } else {
    res.setHeader('Allow', ['GET']);
    res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}