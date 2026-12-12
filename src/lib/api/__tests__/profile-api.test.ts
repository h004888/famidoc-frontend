import { describe, it, expect, vi, beforeEach } from 'vitest';
import { profileApi } from '../profile.api';
import { httpClient } from '../http-client';

const ok = (data: unknown) => ({ success: true, data });

describe('profileApi', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('tải ảnh bằng PUT multipart trường avatar', async () => {
    const upload = vi
      .spyOn(httpClient, 'upload')
      .mockResolvedValue(ok({ avatarUrl: 'u', avatarThumbUrl: 't' }));
    const file = new File(['x'], 'a.png', { type: 'image/png' });

    await expect(profileApi.uploadAvatar(file)).resolves.toEqual({
      avatarUrl: 'u',
      avatarThumbUrl: 't',
    });
    const [path, form, method] = upload.mock.calls[0];
    expect(path).toBe('/api/v1/users/me/avatar');
    expect(method).toBe('PUT');
    expect((form as FormData).get('avatar')).toBeInstanceOf(File);
  });

  it('gọi đúng đường dẫn basic-profile và bản chỉnh sửa', async () => {
    const patch = vi.spyOn(httpClient, 'patch').mockResolvedValue(ok({}));
    const post = vi.spyOn(httpClient, 'post').mockResolvedValue(ok({ id: 'r1' }));
    const get = vi.spyOn(httpClient, 'get').mockResolvedValue(ok(null));

    await profileApi.updateDoctorBasic({ bio: 'x' });
    await profileApi.updateFacilityBasic({ hotline: '0901888999' });
    await profileApi.cancelRevision('doctors', 'r1');
    await profileApi.reviewDoctorRevision('r1', { approved: true });
    await profileApi.reviewAdminRevision('r1', { approved: false, rejectionReason: 'mờ' });
    await expect(profileApi.getCurrentRevision('facilities')).resolves.toBeNull();

    expect(patch.mock.calls.map((c) => c[0])).toEqual([
      '/api/v1/doctors/me/basic-profile',
      '/api/v1/facilities/me/basic-profile',
    ]);
    expect(post.mock.calls.map((c) => c[0])).toEqual([
      '/api/v1/doctors/me/profile-revisions/r1/cancel',
      '/api/v1/facilities/me/doctor-profile-revisions/r1/review',
      '/api/v1/admin/profile-revisions/r1/review',
    ]);
    expect(get).toHaveBeenCalledWith('/api/v1/facilities/me/profile-revisions/current');
  });

  it('trang danh sách rỗng khi server không trả items', async () => {
    vi.spyOn(httpClient, 'get').mockResolvedValue(ok({}));
    await expect(profileApi.listAdminRevisions()).resolves.toMatchObject({ items: [] });
  });

  it('đọc đúng danh sách phân trang của backend (data là mảng, meta.pagination)', async () => {
    vi.spyOn(httpClient, 'get').mockResolvedValue({
      success: true,
      data: [{ id: 'r1' }],
      meta: { pagination: { page: 2, pageSize: 20, totalRecords: 21, totalPages: 2 } },
    } as never);
    await expect(profileApi.listDoctorRevisions({ page: 2 })).resolves.toEqual({
      items: [{ id: 'r1' }],
      meta: { total: 21, page: 2, limit: 20, totalPages: 2 },
    });
  });
});
