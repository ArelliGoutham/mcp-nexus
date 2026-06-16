import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserSarService } from '../user-sar-service.js';

const fakeUser = {
  id: 'user-1',
  email: 'jane@example.com',
  displayName: 'Jane Doe',
  roles: ['user'] as string[],
  createdAt: new Date('2026-01-01'),
};

const mockUserRepo = { findById: vi.fn() };
const mockConnectionRepo = { findByUserId: vi.fn() };
const mockAuditReader = { listUserAuditEventsForSar: vi.fn() };
const mockPermissionRepo = { findByUserId: vi.fn() };
const mockConsentRepo = { findUserConsents: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  mockUserRepo.findById.mockResolvedValue(fakeUser);
  mockConnectionRepo.findByUserId.mockResolvedValue([]);
  mockAuditReader.listUserAuditEventsForSar.mockResolvedValue({ events: [], total: 0 });
  mockPermissionRepo.findByUserId.mockResolvedValue([]);
  mockConsentRepo.findUserConsents.mockResolvedValue([]);
});

describe('UserSarService', () => {
  it('returns profile, connections, permissions and audit events for a valid user', async () => {
    const service = new UserSarService({
      userRepo: mockUserRepo as any,
      connectionRepo: mockConnectionRepo as any,
      auditReader: mockAuditReader as any,
      permissionRepo: mockPermissionRepo as any,
      consentRepo: mockConsentRepo as any,
    });

    const result = await service.assembleUserData({
      userId: 'user-1',
      requestId: 'req-1',
      environment: 'prod',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.profile.id).toBe('user-1');
      expect(result.profile.email).toBe('jane@example.com');
    }
    expect(mockConnectionRepo.findByUserId).toHaveBeenCalledWith('user-1');
    expect(mockPermissionRepo.findByUserId).toHaveBeenCalledWith('user-1');
    expect(mockConsentRepo.findUserConsents).toHaveBeenCalledWith('user-1');
  });

  it('passes actorUserId and 90-day window to audit reader', async () => {
    const before = Date.now();
    const service = new UserSarService({
      userRepo: mockUserRepo as any,
      connectionRepo: mockConnectionRepo as any,
      auditReader: mockAuditReader as any,
      permissionRepo: mockPermissionRepo as any,
      consentRepo: mockConsentRepo as any,
    });

    await service.assembleUserData({
      userId: 'user-1',
      requestId: 'req-1',
      environment: 'prod',
    });

    const auditCall = mockAuditReader.listUserAuditEventsForSar.mock.calls[0]![0];
    expect(auditCall.actorUserId).toBe('user-1');
    expect(auditCall.limit).toBe(500);
    const expectedEarliest = new Date(before - 90 * 24 * 60 * 60 * 1000);
    expect(auditCall.createdAfter.getTime()).toBeGreaterThanOrEqual(expectedEarliest.getTime() - 1000);
  });

  it('returns ok: false with user_not_found when user does not exist', async () => {
    mockUserRepo.findById.mockResolvedValue(null);
    const service = new UserSarService({
      userRepo: mockUserRepo as any,
      connectionRepo: mockConnectionRepo as any,
      auditReader: mockAuditReader as any,
      permissionRepo: mockPermissionRepo as any,
      consentRepo: mockConsentRepo as any,
    });

    const result = await service.assembleUserData({
      userId: 'nonexistent',
      requestId: 'req-1',
      environment: 'prod',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('user_not_found');
    }
  });
});
