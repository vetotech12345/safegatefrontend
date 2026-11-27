// Polls and events. Mirrors the proposed contract in docs/contracts/admin-proposed.md ("Polls", "Events").
// Admin close / cancel and the cancellation fields are additions: docs/ADMIN_MISSING_BACKEND_APIS.md (P1–P3, E1–E3).
import type { UUID } from '../types';

export interface PersonRef { id: UUID; name: string }

export interface PollOption { id: UUID; text: string; votes: number }

export interface Poll {
  id: UUID;
  question: string;
  options: PollOption[];
  createdBy: PersonRef;
  createdAt: string;
  closesAt: string;
  closedEarlyAt: string | null;
  /** The caller's vote; always null for admins, who do not vote. */
  myOptionId: UUID | null;
}

export const EVENT_CATEGORIES = ['FESTIVAL', 'MEETING', 'SPORTS', 'KIDS', 'WORKSHOP', 'OTHER'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export interface SocietyEvent {
  id: UUID;
  title: string;
  description: string;
  category: EventCategory;
  venue: string;
  startsAt: string;
  endsAt: string;
  organizer: PersonRef;
  createdAt: string;
  cancelled: boolean;
  /** Admin addition (E3): when and why the event was cancelled. */
  cancelledAt: string | null;
  cancellationReason: string | null;
  /** Head count of everyone going. */
  goingCount: number;
  /** The caller's head count; always null for admins. */
  myPeople: number | null;
}

export const POLL_SCOPES = ['OPEN', 'CLOSED'] as const;
export type PollScope = (typeof POLL_SCOPES)[number];
export const EVENT_SCOPES = ['UPCOMING', 'PAST'] as const;
export type EventScope = (typeof EVENT_SCOPES)[number];

/** POST /events/{id}/cancel (admin addition: the reason is required). */
export interface CancelEventRequest { reason: string }
export const CANCEL_REASON_MAX = 200;
