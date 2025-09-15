import { Head } from '@inertiajs/react';
import { useState, useEffect } from 'react';
import { getOrCreateLocalUserId, getGroupMemberData, saveGroupMemberData, validateName, GroupMemberData, getGroupLocations, addGroupLocation, validateLocationName, validatePrice, generateLocationId } from '../lib/localStorage';
import { Location, LocationFormData } from '../types';

// Extend window interface for timeout
declare global {
    interface Window {
        nameCheckTimeout?: NodeJS.Timeout;
    }
}

interface Location {
    id: number;
    group_id: string;
    name: string;
    latitude: number;
    longitude: number;
    added_by_local_user_id: string;
    created_at: string;
}

interface Group {
    id: string;
    name: string;
    created_at: string;
    created_by_local_user_id: string;
    locations: Location[];
}

interface GroupProps {
    group: Group;
}

export default function Group({ group }: GroupProps) {
    const [showCopied, setShowCopied] = useState(false);
    const [isJoined, setIsJoined] = useState(false);
    const [memberData, setMemberData] = useState<GroupMemberData | null>(null);
    const [showJoinForm, setShowJoinForm] = useState(false);
    const [name, setName] = useState('');
    const [nameError, setNameError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isCheckingName, setIsCheckingName] = useState(false);
    const [localUserId] = useState(() => getOrCreateLocalUserId());

    // Location form state
    const [locationForm, setLocationForm] = useState<LocationFormData>({ name: '', latitude: '', longitude: '' });
    const [locationFormErrors, setLocationFormErrors] = useState<{ name?: string; latitude?: string; longitude?: string }>({});
    const [isSubmittingLocation, setIsSubmittingLocation] = useState(false);
    const [locations, setLocations] = useState<Location[]>(group.locations || []);

    // Check if user is already a member on component mount
    useEffect(() => {
        const existingMemberData = getGroupMemberData(group.id);
        if (existingMemberData) {
            setMemberData(existingMemberData);
            setIsJoined(true);
        } else {
            setShowJoinForm(true);
        }

        // Load locations for this group
        const groupLocations = getGroupLocations(group.id);
        setLocations(groupLocations);
    }, [group.id]);

    // Real-time updates using Server-Sent Events
    useEffect(() => {
        if (!isJoined) return;

        const eventSource = new EventSource(route('groups.events', { groupId: group.id }));

        eventSource.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);

                if (data.type === 'locations') {
                    // Add new locations
                    setLocations(prev => {
                        const existingIds = new Set(prev.map(loc => loc.id));
                        const newLocations = data.locations.filter((loc: Location) => !existingIds.has(loc.id));
                        return [...prev, ...newLocations];
                    });
                } else if (data.type === 'deleted') {
                    // Remove deleted locations
                    setLocations(prev => prev.filter(loc => !data.location_ids.includes(loc.id)));
                }
            } catch (error) {
                console.error('Error parsing SSE data:', error);
            }
        };

        eventSource.onerror = (error) => {
            console.error('SSE connection error:', error);
        };

        return () => {
            eventSource.close();
        };
    }, [isJoined, group.id]);

    // Cleanup timeout on unmount
    useEffect(() => {
        return () => {
            if (window.nameCheckTimeout) {
                clearTimeout(window.nameCheckTimeout);
            }
        };
    }, []);

    const copyLink = async () => {
        const url = window.location.href;
        try {
            await navigator.clipboard.writeText(url);
            setShowCopied(true);
            setTimeout(() => setShowCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy: ', err);
        }
    };

    const checkNameAvailability = async (nameToCheck: string) => {
        if (!nameToCheck.trim()) return;

        setIsCheckingName(true);
        setNameError('');

        const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
        console.log('Name check CSRF Token:', csrfToken);

        try {
            const response = await fetch(`/g/${group.id}/check-name`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken || '',
                },
                body: JSON.stringify({ name: nameToCheck }),
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: 'Network error' }));
                console.error('Name check failed:', errorData);
                return;
            }

            const data = await response.json();

            console.log('Name check response:', response.status, data);

            if (!data.available) {
                setNameError(data.message);
            }
        } catch (error) {
            console.error('Failed to check name availability:', error);
        } finally {
            setIsCheckingName(false);
        }
    };

    const handleNameChange = (value: string) => {
        setName(value);
        setNameError('');

        // Clear any existing timeout
        if (window.nameCheckTimeout) {
            clearTimeout(window.nameCheckTimeout);
        }

        // Debounce name checking
        window.nameCheckTimeout = setTimeout(() => {
            if (value.trim()) {
                checkNameAvailability(value);
            }
        }, 500);
    };

    const handleJoin = async () => {
        const trimmedName = name.trim();
        const validation = validateName(trimmedName);

        if (!validation.isValid) {
            setNameError(validation.error || 'Invalid name');
            return;
        }

        setIsLoading(true);
        setNameError('');

        const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
        console.log('CSRF Token:', csrfToken);

        try {
            const response = await fetch(`/g/${group.id}/join`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken || '',
                },
                body: JSON.stringify({
                    name: trimmedName,
                    local_user_id: localUserId,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: 'Network error' }));
                throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
            }

            const data = await response.json();

            console.log('Join response:', response.status, data);

            if (data.success) {
                const memberData: GroupMemberData = {
                    groupId: group.id,
                    localUserId: localUserId,
                    name: trimmedName,
                    joinedAt: data.member.joined_at,
                };

                saveGroupMemberData(memberData);
                setMemberData(memberData);
                setIsJoined(true);
                setShowJoinForm(false);
            } else {
                setNameError(data.error || 'Failed to join group');
            }
        } catch (error) {
            console.error('Failed to join group:', error);
            setNameError(`Failed to join group: ${error.message || 'Please try again.'}`);
        } finally {
            setIsLoading(false);
        }
    };

    const handleChangeName = () => {
        setShowJoinForm(true);
        setName(memberData?.name || '');
    };

    const handleLocationFormChange = (field: keyof LocationFormData, value: string) => {
        setLocationForm(prev => ({ ...prev, [field]: value }));
        // Clear error when user starts typing
        if (locationFormErrors[field]) {
            setLocationFormErrors(prev => ({ ...prev, [field]: undefined }));
        }
    };

    const handleLocationSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!isJoined || !memberData) {
            return;
        }

        setIsSubmittingLocation(true);
        setLocationFormErrors({});

        // Validate form
        const errors: { name?: string; latitude?: string; longitude?: string } = {};

        if (!locationForm.name.trim()) {
            errors.name = 'Location name is required';
        } else if (locationForm.name.trim().length < 2) {
            errors.name = 'Location name must be at least 2 characters';
        } else if (locationForm.name.trim().length > 100) {
            errors.name = 'Location name must be less than 100 characters';
        }

        if (!locationForm.latitude.trim()) {
            errors.latitude = 'Latitude is required';
        } else {
            const lat = parseFloat(locationForm.latitude);
            if (isNaN(lat) || lat < -90 || lat > 90) {
                errors.latitude = 'Latitude must be between -90 and 90';
            }
        }

        if (!locationForm.longitude.trim()) {
            errors.longitude = 'Longitude is required';
        } else {
            const lng = parseFloat(locationForm.longitude);
            if (isNaN(lng) || lng < -180 || lng > 180) {
                errors.longitude = 'Longitude must be between -180 and 180';
            }
        }

        if (Object.keys(errors).length > 0) {
            setLocationFormErrors(errors);
            setIsSubmittingLocation(false);
            return;
        }

        try {
            const response = await fetch(route('locations.store'), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || ''
                },
                body: JSON.stringify({
                    group_id: group.id,
                    name: locationForm.name.trim(),
                    latitude: parseFloat(locationForm.latitude),
                    longitude: parseFloat(locationForm.longitude)
                })
            });

            if (response.ok) {
                const data = await response.json();
                setLocations(prev => [...prev, data.location]);
                setLocationForm({ name: '', latitude: '', longitude: '' });
            } else {
                const errorData = await response.json();
                console.error('Error adding location:', errorData);
            }
        } catch (error) {
            console.error('Error adding location:', error);
        } finally {
            setIsSubmittingLocation(false);
        }
    };

    const deleteLocation = async (locationId: number) => {
        try {
            const response = await fetch(route('locations.destroy', locationId), {
                method: 'DELETE',
                headers: {
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || ''
                }
            });

            if (response.ok) {
                setLocations(prev => prev.filter(loc => loc.id !== locationId));
            }
        } catch (error) {
            console.error('Error deleting location:', error);
        }
    };

    return (
        <>
            <Head title={group.name}>
                <link rel="preconnect" href="https://fonts.bunny.net" />
                <link href="https://fonts.bunny.net/css?family=inter:400,500,600,700" rel="stylesheet" />
            </Head>
            <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-cyan-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900">
                {/* Background Pattern */}
                <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg%20width%3D%2260%22%20height%3D%2260%22%20viewBox%3D%220%200%2060%2060%22%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%3E%3Cg%20fill%3D%22none%22%20fill-rule%3D%22evenodd%22%3E%3Cg%20fill%3D%22%23e0e7ff%22%20fill-opacity%3D%220.1%22%3E%3Ccircle%20cx%3D%2230%22%20cy%3D%2230%22%20r%3D%222%22/%3E%3C/g%3E%3C/g%3E%3C/svg%3E')] opacity-40"></div>

                {/* Header */}
                <header className="relative bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border-b border-white/20 dark:border-gray-700/20">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex justify-between items-center h-20">
                            <div className="flex items-center space-x-4">
                                <div className="w-12 h-12 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
                                    <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                                    </svg>
                                </div>
                                <div>
                                    <h1 className="text-2xl font-bold bg-gradient-to-r from-gray-900 to-gray-600 dark:from-white dark:to-gray-300 bg-clip-text text-transparent">
                                        {group.name}
                                    </h1>
                                    <p className="text-sm text-gray-500 dark:text-gray-400">
                                        Created {new Date(group.created_at).toLocaleDateString()}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center space-x-3">
                                <button
                                    onClick={copyLink}
                                    className="inline-flex items-center px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:scale-105 transition-all duration-200"
                                >
                                    <svg
                                        className="w-5 h-5 mr-2"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                                        />
                                    </svg>
                                    Copy Link
                                </button>
                            </div>
                        </div>
                    </div>
                </header>

                {/* Main Content */}
                <main className="relative flex-1 p-6">
                    <div className="max-w-6xl mx-auto">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                                        {/* Map Card */}
                                        <div className="lg:col-span-2 mb-8">
                                            <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 dark:border-gray-700/20 p-8">
                                                <div className="flex items-center mb-6">
                                                    <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-600 rounded-xl flex items-center justify-center mr-4">
                                                        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                                                        </svg>
                                                    </div>
                                                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                                                        Locations Map
                                                    </h2>
                                                </div>

                                                {locations.length > 0 ? (
                                                    <div className="space-y-4">
                                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                                            {locations.map((location) => (
                                                                <div key={location.id} className="bg-gradient-to-r from-blue-50 to-cyan-50 dark:from-blue-900/20 dark:to-cyan-900/20 rounded-xl p-4 border border-blue-200 dark:border-blue-700">
                                                                    <h3 className="font-semibold text-gray-900 dark:text-white mb-2">
                                                                        {location.name}
                                                                    </h3>
                                                                    <div className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
                                                                        <div className="flex items-center">
                                                                            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                                                            </svg>
                                                                            <span className="font-mono">{location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</span>
                                                                        </div>
                                                                        <div className="flex items-center">
                                                                            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                                            </svg>
                                                                            <span>{new Date(location.created_at).toLocaleDateString()}</span>
                                                                        </div>
                                                                    </div>
                                                                    <div className="mt-3 flex justify-end">
                                                                        <button
                                                                            onClick={() => deleteLocation(location.id)}
                                                                            className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 p-1"
                                                                            title="Delete location"
                                                                        >
                                                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                                            </svg>
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="text-center py-12">
                                                        <div className="w-16 h-16 bg-gray-100 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
                                                            <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                                            </svg>
                                                        </div>
                                                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                                                            No locations yet
                                                        </h3>
                                                        <p className="text-gray-600 dark:text-gray-400">
                                                            Add the first location to get started
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Group Info Card */}
                                        <div className="lg:col-span-2">
                                <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 dark:border-gray-700/20 p-8">
                                    <div className="flex items-center mb-6">
                                        <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-emerald-600 rounded-xl flex items-center justify-center mr-4">
                                            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                        </div>
                                        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                                            Group Information
                                        </h2>
                                    </div>

                                    <div className="space-y-6">
                                        <div className="bg-gray-50 dark:bg-gray-700/50 rounded-2xl p-6">
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                                                    Group Name
                                                </span>
                                            </div>
                                            <p className="text-xl font-semibold text-gray-900 dark:text-white">
                                                {group.name}
                                            </p>
                                        </div>

                                        <div className="bg-gray-50 dark:bg-gray-700/50 rounded-2xl p-6">
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                                                    Created
                                                </span>
                                            </div>
                                            <p className="text-lg text-gray-900 dark:text-white">
                                                {new Date(group.created_at).toLocaleString()}
                                            </p>
                                        </div>

                                        <div className="bg-gray-50 dark:bg-gray-700/50 rounded-2xl p-6">
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                                                    Group ID
                                                </span>
                                            </div>
                                            <div className="flex items-center space-x-3">
                                                <code className="text-sm font-mono text-gray-800 dark:text-gray-200 bg-gray-200 dark:bg-gray-600 px-3 py-2 rounded-lg">
                                                    {group.id}
                                                </code>
                                                <button
                                                    onClick={() => {
                                                        navigator.clipboard.writeText(group.id);
                                                        setShowCopied(true);
                                                        setTimeout(() => setShowCopied(false), 2000);
                                                    }}
                                                    className="text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                                                >
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                                    </svg>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Join Form or Member Status */}
                                {showJoinForm && !isJoined && (
                                    <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-2xl p-6 text-white">
                                        <div className="flex items-center mb-4">
                                            <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center mr-3">
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                                </svg>
                                            </div>
                                            <h3 className="text-lg font-semibold">Join This Group</h3>
                                        </div>

                                        <div className="space-y-4">
                                            <div>
                                                <label htmlFor="name" className="block text-sm font-medium text-indigo-100 mb-2">
                                                    Your name
                                                </label>
                                                <input
                                                    type="text"
                                                    id="name"
                                                    value={name}
                                                    onChange={(e) => handleNameChange(e.target.value)}
                                                    placeholder="Enter your display name"
                                                    className="w-full px-4 py-3 bg-white/20 border border-white/30 rounded-xl text-white placeholder-indigo-200 focus:outline-none focus:ring-2 focus:ring-white/50 focus:border-transparent"
                                                    disabled={isLoading}
                                                />
                                                {nameError && (
                                                    <p className="mt-2 text-sm text-red-200 flex items-center">
                                                        <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                        </svg>
                                                        {nameError}
                                                    </p>
                                                )}
                                                {isCheckingName && (
                                                    <p className="mt-2 text-sm text-indigo-200 flex items-center">
                                                        <svg className="animate-spin w-4 h-4 mr-1" fill="none" viewBox="0 0 24 24">
                                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                        </svg>
                                                        Checking availability...
                                                    </p>
                                                )}
                                            </div>

                                            <button
                                                onClick={handleJoin}
                                                disabled={isLoading || !name.trim() || !!nameError}
                                                className="w-full bg-white text-indigo-600 font-semibold py-3 px-6 rounded-xl hover:bg-indigo-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center"
                                            >
                                                {isLoading ? (
                                                    <>
                                                        <svg className="animate-spin w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24">
                                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                        </svg>
                                                        Joining...
                                                    </>
                                                ) : (
                                                    'Join Group'
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Member Status */}
                                {isJoined && memberData && (
                                    <div className="bg-gradient-to-r from-green-500 to-emerald-600 rounded-2xl p-6 text-white">
                                        <div className="flex items-center justify-between mb-4">
                                            <div className="flex items-center">
                                                <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center mr-3">
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                    </svg>
                                                </div>
                                                <div>
                                                    <h3 className="text-lg font-semibold">Joined Successfully!</h3>
                                                    <p className="text-green-100 text-sm">You're now part of this group</p>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="bg-white/20 rounded-xl p-4 mb-4">
                                            <p className="text-sm text-green-100 mb-1">Joined as:</p>
                                            <p className="text-xl font-semibold">{memberData.name}</p>
                                        </div>

                                        <button
                                            onClick={handleChangeName}
                                            className="text-green-100 hover:text-white text-sm font-medium underline transition-colors duration-200"
                                        >
                                            Change name
                                        </button>
                                    </div>
                                )}

                                {/* Add Location Form */}
                                {isJoined && memberData && (
                                    <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 dark:border-gray-700/20 p-8">
                                        <div className="flex items-center mb-6">
                                            <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-cyan-600 rounded-xl flex items-center justify-center mr-4">
                                                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                                                </svg>
                                            </div>
                                            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                                                Add Location
                                            </h2>
                                        </div>

                                        <form onSubmit={handleLocationSubmit} className="space-y-6">
                                            <div>
                                                <label htmlFor="locationName" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                                    Location name
                                                </label>
                                                <input
                                                    type="text"
                                                    id="locationName"
                                                    value={locationForm.name}
                                                    onChange={(e) => handleLocationFormChange('name', e.target.value)}
                                                    placeholder="Enter location name"
                                                    className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                                                    disabled={isSubmittingLocation}
                                                />
                                                {locationFormErrors.name && (
                                                    <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-center">
                                                        <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                        </svg>
                                                        {locationFormErrors.name}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <label htmlFor="locationLatitude" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                                        Latitude
                                                    </label>
                                                    <input
                                                        type="number"
                                                        id="locationLatitude"
                                                        value={locationForm.latitude}
                                                        onChange={(e) => handleLocationFormChange('latitude', e.target.value)}
                                                        placeholder="e.g., 40.7128"
                                                        step="any"
                                                        min="-90"
                                                        max="90"
                                                        className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                                                        disabled={isSubmittingLocation}
                                                    />
                                                    {locationFormErrors.latitude && (
                                                        <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-center">
                                                            <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                            </svg>
                                                            {locationFormErrors.latitude}
                                                        </p>
                                                    )}
                                                </div>
                                                <div>
                                                    <label htmlFor="locationLongitude" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                                        Longitude
                                                    </label>
                                                    <input
                                                        type="number"
                                                        id="locationLongitude"
                                                        value={locationForm.longitude}
                                                        onChange={(e) => handleLocationFormChange('longitude', e.target.value)}
                                                        placeholder="e.g., -74.0060"
                                                        step="any"
                                                        min="-180"
                                                        max="180"
                                                        className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                                                        disabled={isSubmittingLocation}
                                                    />
                                                    {locationFormErrors.longitude && (
                                                        <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-center">
                                                            <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                            </svg>
                                                            {locationFormErrors.longitude}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <button
                                                type="submit"
                                                disabled={isSubmittingLocation || !locationForm.name.trim() || !locationForm.latitude.trim() || !locationForm.longitude.trim()}
                                                className="w-full bg-gradient-to-r from-blue-500 to-cyan-600 hover:from-blue-600 hover:to-cyan-700 text-white font-semibold py-3 px-6 rounded-xl shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all duration-200 flex items-center justify-center"
                                            >
                                                {isSubmittingLocation ? (
                                                    <>
                                                        <svg className="animate-spin w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24">
                                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                        </svg>
                                                        Adding...
                                                    </>
                                                ) : (
                                                    'Add Location'
                                                )}
                                            </button>
                                        </form>
                                    </div>
                                )}

                                {/* Locations List */}
                                {isJoined && memberData && (
                                    <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 dark:border-gray-700/20 p-8">
                                        <div className="flex items-center mb-6">
                                            <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-600 rounded-xl flex items-center justify-center mr-4">
                                                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                                </svg>
                                            </div>
                                            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                                                Locations
                                            </h2>
                                        </div>

                                        {locations.length === 0 ? (
                                            <div className="text-center py-12">
                                                <div className="w-16 h-16 bg-gray-100 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
                                                    <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                                    </svg>
                                                </div>
                                                <p className="text-gray-500 dark:text-gray-400 text-lg">No locations yet.</p>
                                                <p className="text-gray-400 dark:text-gray-500 text-sm mt-2">Add your first location above to get started!</p>
                                            </div>
                                        ) : (
                                            <div className="space-y-4">
                                                {locations.map((location) => (
                                                    <div key={location.id} className="bg-gray-50 dark:bg-gray-700/50 rounded-2xl p-6 border border-gray-200 dark:border-gray-600">
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex-1">
                                                                <div className="flex items-center justify-between mb-2">
                                                                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                                                                        {location.name}
                                                                    </h3>
                                                                    <span className="text-sm text-gray-500 dark:text-gray-400">
                                                                        {new Date(location.created_at).toLocaleDateString()}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center space-x-6">
                                                                    <div>
                                                                        <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Coordinates</span>
                                                                        <p className="text-sm font-mono text-gray-900 dark:text-white">
                                                                            {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
                                                                        </p>
                                                                    </div>
                                                                    <div>
                                                                        <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Score</span>
                                                                        <p className="text-xl font-bold text-gray-900 dark:text-white">
                                                                            -
                                                                        </p>
                                                                    </div>
                                                                    <div>
                                                                        <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Actions</span>
                                                                        <div className="flex space-x-2">
                                                                            <button
                                                                                onClick={() => deleteLocation(location.id)}
                                                                                className="text-red-400 hover:text-red-600 dark:hover:text-red-300 p-1 transition-colors duration-200"
                                                                                title="Delete location"
                                                                            >
                                                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                                                </svg>
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Quick Actions Sidebar */}
                            <div className="space-y-6">
                                <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 dark:border-gray-700/20 p-6">
                                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                                        Quick Actions
                                    </h3>
                                    <div className="space-y-3">
                                        <button
                                            onClick={copyLink}
                                            className="w-full flex items-center justify-center px-4 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:scale-105 transition-all duration-200"
                                        >
                                            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                            </svg>
                                            Copy Share Link
                                        </button>

                                        <a
                                            href={route('home')}
                                            className="w-full flex items-center justify-center px-4 py-3 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 font-semibold rounded-xl transition-all duration-200"
                                        >
                                            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                                            </svg>
                                            Create New Group
                                        </a>
                                    </div>
                                </div>

                                <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-3xl p-6 text-white">
                                    <h3 className="text-lg font-semibold mb-2">
                                        Share with Others
                                    </h3>
                                    <p className="text-indigo-100 text-sm mb-4">
                                        Send this link to invite others to join your group
                                    </p>
                                    <div className="bg-white/20 rounded-xl p-3">
                                        <code className="text-sm font-mono break-all">
                                            {window.location.href}
                                        </code>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </main>

                {/* Toast Notification */}
                {showCopied && (
                    <div className="fixed bottom-6 right-6 bg-gradient-to-r from-green-500 to-emerald-600 text-white px-6 py-4 rounded-2xl shadow-2xl z-50 transform transition-all duration-300 animate-bounce">
                        <div className="flex items-center">
                            <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                            <span className="font-semibold">Copied to clipboard!</span>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
