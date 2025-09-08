import { Head } from '@inertiajs/react';
import { useState, useEffect } from 'react';
import { getOrCreateLocalUserId, getGroupMemberData, saveGroupMemberData, validateName, GroupMemberData } from '../lib/localStorage';

// Extend window interface for timeout
declare global {
    interface Window {
        nameCheckTimeout?: NodeJS.Timeout;
    }
}

interface Group {
    id: string;
    name: string;
    created_at: string;
    created_by_local_user_id: string;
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

    // Check if user is already a member on component mount
    useEffect(() => {
        const existingMemberData = getGroupMemberData(group.id);
        if (existingMemberData) {
            setMemberData(existingMemberData);
            setIsJoined(true);
        } else {
            setShowJoinForm(true);
        }
    }, [group.id]);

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
