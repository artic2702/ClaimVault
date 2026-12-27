import { PickType } from '@nestjs/mapped-types';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { RegisterDto } from './register.dto.js';

export class ConfirmEmailDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token: string;
}

export class ForgotPasswordDto extends PickType(RegisterDto, ['email']) {}

export class ResetPasswordDto extends PickType(RegisterDto, ['password']) {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token: string;
}
