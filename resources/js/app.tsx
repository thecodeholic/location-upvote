import '../css/app.css';

import { createInertiaApp } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

// Route helper function
declare global {
    function route(name: string, params?: any): string;
}

// @ts-ignore
window.route = (name: string, params: any = {}) => {
    const routes = {
        'home': '/',
        'groups.store': '/groups',
        'groups.show': (params: any) => `/g/${params.id}`,
    };

    const route = routes[name as keyof typeof routes];
    if (typeof route === 'function') {
        return route(params);
    }
    return route || '/';
};

createInertiaApp({
    title: (title) => title ? `${title} - ${appName}` : appName,
    resolve: (name) => resolvePageComponent(`./pages/${name}.tsx`, import.meta.glob('./pages/**/*.tsx')),
    setup({ el, App, props }) {
        const root = createRoot(el);

        root.render(<App {...props} />);
    },
    progress: {
        color: '#4B5563',
    },
});
