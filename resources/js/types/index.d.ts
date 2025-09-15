export interface Auth {
    user: User;
}

export interface SharedData {
    name: string;
    quote: { message: string; author: string };
    auth: Auth;
    [key: string]: unknown;
}

export interface User {
    id: number;
    name: string;
    email: string;
    avatar?: string;
    email_verified_at: string | null;
    created_at: string;
    updated_at: string;
    [key: string]: unknown; // This allows for additional properties...
}

export interface Location {
    id: number;
    group_id: string;
    name: string;
    latitude: number;
    longitude: number;
    added_by_local_user_id: string;
    created_at: string;
}

export interface LocationFormData {
    name: string;
    latitude: string; // String to handle input validation
    longitude: string; // String to handle input validation
}
