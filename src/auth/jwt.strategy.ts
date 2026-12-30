import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';

export interface JwtPayload {
  userId: string;
  companyId?: string;
  companyName?: string;
  role: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET')!,
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.usersService.findById(payload.userId);
    if (!user) {
      throw new UnauthorizedException('Invalid token');
    }
    if (user.status !== 'active') {
      throw new UnauthorizedException('Account is not active');
    }
    if (!user.password) {
      throw new UnauthorizedException('Account setup not complete');
    }

    return {
      userId: user._id.toString(),
      // superadmin has companyId = null -> expose as undefined so guard skips
      companyId: user.companyId ? user.companyId.toString() : undefined,
      companyName: payload.companyName,
      role: user.role, // freshest role, not the one baked in the token
    };
  }
}