import type { ProgrammeItem } from '../db/schema.ts';
import type { SiteContentSettings } from '../shared/validation.ts';

export type AdminRole = 'super_admin' | 'admin' | 'staff';
export type AttendanceStatus = 'registered' | 'present' | 'absent';
export type EventStatus = 'draft' | 'published' | 'archived';

export interface PublicEvent {
  id: string;
  title: string;
  theme: string;
  slug: string;
  subtitle: string;
  description: string;
  themeDescription: string;
  coverImage: string;
  eventDate: string;
  startTime: string;
  timezone: string;
  venue: string;
  address: string;
  directions: string[];
  programme: ProgrammeItem[];
  phonePrimary: string;
  phoneSecondary: string;
  status: EventStatus;
  guestTotal?: number;
  presentTotal?: number;
  absentTotal?: number;
  registeredTotal?: number;
}

export interface GuestConfirmation {
  token: string;
  passCode: string;
  firstName: string;
  lastName: string;
  registeredAt: string;
  attendanceStatus: AttendanceStatus;
  checkedInAt?: string | null;
  event: {
    id: string;
    title: string;
    theme: string;
    eventDate: string;
    startTime: string;
    timezone: string;
    venue: string;
    address: string;
    directions: string[];
    phonePrimary: string;
    phoneSecondary: string;
  };
}

export interface AdminProfile {
  id: string;
  authUid: string | null;
  email: string;
  fullName: string;
  role: AdminRole;
  isActive: boolean;
  createdAt?: string;
}

export interface AdminGuestRow {
  id: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  startTime: string;
  venue: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  passCode: string;
  qrToken: string;
  registrationSource: 'website' | 'admin' | 'scan';
  attendanceStatus: AttendanceStatus;
  registeredAt: string;
  checkedInAt: string | null;
  checkedInByName?: string | null;
}

export interface AttendanceLogRow {
  id: string;
  action: string;
  previousStatus: string | null;
  newStatus: string;
  performedByName: string;
  performedAt: string;
  notes: string;
  firstName?: string;
  lastName?: string;
  passCode?: string;
  eventTitle?: string;
}

export interface ContactMessageRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  status: 'new' | 'handled';
  createdAt: string;
}

export type { SiteContentSettings, ProgrammeItem };
