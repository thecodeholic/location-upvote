/**
 * Local storage utilities for managing group membership data and locations
 */

import { Location } from '../types';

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

/**
 * Validate location name format (2-60 chars, letters/digits/space/-/_)
 */
export function validateLocationName(name: string): { isValid: boolean; error?: string } {
  if (!name || name.trim().length < 2) {
    return { isValid: false, error: 'Location name must be at least 2 characters long' };
  }

  if (name.trim().length > 60) {
    return { isValid: false, error: 'Location name must be no more than 60 characters long' };
  }

  const validPattern = /^[\p{L}\p{N}\s\-_]+$/u;
  if (!validPattern.test(name)) {
    return { isValid: false, error: 'Location name can only contain letters, numbers, spaces, hyphens, and underscores' };
  }

  return { isValid: true };
}

/**
 * Validate price format (positive number, decimals allowed)
 */
export function validatePrice(price: string): { isValid: boolean; error?: string; numericValue?: number } {
  if (!price || price.trim() === '') {
    return { isValid: false, error: 'Price is required' };
  }

  const numericValue = parseFloat(price);

  if (isNaN(numericValue)) {
    return { isValid: false, error: 'Price must be a valid number' };
  }

  if (numericValue <= 0) {
    return { isValid: false, error: 'Price must be greater than 0' };
  }

  return { isValid: true, numericValue };
}

/**
 * Get all locations for a group from local storage
 */
export function getGroupLocations(groupId: string): Location[] {
  const storageKey = `${STORAGE_PREFIX}locations-${groupId}`;
  const data = localStorage.getItem(storageKey);

  if (!data) {
    return [];
  }

  try {
    return JSON.parse(data);
  } catch (error) {
    console.error('Failed to parse group locations:', error);
    return [];
  }
}

/**
 * Save locations for a group to local storage
 */
export function saveGroupLocations(groupId: string, locations: Location[]): void {
  const storageKey = `${STORAGE_PREFIX}locations-${groupId}`;
  localStorage.setItem(storageKey, JSON.stringify(locations));
}

/**
 * Add a new location to a group
 */
export function addGroupLocation(location: Location): void {
  const locations = getGroupLocations(location.groupId);
  locations.push(location);
  saveGroupLocations(location.groupId, locations);
}

/**
 * Generate a random ID for locations
 */
export function generateLocationId(): string {
  return Math.random().toString(36).substring(2, 18);
}
