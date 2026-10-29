import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabaseAdmin } from './supabaseClient.js';
import { DeviceRegistrationError, registerDevice } from './deviceRegistration.js';

vi.mock('./storageConsent.js', () => ({
  hasRemoteStorageConsent: vi.fn().mockResolvedValue(true),
}));

const authenticatedUserId = 'user-123';
const deviceId = 'device-abc';

const existingDevice = {
  id: 'device-uuid',
  device_id: deviceId,
  device_type: 'laptop',
  device_name: 'Laptop',
  owner_id: authenticatedUserId,
  child_profile_id: null,
  organization_id: null,
  storage_mode: 'local',
  status: 'online',
  last_heartbeat: '2026-10-27T00:00:00.000Z',
  last_ip_address: null,
  metadata: {},
  agent_version: null,
  os_info: null,
  hardware_info: null,
  created_at: '2026-10-27T00:00:00.000Z',
  updated_at: '2026-10-27T00:00:00.000Z',
};

function createQuery(result: { data: typeof existingDevice | null; error: null }) {
  return {
    upsert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
}

describe('registerDevice ownership-safe upsert', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('inserts a new device without overwriting an existing owner', async () => {
    const insertQuery = createQuery({ data: existingDevice, error: null });
    const from = vi.spyOn(supabaseAdmin, 'from').mockReturnValue(insertQuery as never);

    const device = await registerDevice(
      { device_id: deviceId, device_type: 'laptop', storage_mode: 'local' },
      authenticatedUserId
    );

    expect(device.owner_id).toBe(authenticatedUserId);
    expect(insertQuery.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ device_id: deviceId, owner_id: authenticatedUserId }),
      { onConflict: 'device_id', ignoreDuplicates: true }
    );
    expect(insertQuery.update).not.toHaveBeenCalled();
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('updates an existing device only when the authenticated user still owns it', async () => {
    const insertQuery = createQuery({ data: null, error: null });
    const updateQuery = createQuery({ data: existingDevice, error: null });
    const from = vi
      .spyOn(supabaseAdmin, 'from')
      .mockReturnValueOnce(insertQuery as never)
      .mockReturnValueOnce(updateQuery as never);

    await registerDevice(
      { device_id: deviceId, device_type: 'laptop', storage_mode: 'local' },
      authenticatedUserId
    );

    expect(updateQuery.update).toHaveBeenCalledWith(
      expect.not.objectContaining({ owner_id: expect.anything() })
    );
    expect(updateQuery.eq).toHaveBeenNthCalledWith(1, 'device_id', deviceId);
    expect(updateQuery.eq).toHaveBeenNthCalledWith(2, 'owner_id', authenticatedUserId);
    expect(from).toHaveBeenCalledTimes(2);
  });

  it('rejects a conflicting device when the owner-filtered update matches no row', async () => {
    const insertQuery = createQuery({ data: null, error: null });
    const updateQuery = createQuery({ data: null, error: null });
    vi.spyOn(supabaseAdmin, 'from')
      .mockReturnValueOnce(insertQuery as never)
      .mockReturnValueOnce(updateQuery as never);

    await expect(
      registerDevice(
        { device_id: deviceId, device_type: 'laptop', storage_mode: 'local' },
        authenticatedUserId
      )
    ).rejects.toMatchObject<DeviceRegistrationError>({
      code: 'DEVICE_OWNERSHIP_CONFLICT',
      statusCode: 409,
    });

    expect(updateQuery.eq).toHaveBeenNthCalledWith(2, 'owner_id', authenticatedUserId);
  });
});
