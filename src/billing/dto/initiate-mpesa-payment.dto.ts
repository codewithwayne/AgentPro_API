import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class InitiateMpesaPaymentDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^(\+?254|0)?7\d{8}$|^(\+?254|0)?1\d{8}$/, {
    message: 'phone must be a valid Kenyan mobile number (e.g. 254712345678 or 0712345678)',
  })
  phone: string;
}