import { BadRequestException } from '@nestjs/common';
import { GachaR2Service } from './gacha-r2.service.js';

describe('GachaR2Service - ảnh đính kèm phiếu hỗ trợ', () => {
  const uid = 'player_uid_1';
  const original = { ...process.env };
  let service: GachaR2Service;

  beforeEach(() => {
    process.env.R2_ACCOUNT_ID = 'acc';
    process.env.R2_ACCESS_KEY_ID = 'key';
    process.env.R2_SECRET_ACCESS_KEY = 'secret';
    process.env.R2_BUCKET_NAME = 'bucket';
    process.env.R2_PUBLIC_DOMAIN = 'https://cdn.test/';
    service = new GachaR2Service();
  });

  afterEach(() => {
    process.env = { ...original };
  });

  const input = { fileName: 'anh.png', contentType: 'image/png', fileSize: 1000 };

  it('tạo link tải vào thư mục riêng của người chơi', () => {
    const res = service.createTicketImagePresignUrl(uid, input);
    expect(res.key).toMatch(/^tickets\/player_uid_1\/\d+_[0-9a-f]{8}\.png$/);
    expect(res.publicUrl).toBe(`https://cdn.test/${res.key}`);
    expect(res.uploadUrl).toContain('X-Amz-Signature=');
    expect(service.isOwnTicketImageUrl(uid, res.publicUrl)).toBe(true);
  });

  it('từ chối định dạng, dung lượng và phần mở rộng không hợp lệ', () => {
    const bad = (over: Record<string, unknown>) =>
      expect(() =>
        service.createTicketImagePresignUrl(uid, { ...input, ...over }),
      ).toThrow(BadRequestException);
    bad({ contentType: 'image/svg+xml' });
    bad({ contentType: 'video/mp4' });
    bad({ fileSize: 5 * 1024 * 1024 + 1 });
    bad({ fileSize: 0 });
    bad({ fileSize: undefined });
    bad({ fileName: 'anh.gif' });
  });

  it('từ chối uid có ký tự lạ để không thoát khỏi thư mục', () => {
    expect(() =>
      service.createTicketImagePresignUrl('../abc', input),
    ).toThrow(BadRequestException);
  });

  it('chỉ nhận URL ảnh nằm trong thư mục của đúng người gửi', () => {
    const base = 'https://cdn.test/tickets';
    expect(service.isOwnTicketImageUrl(uid, `${base}/${uid}/1_ab.png`)).toBe(true);
    expect(service.isOwnTicketImageUrl(uid, `${base}/other_uid_9/1_ab.png`)).toBe(false);
    expect(service.isOwnTicketImageUrl(uid, `${base}/${uid}/../x.png`)).toBe(false);
    expect(service.isOwnTicketImageUrl(uid, `${base}/${uid}/a/b.png`)).toBe(false);
    expect(service.isOwnTicketImageUrl(uid, 'https://evil.test/a.png')).toBe(false);
  });
});
