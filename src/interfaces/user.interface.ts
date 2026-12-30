import { UserRole } from '../enums';

export interface IUserProfile {
  uid: string;
  email: string;
  username: string;
  name: string;
  role: UserRole;
  active: boolean;
  canChangePassword?: boolean;
  createdAt: string;
}

export interface ICreateUserInput {
  username: string;
  name: string;
  password: string;
  role: UserRole;
  canChangePassword?: boolean;
}

export interface IUpdateUserInput {
  name?: string;
  role?: UserRole;
  active?: boolean;
  canChangePassword?: boolean;
}
