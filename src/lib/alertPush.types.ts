// Shared by alertPush.ts (phone) and alertPush.web.ts (browser).

/** `unsupported`: this device or browser can't show notifications outside the app. */
export type AlertPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export type AlertPermissionState = {
  status: AlertPermission;
  /** False when the system will not show the prompt again: the person has to use Settings. */
  canAskAgain: boolean;
};

export type LocalAlert = { id: string; title: string; body: string; route?: string };
