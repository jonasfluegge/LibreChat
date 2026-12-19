import type { Document, Types } from 'mongoose';
import { CursorPaginationParams } from '~/common';

export interface IGroup extends Document {
  _id: Types.ObjectId;
  name: string;
  description?: string;
  email?: string;
  avatar?: string;
  /** Array of member IDs (stores idOnTheSource values, not ObjectIds) */
  memberIds?: string[];
  /**
   * Whether the people picker offers the group to users who cannot read groups.
   * Unset (or `null`) follows `interface.peoplePicker.groupsVisibleByDefault`.
   */
  visibleInPeoplePicker?: boolean | null;
  source: 'local' | 'entra';
  /** External ID (e.g., Entra ID) - required for non-local sources */
  idOnTheSource?: string;
  createdAt?: Date;
  updatedAt?: Date;
  tenantId?: string;
  /** Derived search tokens (see `~/utils/search`); `select: false`. */
  nameTokens?: string[];
  emailTokens?: string[];
}

/** Limits a group search to the groups the people picker may offer. */
export interface GroupVisibility {
  /** Applied to groups without a `visibleInPeoplePicker` setting of their own. */
  fallback: boolean;
}

export interface CreateGroupRequest {
  name: string;
  description?: string;
  email?: string;
  avatar?: string;
  visibleInPeoplePicker?: boolean;
  memberIds?: string[];
  source: 'local' | 'entra';
  idOnTheSource?: string;
}

export interface UpdateGroupRequest {
  name?: string;
  description?: string;
  email?: string;
  avatar?: string;
  /** `null` clears the setting, so the group follows the configured default again. */
  visibleInPeoplePicker?: boolean | null;
  memberIds?: string[];
  source?: 'local' | 'entra' | 'ldap';
  idOnTheSource?: string;
}

export interface GroupFilterOptions extends CursorPaginationParams {
  // Includes email, name and description
  search?: string;
  source?: 'local' | 'entra' | 'ldap';
  hasMember?: string;
}
