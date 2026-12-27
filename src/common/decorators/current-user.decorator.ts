import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface JwtUser {
  userId: string;
  companyId?: string;   // undefined for superadmins
  companyName?: string; // undefined for superadmins
  role: string;
}

/**
 * Usage:
 *   findAll(@CurrentUser() user: JwtUser)
 *   findAll(@CurrentUser('companyId') companyId: string)
 */
export const CurrentUser = createParamDecorator(
  (data: keyof JwtUser | undefined, ctx: ExecutionContext): any => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as JwtUser | undefined;
    if (!user) return undefined;
    return data ? user[data] : user;
  },
);