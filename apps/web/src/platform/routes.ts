/** Paths of the app. All of them end with a slash (`trailingSlash` in next.config.mjs). */
export const routes = {
  home: (locale: string) => `/${locale}/`,
  level: (locale: string, courseId: string, levelId: string) =>
    `/${locale}/courses/${courseId}/levels/${levelId}/`,
  mission: (locale: string, courseId: string, missionId: string) =>
    `/${locale}/courses/${courseId}/missions/${missionId}/`,
  profile: (locale: string) => `/${locale}/profile/`,
  /** The claim page has no locale prefix: the verifier CLI opens `/claim#r=<receipt>`. */
  claim: () => '/claim/',
};

/** Prefix of the URL fragment that carries a receipt: `/claim#r=<base64url receipt>`. */
export const RECEIPT_HASH_PREFIX = '#r=';

/** Tokens of the verifier CLI command configured for the site (see next.config.mjs). */
export function verifyCliTokens(): string[] {
  return (process.env.NEXT_PUBLIC_REINO_VERIFY_CLI ?? '').split(/\s+/).filter((token) => token !== '');
}
