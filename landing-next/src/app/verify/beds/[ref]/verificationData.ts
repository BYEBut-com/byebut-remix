type JsonRecord = Record<string, unknown>;

export interface BedsAttestation {
  hash: string;
  createdAt: number;
  finality: string;
  payload: JsonRecord;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readLatestBedsAttestation(value: unknown): BedsAttestation | null {
  if (!isRecord(value) || !isRecord(value.data) || !Array.isArray(value.data.attestations)) {
    return null;
  }

  return value.data.attestations.reduce<BedsAttestation | null>((latest, item) => {
    if (
      !isRecord(item) ||
      typeof item.hash !== 'string' ||
      typeof item.created_at !== 'number' ||
      !Number.isFinite(item.created_at) ||
      typeof item.finality !== 'string' ||
      !isRecord(item.payload)
    ) {
      return latest;
    }

    if (latest && item.created_at <= latest.createdAt) return latest;

    return {
      hash: item.hash,
      createdAt: item.created_at,
      finality: item.finality,
      payload: item.payload,
    };
  }, null);
}
