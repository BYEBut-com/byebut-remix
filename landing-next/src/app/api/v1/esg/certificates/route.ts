import { NextResponse } from 'next/server';

export async function GET() {
  // Mock ESG certificates
  const certificates = [
    {
      id: 'cert-1',
      co2_claimed_g: 1250,
      co2_claimed_kg: '1.25',
      merkle_proof: '0x1234567890abcdef',
      period: '2024-Q4',
      region: 'South America',
      issued_date: '2024-12-01',
      valid_until: '2025-03-01',
      data_sources: {
        'energy-consumption': 'API',
        'device-usage': 'Database',
      },
      records_sampled: 1500,
    },
    {
      id: 'cert-2',
      co2_claimed_g: 890,
      co2_claimed_kg: '0.89',
      merkle_proof: '0xabcdef1234567890',
      period: '2024-Q3',
      region: 'Global',
      issued_date: '2024-09-01',
      valid_until: '2024-12-01',
      data_sources: {
        'carbon-footprint': 'API',
        'user-activity': 'Database',
      },
      records_sampled: 1200,
    },
  ];

  return NextResponse.json({
    certificates,
    total: certificates.length,
  });
}
