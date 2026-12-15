import { parseEnvContent } from './load-env.js';

describe('parseEnvContent', () => {
  it('đọc chuẩn biến đơn dòng, bỏ qua comment và loại bỏ dấu nháy bao quanh', () => {
    const raw = `
# Comment
PORT=3001
FRONTEND_URL="http://localhost:3002"
NODE_ENV='development'
`;
    expect(parseEnvContent(raw)).toEqual({
      PORT: '3001',
      FRONTEND_URL: 'http://localhost:3002',
      NODE_ENV: 'development',
    });
  });

  it('đọc chuẩn JSON nhiều dòng (không bọc nháy) cho FIREBASE_SERVICE_ACCOUNT_JSON và tiếp tục đọc biến sau đó', () => {
    const raw = `
PORT=3001
FIREBASE_SERVICE_ACCOUNT_JSON={
  "type": "service_account",
  "project_id": "valkyria-of-verya",
  "private_key": "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n",
  "client_email": "firebase-adminsdk@valkyria-of-verya.iam.gserviceaccount.com"
}
AFTER_VAR=ok
`;
    const parsed = parseEnvContent(raw);
    expect(parsed.PORT).toBe('3001');
    expect(parsed.AFTER_VAR).toBe('ok');

    const jsonObj = JSON.parse(parsed.FIREBASE_SERVICE_ACCOUNT_JSON) as Record<
      string,
      string
    >;
    expect(jsonObj.client_email).toBe(
      'firebase-adminsdk@valkyria-of-verya.iam.gserviceaccount.com',
    );
    expect(jsonObj.private_key).toContain('BEGIN PRIVATE KEY');
  });

  it('đọc chuẩn JSON nhiều dòng bọc trong dấu nháy đơn hoặc nháy kép', () => {
    const raw = `
FIREBASE_SERVICE_ACCOUNT_JSON='{
  "project_id": "valkyria-of-verya",
  "client_email": "sa@valkyria.iam.gserviceaccount.com",
  "private_key": "key"
}'
`;
    const parsed = parseEnvContent(raw);
    const jsonObj = JSON.parse(parsed.FIREBASE_SERVICE_ACCOUNT_JSON) as Record<
      string,
      string
    >;
    expect(jsonObj.project_id).toBe('valkyria-of-verya');
    expect(jsonObj.client_email).toBe('sa@valkyria.iam.gserviceaccount.com');
  });
});
