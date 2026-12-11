export interface UserProfile {
  id: string;
  name: string;
  mobile: string;
  wardId: string;
  role: 'user' | 'admin';
  createdAt: string;
  restoredAt?: string;
  lastActive?: string;
  totalVisits?: number;
  activeMinutes?: number;
}

export interface Ward {
  id: string;
  name: string;
  description?: string;
  isWaterRunning?: boolean;
}

export interface Schedule {
  id: string;
  wardId: string;
  dayOfWeek: number; // 0-6
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export interface Notification {
  id: string;
  message: string;
  wardId?: string;
  timestamp: string;
  targetUserId?: string;
  priority?: 'high' | 'normal';
  sound?: string;
}

export interface SupportRequest {
  id: string;
  userId: string;
  userName: string;
  wardId: string;
  subject: string;
  message: string;
  status: 'pending' | 'in_progress' | 'resolved';
  operatorReply?: string;
  adminComment?: string;
  timestamp: string;
  updatedAt?: string;
  isReadByUser?: boolean;
  isReadByAdmin?: boolean;
}

export type Language = 'mr' | 'en';

export interface PasswordResetRequest {
  id: string;
  userId: string;
  userName: string;
  mobile: string;
  status: 'pending' | 'approved' | 'rejected';
  newPassword?: string;
  timestamp: string;
}
