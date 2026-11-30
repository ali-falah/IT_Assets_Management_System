import { canQueueOfflineRequest } from './offline-queue';

describe('canQueueOfflineRequest', () => {
  it('allows ordinary modifying API requests', () => {
    expect(canQueueOfflineRequest({ url: '/api/assets/123', method: 'PATCH', body: { name: 'Laptop' } })).toBeTrue();
  });

  it('rejects auth and read-only requests', () => {
    ['/api/auth/login', '/api/auth/register', '/api/auth/logout'].forEach(url => {
      expect(canQueueOfflineRequest({ url, method: 'POST', body: {} })).toBeFalse();
    });
    expect(canQueueOfflineRequest({ url: '/api/assets', method: 'GET' })).toBeFalse();
  });

  it('rejects multipart and file uploads', () => {
    const formData = new FormData();
    formData.append('file', new File(['document'], 'document.pdf'));
    expect(canQueueOfflineRequest({ url: '/api/assets/1/attachments', method: 'POST', body: formData })).toBeFalse();
    expect(canQueueOfflineRequest({ url: '/api/files/upload', method: 'POST', body: {} })).toBeFalse();
  });

  it('rejects nested plaintext credentials', () => {
    expect(canQueueOfflineRequest({
      url: '/api/users',
      method: 'POST',
      body: { user: { name: 'New User', password: 'do-not-persist' } }
    })).toBeFalse();
    expect(canQueueOfflineRequest({
      url: '/api/assets/1',
      method: 'PATCH',
      body: { metadata: { Authorization: 'Bearer secret' } }
    })).toBeFalse();
    expect(canQueueOfflineRequest({
      url: '/api/assets/1?token=secret',
      method: 'PATCH',
      body: { name: 'Laptop' }
    })).toBeFalse();
  });
});
