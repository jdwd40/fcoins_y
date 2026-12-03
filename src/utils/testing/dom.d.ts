// Types for the test-only DOM bridge (dom.js). Importing it installs a jsdom
// window as the global DOM.

export declare function fakeToken(userId: number): string;
export declare function signIn(user: { id: number; username: string; email?: string; funds?: number }): void;
export declare function signOut(): void;
