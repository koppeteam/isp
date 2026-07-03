import { IsUUID } from 'class-validator';
import { CreateRadiusSessionDto } from './create-radius-session.dto';

export class AgentRadiusSessionDto extends CreateRadiusSessionDto {
  @IsUUID()
  organizationId!: string;
}
