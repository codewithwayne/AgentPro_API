import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthToken, AuthTokenSchema } from './auth-token.schema';
import { AuthTokensService } from './auth-tokens.service';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AuthToken.name, schema: AuthTokenSchema },
    ]),
  ],
  providers: [AuthTokensService],
  exports: [AuthTokensService],
})
export class AuthTokensModule {}