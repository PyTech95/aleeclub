// The web app shows in-app notifications only.
export async function registerForPush(): Promise<void> {}
export async function unregisterPush(): Promise<void> {}
export function onPushTap(_onLink: (link: string) => void): () => void { return () => {}; }
