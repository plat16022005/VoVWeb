import path from 'node:path';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { parseEnvFile } from './common/env/load-env.js';

function loadEnvironmentVariables() {
  const cwd = process.cwd();
  const backendEnvPath = path.resolve(cwd, '.env');
  const backendVars = parseEnvFile(backendEnvPath);
  for (const [key, val] of Object.entries(backendVars)) {
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }

  // Hỗ trợ tự nhận diện biến R2/Firebase Project từ ../frontend/.env.local khi chạy dev cục bộ nếu backend/.env chưa khai báo riêng
  if ((process.env.NODE_ENV || 'development') !== 'production') {
    const devFallbackKeys = [
      'R2_ACCOUNT_ID',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET_NAME',
      'R2_PUBLIC_DOMAIN',
      'R2_PUBLIC_URL',
      'NEXT_PUBLIC_R2_PUBLIC_DOMAIN',
      'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    ];
    const frontendEnvPath = path.resolve(cwd, '..', 'frontend', '.env.local');
    const frontendVars = parseEnvFile(frontendEnvPath);
    for (const key of devFallbackKeys) {
      if (!process.env[key] && frontendVars[key]) {
        process.env[key] = frontendVars[key];
      }
    }
    if (!process.env.FIREBASE_PROJECT_ID && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
      process.env.FIREBASE_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    }
  }
}

loadEnvironmentVariables();

const { AppModule } = await import('./app.module.js');

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  app.set('trust proxy', 1);
  app.useBodyParser('json', { limit: '100mb' });
  app.useBodyParser('urlencoded', { limit: '100mb', extended: true });

  // Enable CORS for frontend dev server
  app.enableCors({
    origin: [
      process.env.FRONTEND_URL ?? 'http://localhost:3002',
      'http://localhost:3002',
      'http://localhost:3000',
    ],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: [
      'Retry-After',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
    ],
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Global API prefix
  app.setGlobalPrefix('api');

  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  console.log(`🚀 Backend running on: http://localhost:${port}/api`);
}

await bootstrap();
