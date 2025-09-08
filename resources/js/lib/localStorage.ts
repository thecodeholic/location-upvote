/**
 * Local storage utilities for managing group membership data
 */

export interface GroupMemberData {
  groupId: string;
  localUserId: string;
  name: string;
  joinedAt: string;
}

const STORAGE_PREFIX = 'choose-location-group-';

/**
 * Generate a stable local user ID if one doesn't exist
 */
export function getOrCreateLocalUserId(): string {
  const storageKey = `${STORAGE_PREFIX}local-user-id`;
  let localUserId = localStorage.getItem(storageKey);

  if (!localUserId) {
    // Generate a 16-character random string
    localUserId = Math.random().toString(36).substring(2, 18);
    localStorage.setItem(storageKey, localUserId);
  }

  return localUserId;
}

/**
 * Get group membership data from local storage
 */
export function getGroupMemberData(groupId: string): GroupMemberData | null {
  const storageKey = `${STORAGE_PREFIX}${groupId}`;
  const data = localStorage.getItem(storageKey);

  if (!data) {
    return null;
  }

  try {
    return JSON.parse(data);
  } catch (error) {
    console.error('Failed to parse group member data:', error);
    return null;
  }
}

/**
 * Save group membership data to local storage
 */
export function saveGroupMemberData(data: GroupMemberData): void {
  const storageKey = `${STORAGE_PREFIX}${data.groupId}`;
  localStorage.setItem(storageKey, JSON.stringify(data));
}

/**
 * Remove group membership data from local storage
 */
export function removeGroupMemberData(groupId: string): void {
  const storageKey = `${STORAGE_PREFIX}${groupId}`;
  localStorage.removeItem(storageKey);
}

/**
 * Check if user is a member of a group
 */
export function isGroupMember(groupId: string): boolean {
  return getGroupMemberData(groupId) !== null;
}

/**
 * Validate name format (2-40 chars, letters/digits/space/-/_)
 */
export function validateName(name: string): { isValid: boolean; error?: string } {
  if (!name || name.trim().length < 2) {
    return { isValid: false, error: 'Name must be at least 2 characters long' };
  }

  if (name.trim().length > 40) {
    return { isValid: false, error: 'Name must be no more than 40 characters long' };
  }

  const validPattern = /^[\p{L}\p{N}\s\-_]+$/u;
  if (!validPattern.test(name)) {
    return { isValid: false, error: 'Name can only contain letters, numbers, spaces, hyphens, and underscores' };
  }

  return { isValid: true };
}
