# Draft Content rating (IARC), target audience, and Data safety

Draft only, for Victor's review. Answers are grounded in the web game source in this repository (`index.html`, `play.html`, `privacy/index.html`, `vercel.json`, `sw.js`) as of 1 December 2026 (America/New_York).

**Important gap:** the Android Capacitor wrapper lives on Victor's laptop (`C:\Users\USER\.gemini\antigravity\scratch\ride-danfo-mobile`) and was not available to inspect here. These answers cover the web game that the app wraps. Extra Android plugins, permissions, or SDKs could exist in that project and must be checked before the forms are submitted.

## Suggested target audience

- **Suggested age group:** Everyone / 3+ (IARC typically maps a mild cartoon driving game with no blood, sexual content, or strong language to ESRB Everyone, PEGI 3, or the equivalent).
- **Why:** The player drives a minibus, picks up passengers, and follows a light story about fares and a fictional debt. There is no combat, no sexual content, and no strong language found in the shipped dialogue. Collisions are mild (the bus bumps a car or building, a short "Bump!" notice appears, and the bus bounces back).
- **Uncertainty:** Play Console also asks whether the app is "Primarily Child-Directed." This game is a general-audience driving story, not a children's learning app. Recommended answer: **No**, it is not primarily child-directed, even if the rating is Everyone.

## Content rating (IARC) questionnaire — recommended answers

Wording below follows the usual Play Console / IARC categories. The live form may use slightly different labels; match the closest item and keep the evidence.

### Violence

| Question (typical) | Recommended answer | Evidence |
| --- | --- | --- |
| Does the game contain violence? | **No realistic or graphic violence.** If the form asks about cartoon / mild violence, describe the bumping only. | `play.html` `bump()` / `resolveSolidCollisions()`: hitting a car or building plays a short tone and shows "💥 Bump! You hit a car/building". The bus is pushed back. There is no health bar, no injury animation, no blood, and no gore. |
| Violence against realistic human characters? | **No.** | Passengers and landmarks (including stylized "waving U.S. Presidents" at the White House finale) are not attacked. |
| Blood, gore, or dismemberment? | **No.** | No matching content in the source. |
| Weapons or combat? | **No.** | No weapons, shooting, or fighting gameplay. |

### Sexual content and nudity

| Question | Recommended answer | Evidence |
| --- | --- | --- |
| Sexual content, nudity, or sexual themes? | **No.** | No such content found. One line of dialogue uses the mild word "sweetie" in a passenger drop-off. |

### Language

| Question | Recommended answer | Evidence |
| --- | --- | --- |
| Profanity or crude language? | **No / none found.** | Dialogue uses casual West African English (for example "Oga", "chale") and fare banter. A search for common strong profanity in `play.html` did not find any. |

### Controlled substances

| Question | Recommended answer | Evidence |
| --- | --- | --- |
| Alcohol, tobacco, or illegal drugs? | **No.** | No use, sale, or promotion found. Food stalls (for example "Mama Put") are scenery only. |

### Gambling

| Question | Recommended answer | Evidence |
| --- | --- | --- |
| Real-world or simulated gambling? | **No.** | In-game naira, fares, and garage upgrades are fictional and have no cash-out. **Flag:** the Texas route includes Churchill Downs as a landmark on the drive (horse-racing venue). It is scenery and story text only, not a betting mini-game. If the form asks about "references to gambling," mention this landmark and let Victor decide whether to disclose it. |

### Horror / fear

| Question | Recommended answer | Evidence |
| --- | --- | --- |
| Horror themes or jump scares? | **No.** | Weather (rain, fog, dust, storms), a mountain rockfall flagman, and traffic are present, but not horror content. |

### User interaction and online features

| Question | Recommended answer | Evidence |
| --- | --- | --- |
| Can users communicate or interact with each other? | **No.** | Single-player. No chat, no accounts, no user-generated public content, no social graph. |
| Users can interact online? | **No** (beyond loading the game files). | The game fetches its own files and a CSS library; it does not provide player-to-player interaction. |
| Location sharing? | **No.** | No geolocation API use found. Optional tilt steering uses `deviceorientation` (orientation sensors), not GPS. |

### Digital purchases

| Question | Recommended answer | Evidence |
| --- | --- | --- |
| Does the app contain in-app purchases or paid content for sale? | **No, not in this version.** | Demo Stripe/Paystack buttons, public unlock codes, and visible $4.99 / $9.99 prices were removed on this branch. Pro and VIP passes are shown as "Coming soon" only. Fictional in-game naira is not real money. **If passes later go on sale through Play Billing, this answer must be updated before that release.** |

### Other

| Question | Recommended answer | Evidence |
| --- | --- | --- |
| Ads? | **No.** | No ad SDKs found. The privacy policy also states there are no ads. |
| Discrimination, crime, or unsimulated dangerous behavior presented as instruction? | **No.** | It is a driving game for entertainment, not real-road training. Terms of Use state the same. |

## Data safety form — recommended answers

Follow Play Console's Data safety categories. "Collected" means the developer (Bizel / Ride Danfo) collects it, not that a device may keep it locally.

### Data collection and sharing (overview)

- **Does the app collect personal or sensitive user data?** **No**, based on the web source and the existing Privacy Policy.
- **Is data shared with third parties?** **No** data is shared by the developer for advertising, analytics, or other purposes, because the developer does not collect player personal information.
- **Sold?** **No.**
- **Data handled in a way that is encrypted in transit?** The website and game files are served over HTTPS. **Yes**, for network loading of the game. There is no developer-operated player account backend in this repo.
- **Can users request deletion?** There is no developer-side player database to delete. Players can clear local data by clearing the site data for ridedanfo.fun, clearing the Android app's storage, or uninstalling. Contact: dtechx944@gmail.com.

### Data types

| Type | Collected? | Notes |
| --- | --- | --- |
| Location (approximate or precise) | **No** | No `geolocation` use found. Tilt uses device orientation, which is not location. |
| Personal info (name, email, phone, address) | **No** | No sign-up or login. |
| Financial info | **No** | No live payments in this version. Future Play or Paddle checkout would be handled by that provider; update this form if that ships. |
| Health and fitness | **No** | |
| Messages | **No** | |
| Photos, videos, or files | **No** | The game does not access the camera roll or file picker in this source. |
| Audio / microphone | **No** | Voices are pre-recorded `.ogg` clips under `voices/`, or (as a fallback) the device's built-in `speechSynthesis` voices. The game does not use `getUserMedia` or the microphone. Privacy Policy says the same. |
| Calendar, contacts | **No** | |
| App activity (gameplay, search, or interaction logs sent to the developer) | **No** | No analytics SDK (no gtag, Firebase Analytics, Sentry, Mixpanel, etc.) found in this repo. |
| App info and performance sent to the developer | **No** | |
| Device or other IDs | **No** | The developer does not read advertising IDs in this source. |

### Data stored only on the device (usually not declared as "collected")

`play.html` and `index.html` may write `localStorage` key `rideDanfoTier` (`free`, `pro`, or `vip`) to remember a pass level. `isTurboUnlocked()` also *reads* `rideDanfoTestMode`. The on-screen Test Mode button in this build is in-memory only and does not write that key. This data stays on the device and is not sent to a developer server in this source.

If Play's form treats on-device settings as "collected" only when they leave the device, the answer remains **not collected**. If a reviewer asks, describe this local setting.

### Network use that is not developer analytics

These happen when the game or site loads, and should be described in Data safety / Privacy if a reviewer asks, but they are not a first-party analytics SDK:

- Game files, music, and voice clips are loaded from the site (and may be cached by `sw.js`).
- `play.html` and `index.html` load Tailwind CSS from `https://cdn.tailwindcss.com`.
- Like any website, the hosting provider (currently Vercel) and that CDN may receive standard technical logs such as IP address, browser type, and request time, as already described in the Privacy Policy, section 5.
- Optional tilt steering listens for `deviceorientation` events after the player chooses Tilt. `vercel.json` allows accelerometer, gyroscope, and magnetometer in Permissions-Policy for this reason.

### Permissions that may appear on Android (uncertain)

The web app uses, or may prompt for:

- **Motion / orientation sensors**, only if the player chooses tilt steering.
- **Network access**, to load game files and the CSS CDN (the packaged app may also run locally / offline to some extent via the PWA service worker, but this was not tested in the Android wrapper).

**Not found in this web source, but unverified in the Capacitor project:** camera, microphone, contacts, precise location, notifications, advertising ID, billing permission.

## Uncertainties to resolve before submitting

1. **Capacitor Android wrapper and plugins** — not inspectable from this machine. Check `AndroidManifest.xml`, `capacitor.config`, and any Play Billing / analytics plugins before signing the Data safety form.
2. **Microsoft / system voices** — the game prefers pre-recorded clips in `voices/`, and may fall back to on-device `speechSynthesis` voices whose names include "Microsoft" or "Natural". This is on-device speech, not a cloud voice API call in this source, but the exact behavior depends on the player's OS. Do not describe it as a Microsoft partnership.
3. **Hosting and CDN logs** — Vercel and cdn.tailwindcss.com may log IPs. This is already disclosed in the Privacy Policy. It is not Ride Danfo analytics.
4. **Existing local unlocks** — if a tester previously redeemed a pass, `localStorage.rideDanfoTier` may still be `pro` or `vip` on that device. That value is not transmitted by this source.
5. **Churchill Downs landmark** — scenery only; confirm the gambling question with Victor if the form is strict about references.
6. **Future Paddle or Play Billing** — when paid passes actually go on sale, update Data safety (Financial info / Purchases), the IARC purchases question, the store listing, and the Privacy Policy.
7. **IARC form wording** — complete the official questionnaire in Play Console and adjust if a question does not match the table above. Do not submit until Victor reviews this draft.
