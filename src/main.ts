import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { SignedUrlInterceptor } from './storage/signed-url.interceptor';
import { StorageService } from './storage/storage.service';

process.on('unhandledRejection', (reason: any) => {
  console.error('🛑 Unhandled Promise Rejection:', reason?.message ?? reason);
  if (reason?.stack) console.error(reason.stack);
});

process.on('uncaughtException', (err: Error) => {
  console.error('🛑 Uncaught Exception:', err.message);
  console.error(err.stack);
  process.exit(1);
});

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalInterceptors(
    new SignedUrlInterceptor(app.get(StorageService)),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      whitelist: false,
      forbidNonWhitelisted: false,
    }),
  );

  const corsOrigins = (
    process.env.CORS_ORIGINS ?? 'https://app.agentprohq.co.ke,http://localhost:3002'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  const port = Number(process.env.PORT) || 3001;

  await app.listen(port, '0.0.0.0');

  console.log(`AgentPro API running on port ${port}`);
}

bootstrap();