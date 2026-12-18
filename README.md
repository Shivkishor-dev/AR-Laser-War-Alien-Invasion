# AR Laser War: Alien Invasion

A mobile-first, 16:9 landscape Augmented Reality first-person laser shooter built with **Three.js**, **WebXR (`immersive-ar` + `hit-test`)**, **HTML5/CSS3/TypeScript/React**, **Browser Camera APIs (`getUserMedia`)**, **Capacitor APK readiness**, and **procedural Web Audio synthesis**.

---

## True AR vs. Simulated AR vs. Virtual Fallback

This project implements an honest 3-tier adaptive AR pipeline across ARCore Android smartphones, mid-range mobile browsers, and desktop browsers:

1. **True AR — WebXR Device API (`immersive-ar` + `hit-test`)**
   - **Where it runs:** ARCore-supported Android devices using Google Chrome over HTTPS.
   - **What is real AR:** Uses `navigator.xr.requestSession('immersive-ar', { optionalFeatures: ['local-floor', 'hit-test', 'dom-overlay'] })` with `renderer.setAnimationLoop(...)` and `requestHitTestSource` real-world surface anchor detection. The phone tracks 6DoF physical movement and rotation while placing 3D drones and aliens directly over the hardware camera passthrough feed, with the interactive HUD mounted in WebXR `dom-overlay`.

2. **Simulated Camera-Background AR (`camera-sim`)**
   - **Where it runs:** Smartphone/tablet browsers where WebXR `immersive-ar` is unsupported or unavailable (e.g., older Android devices, WebViews, iOS Safari).
   - **What is simulated:** Streams the live rear camera feed via `navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } })` behind a transparent `THREE.WebGLRenderer({ alpha: true })` canvas. Aiming uses **3DoF rotational tracking** via `DeviceOrientationEvent` (gyroscope/compass) plus touch-drag panning. Because there is no SLAM mesh in `getUserMedia` mode, enemies orbit at room-scale virtual distances (`3.8m–10m`) around your viewpoint.

3. **Virtual 3D Battlefield Fallback (`holo-arena`)**
   - **Where it runs:** Desktop browsers without webcams, headless environments, or when camera access is declined/skipped.
   - **What it renders:** A continuously moving 3D sci-fi battlefield with scrolling terrain grid, streaming instanced canyon monoliths, rotating orbital megastructure, patrolling dreadnoughts, atmospheric particles, and hover-repositioning tactical cover barricades.

---

## Game Modes

1. **Solo Drone Invasion (`drone-invasion`):** Aerial flying Scout Drones and agile Stalkers swarm across your room in AR camera view or 3D battlefield.
2. **Moving Alien Combat (`alien-combat`):** Multi-class waves (`Scout Drone`, `Plasma Stalker`, `Warden Leviathan`) that dynamically approach, strafe, dodge, retreat, slip behind cover, and fire back across `Recruit`, `Vanguard`, and `Omega` difficulties.
3. **Gyro Aim Practice (`gyro-practice`):** Infinite shields (`Practice ∞`), non-attacking continuous moving drone targets, hit counter, and rolling target acquisition timer (`Track s`) to dial in phone gyroscope sensitivity and jitter smoothing.
4. **Multiplayer Laser Tag Architecture (`src/network/multiplayerProtocol.ts`):** Server-authoritative WebSocket match protocol & WebXR shared Cloud Anchor colocalization contract (`Cyan Squad` vs `Crimson Squad` / `Free-For-All` + 6-character match room code generator), inspectable from the Title Screen **Multiplayer** dialog. No simulated bots are misrepresented as online players.

---

## Key Features

- **Native 16:9 Landscape FPS Blaster (`src/game/laserGun.ts`, `src/game/vfxPool.ts`):** First-person 3D laser blaster with holographic reflex sight dot (crimson on target lock), cooling heat-sink vents, recoil kinematics, angular inertia lag, dynamic barrel convergence, and pooled 3D laser bolts & beam trails.
- **Gimbal-Free Gyroscope Aiming (`src/game/motionController.ts`):** Hardware `DeviceOrientationEvent` + `DeviceMotionEvent` with screen-orientation compensation and rear-camera 3D forward-vector yaw/pitch extraction, adaptive quaternion slerp jitter filtering, **Sensitivity** (`0.4x`–`2.2x`), **Center Aim / Recalibrate**, and **Motion ON/OFF**.
- **16:9 Fullscreen Landscape Enforcement & Touch Fallback (`src/App.tsx`, `src/components/GameHud.tsx`):** Requests fullscreen landscape (`screen.orientation.lock('landscape')`), auto-pauses active combat if rotated to portrait, and exposes a **Virtual Touch Aim Stick** + screen drag-to-look when gyro is unavailable or disabled, with **Two-Handed**, **One-Handed Right**, and **One-Handed Left** thumb layouts.

---

## How to Test Phone Rotation Aiming on Android Chrome

1. **Use a Secure Context (HTTPS or `localhost`):**
   - Android Chrome blocks `DeviceOrientationEvent`, `DeviceMotionEvent`, `getUserMedia` camera, and WebXR on insecure `http://` LAN IPs.
   - **Option A (Hosted HTTPS):** Open the deployed HTTPS URL in Android Chrome.
   - **Option B (USB Port Forwarding for Local Dev):** Connect your phone via USB with USB Debugging enabled, run `npm run dev`, open `chrome://inspect/#devices` on desktop Chrome, forward port `3000` → `localhost:3000`, and visit `http://localhost:3000` on your Android phone.
2. **Verify Chrome Permissions:**
   - In Android Chrome, tap the **lock / tune icon** in the address bar → **Permissions** → set **Camera** and **Motion sensors** to **Allow**.
3. **Play in 16:9 Landscape:**
   - Choose **Solo Drones**, **Alien Combat**, or **Practice**, then tap **Launch AR Camera** (or **3D Battlefield Fallback**).
   - Rotate horizontally left/right and tilt up/down to aim (`Gyro ON` in HUD), hold **FIRE** to shoot, and tap **Center** anytime to recalibrate.

---

## Android APK Packaging & Deployment (Capacitor Ready)

Because some mobile browsers restrict `screen.orientation.lock('landscape')` outside installed PWAs or fullscreen taps, this repository includes `capacitor.config.json` (`com.arlaserwar.alieninvasion`, `webDir: "dist"`, `androidScheme: "https"`) for building an installable Android APK with a native landscape lock:

1. **Build the web bundle:**
   ```bash
   npm install
   npm run build
   ```
2. **Add Capacitor & Android platform:**
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   npx cap sync android
   ```
3. **Lock 16:9 Landscape & Grant Permissions in `android/app/src/main/AndroidManifest.xml`:**
   - Add `android:screenOrientation="sensorLandscape"` to your `<activity>` tag so the APK stays strictly in 16:9 landscape.
   - Add camera & sensor declarations:
     ```xml
     <uses-permission android:name="android.permission.CAMERA" />
     <uses-feature android:name="android.hardware.camera" android:required="false" />
     <uses-feature android:name="android.hardware.sensor.gyroscope" android:required="false" />
     ```
4. **WebView Camera Permissions (`MainActivity`):** Override `WebChromeClient.onPermissionRequest` to grant `PermissionRequest.RESOURCE_VIDEO_CAPTURE` after requesting runtime `Manifest.permission.CAMERA`.
5. **Build the APK in Android Studio:**
   ```bash
   npx cap open android
   ```

### Alternative: Instant PWA Install via Android Chrome
Deploy `dist/` over HTTPS, open in **Google Chrome for Android** (with **Google Play Services for AR** installed for WebXR `immersive-ar`), and tap **⋮ → Install app**.
