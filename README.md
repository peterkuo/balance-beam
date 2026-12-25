# Brass Balance

Live app: [https://peterkuo.github.io/balance-beam/](https://peterkuo.github.io/balance-beam/) · Public directory: [https://peterkuo.github.io/webApps/](https://peterkuo.github.io/webApps/)

A tactile brass-and-wood physical balance scale that helps learners aged 7–12 build intuition for algebraic equality (`=`) and both-sides operations (`−1`, `−2`, `−5`, `−x`, `÷2`, `÷3`, `÷4`). Place brass weights and beechwood `x` blocks, watch the scale sway smoothly on an underdamped spring-damper needle, divide into equal visual groups when hinted, and hear a soft brass harmonic chime at equilibrium.

**Current stage:** `v001 · Beta`

## Features

- **14 progressive challenges** across 4 stages: Balance intuition, Subtract equally, Split equally, and Two-step & variables on both sides (including `2x + 3 = 11` and `2x + 3 = x + 8`).
- **Sandbox & custom puzzle builder**: Place `x`, `1`, `2`, `5`, `10` on the left pan, right pan, or both sides; tap any piece on a pan to remove it; adjust `x` (1–20) and toggle visibility.
- **Direct link sharing**: Share a challenge (`#level=10`) or custom equation (`#mode=custom&lx=2&ln=3&rx=0&rn=11&x=4`) directly from the header share button.
- **Tactile physics & WebAudio**: Parallel-linkage SVG hanging pans stay plumb as the beam swings; soft synthesized wood tock, brass clink, division arpeggio, and harmonic equilibrium chime (respects `prefers-reduced-motion` and includes a Sound toggle in Help).
- **18 languages & offline-first**: Automatic browser-language detection with manual override across 18 locales including Traditional Chinese (`zh-TW`), English (`en`), and Arabic RTL (`ar`). Zero external runtime CDNs.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/balance-beam/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, user input, and puzzle actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** in the installed app to upgrade it. Both modes can use their last complete copy offline. Clearing site data can remove cached versions.

With the page focused, press `Ctrl+S` (`⌘S` on macOS) or click **? → Download offline HTML** to save a standalone single-file HTML copy that works directly via `file://` without updates or internet access.

For iPhone and iPad, use Safari’s Share menu and **Add to Home Screen**. For Android phones and tablets, open Chrome’s menu (`⋮`) and choose **Install** or **Add to Home screen**. Launch once online to cache the app.

## Privacy

All progress (solved levels, last level, sound toggle, language preference) is stored locally in the browser. No accounts, no uploads, no ads, and zero personal data in shared URLs or analytics.

## Development

Requires Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

After release authorization, publish from a clean `main` branch via `node tools/publish.mjs` (or from `../webapp-kit` via `node tools/publish-app.mjs balance-beam --publish --queue`).

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
