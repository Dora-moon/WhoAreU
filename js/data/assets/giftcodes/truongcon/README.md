# TRUONGCON Giftcode Cinematic Assets

Drop your cinematic video assets into this folder so the `#giftcodeVideoOverlay` plays automatically when a player successfully redeems the `TRUONGCON` giftcode (case-insensitive):

- **`cinematic.mp4`** *(required for video playback)* — Recommended H.264 MP4, 16:9 aspect ratio (e.g. `1280×720` or `1920×1080`).
- **`poster.webp`** *(optional)* — Thumbnail image shown before the video starts playing.

## Notes
- If `cinematic.mp4` is missing or fails to load, the overlay safely displays a friendly fallback message with an immediate **Close** button.
- Giftcode rewards are **never** blocked by missing or broken video assets.
- Background music (BGM) is temporarily paused while the video plays and restored only if it was playing beforehand.
