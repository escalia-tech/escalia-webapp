/** What the account routes answer; shared by the forms (no server import). */

export type AccountChallenge =
  | "EMAIL_OTP_REQUIRED"
  | "SMS_OTP_REQUIRED"
  | "SMS_MFA_REQUIRED"
  | "TOTP_MFA_REQUIRED"
  | "MFA_SETUP_REQUIRED"
  | "MFA_SELECTION_REQUIRED"
  | "PASSWORD_CHANGE_REQUIRED";

export type AccountSignInAnswer = { redirectTo: string } & (
  | { outcome: "signedIn"; recommendAuthenticatorApp?: true }
  | {
      outcome: "challenge";
      challenge: AccountChallenge;
      destination?: string;
      secretCode?: string;
    }
  | {
      outcome: "invalidCredentials" | "challengeExpired" | "tooManyAttempts" | "refused";
    }
);

/** The second steps answered with a code; the others ask for a new password or cannot be done here. */
export function asksForCode(challenge: AccountChallenge): boolean {
  return challenge !== "PASSWORD_CHANGE_REQUIRED" && challenge !== "MFA_SELECTION_REQUIRED";
}

/** The signed-in person's authenticator app, as the security settings show it. */
export interface AuthenticatorAppStatus {
  inUse: boolean;
  recommended: boolean;
}

/** What the app needs to be added: a QR code to scan, or the key to type, and the link both hold. */
export interface AuthenticatorAppSetup {
  secretCode: string;
  otpauthUri: string;
  qrCode: string;
}
