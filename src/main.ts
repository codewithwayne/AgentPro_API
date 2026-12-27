import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

// Log unhandled promise rejections instead of crashing silently (Node v15+
// defaults to exiting on these). Keeps the server alive when a stray promise
// rejects — the error is logged so you can trace and fix it.
process.on('unhandledRejection', (reason: any) => {
  console.error('🛑 Unhandled Promise Rejection:', reason?.message ?? reason);
  if (reason?.stack) {
    console.error(reason.stack);
  }
});

// Uncaught synchronous exceptions leave the process in an undefined state —
// log and exit so a process manager / watch can restart us cleanly.
process.on('uncaughtException', (err: Error) => {
  console.error('🛑 Uncaught Exception:', err.message);
  console.error(err.stack);
  process.exit(1);
});

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // whitelist is OFF for now because several existing DTOs (candidates, jobs,
  // partners, ...) don't have class-validator decorators yet. Flip to true
  // once every DTO is decorated in a later polish pass.
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      whitelist: false,
      forbidNonWhitelisted: false,
    }),
  );

  const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:3002')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  await app.listen(process.env.PORT ?? 3001);
}
bootstrap();