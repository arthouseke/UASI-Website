# Arthouse Video Player - System Specification

Status: as-built, 2026-09-14. Covers src/components/VideoPlayer.tsx, src/components/PlayerControls.tsx,
src/components/PausePanel.tsx, the watch page (src/app/watch/[id]/page.tsx), and the ingest pipeline
inputs that feed it (stage0-probe, stage3-audio, stage4-package, films.ts).

## 1. Architecture overview

The player is a thin React wrapper around Shaka Player v5.2.5 for HLS/DASH CMAF streams, with a native
HTML5 video fallback for direct MP4/WebM sources. Three components own distinct jobs:

- VideoPlayer: engine + data. Owns Shaka lifecycle, track discovery, selection handlers, error
  handling, playback observation, and every piece of state the controls need.
- PlayerControls: chrome. Transport, scrubber (with chapter markers), ticket-stub chips for audio,
  subtitles and quality, settings drawer (speed, quality, subs, audio, PiP, stats, details overlay).
- PausePanel: the pause info overlay (title, year, runtime, genres, action bar).

The source type is decided by the URL: a src matching a .m3u8 suffix selects Shaka; anything else
plays through the native element. All media (manifests, segments, subtitles) flows through a local
proxy (toProxyUrl) that rewrites absolute R2 URLs and returns clean 404s, so Shaka never sees an
HTML error page.

## 2. Input contract (props)

| Prop | Type | Meaning | Producer |
| --- | --- | --- | --- |
| src | string | Stream URL (.m3u8, else direct) | films.video_url / dash_url |
| poster | string | Poster for the element | films.hero (active frame) |
| fit | default / stage | Aspect box: stage = 16:9 max 85vh | watch page / PreviewStep |
| info | PlayerFilmInfo | Pause overlay data | watch page (director, genres, synopsis) |
| subtitles | {lang,label,url}[] | Sidecar subtitle files rendered natively | films.metadata.subtitles |
| audioLabels | {key,lang,kind,label}[] | Wizard-authored audio display names | films.metadata.tracks.audio |
| subtitleLabels | {lang,label}[] | Wizard-authored subtitle display names | films.metadata.tracks.subtitles |
| chapters | {time,label}[] | Chapter markers for the scrubber | films.metadata.chapters |
| onEnded | (): void | End-of-stream callback | watch page |
| sessionId | string | Playback session id | watch page (uuid) |
| onPlaybackProgress | fn | Monotonic watched-seconds reports | watch page / Studio |

The three label arrays are overlays: applied to manifest data at list-build time, never written back
into the ladder.

## 3. Load lifecycle

1. isHls is derived from src. On mount (or retry) the load effect runs.
2. Native path: attach element listeners, set source, respect the volume / rate localStorage prefs.
3. Shaka path:
   a. MSE pre-flight: fires only when NONE of the encoded codec combos (avc1+aac, vp09+aac,
      hev1+aac) is MSE-decodable; a readable message replaces any crash surface.
   b. shaka.polyfill.installAll(), then configure() with the defaults plus abr settings.
      Intentional omission: no manifest.hls override, so 4K VP9/HEVC rungs keep their real CODECS
      from the master playlist.
   c. A MediaCapabilities.decodingInfo patch whitelists avc1/avc3, vp09, vp8, mp4a and opus as
      supported, keeping decoder-capable rungs (HEVC is excluded on machines without it).
   d. player.load(src); a request filter routes every URI through toProxyUrl.
   e. After load: duration, qualities, quality-pref restore, then track discovery (section 5), and
      a one-shot diagnostic dump printed as [VideoPlayer] ladder ready.
   f. Listener wiring: error, adaptation, trackschanged (re-syncs qualities), and the video element
      events that drive chrome state.
4. Teardown: unload + destroy on src change; Retry re-runs the whole effect.

The load effect is idempotent per src and guarded by a load token so stale async completions are
ignored after a source change.

## 4. Errors

describeError maps Shaka codes (1000/1001/1002/1003/2000/4032/4000) and HTTP statuses to plain
language; the overlay offers Retry. Missing media returns a clean text/plain 404 from the proxy
(Stream not found (404)), never the R2 HTML error page. The MSE pre-flight and the control
handlers surface specific messages instead of silent failure.

## 5. Track model

### 5.1 Quality

- syncQuals reads getVariantTracks, dedupes heights, and lists a height only when it is below 2160
  OR at least one rung at that height passes codecOk (which tests both hev1 and hvc1 box types and
  VP9 strings against MediaSource.isTypeSupported).
- Auto defaults to 1080p (MAX_AUTO_HEIGHT) unless the user pins a rung.
- selectQuality prefers the first rung at that height whose codec is MSE-decodable (so 4K selects
  the VP9 rung on Windows rather than the undecodable HEVC rung), disables ABR, calls
  selectVariantTrack(variant, clearBuffer true), persists ah_quality, and when nothing at that
  height is decodable it shows an explanatory notice. Every click logs [Player] quality request
  with the per-codec MSE verdicts and method availability.
- The quality chip reads `AUTO` or the pinned height; **2160 is presented as `4K`** in both the chip
  and the list, with a Newsprint pill tag on the 2160p row. Every other rung is plain `<height>P`.

### 5.2 Audio

- The pipeline assigns each SOURCE audio track a distinct packager-valid language so the player can
  switch between tracks: real tags are used when present, otherwise the roster zxx, mul, mis is
  consumed in track order. A track and its stereo downmix share the track language; the 5.1 and
  the downmix are separate HLS groups (a-t{track}-5 and a-t{track}-2).
- Listing: one entry per (language, kind) from getVariantTracks, where kind = 5 for 6+ channels
  else 2; the entry key is lang|kind (Shaka 5.2.5 exposes no HLS audio group id). Display names
  come from the wizard overrides (audioLabels keyed the same way) and read Audio - 5.1 /
  Audio - Stereo by default for untagged tracks.
- Selection order: (1) a variant with the same video rung whose (language, kind) matches, via
  selectVariantTrack; (2) Shaka getAudioTracks matched by language and channel count, via
  selectAudioTrack; (3) selectAudioLanguage. Every click logs [Player] audio key with the Shaka
  audio-track list and method availability.
- The audio chip is shown only when there are 2+ distinct entries.
- **Default track: stereo.** The manifest's DEFAULT audio group is usually the 5.1 mix, which is
  the wrong default for laptop and phone speakers. Once per load (`audioAppliedRef`) the hook picks
  a persisted `ah_audio` preference (`lang|kind`) if one exists, otherwise the first stereo track,
  and switches to it. There is no "Default" option in the chip — stereo is a real, selectable track
  and it is already selected.
- Selection: `selectAudio(key)` reads the index out of the key (`lang|kind|index`), calls
  selectAudioTrack, and persists `lang|kind` (indices are not stable across manifests).

### 5.3 Subtitles

- Two sources merge into one CC list: embedded tracks from Shaka getTextTracks (keyed shaka:lang)
  and sidecar files from the subtitles prop (keyed side:n, rendered as native TextTracks with a VTT
  parser). A sidecar with the same lang and label replaces the embedded copy.
- Selection: a sidecar pick hides any Shaka text and toggles native tracks; an embedded pick uses
  setTextTrackVisibility with selectTextLanguage; Off disables both. Overrides from subtitleLabels
  rename embedded entries by language.
- Sidecar files are produced in the upload wizard (Tracks and Subtitles card: SRT/VTT/ASS/SSA
  uploaded to the films bucket) and read from films.metadata.subtitles.

### 5.4 Chapters

- Pipeline: stage0 runs ffprobe with -show_chapters and stores {start_sec, end_sec, title} on
  films.metadata.chapters; films.ts maps them to {time: start_sec, label: title}.
- Player: the watch page passes chapters; PlayerControls renders markers on the scrubber (positioned
  at real timestamps, never decorative ticks) and CH-prev / CH-next buttons (the transport shows
  those instead of the -/+10s buttons whenever chapters exist). The scrubber's hover bubble names
  the chapter under the pointer alongside the timecode.
- A chapters chip (list icon + count) opens the chapter list — **manually only, never on pause**.
  The chip and the panel do not render at all when `chapters.length === 0`.
- Chapters and the pause details overlay share one frame (`components/player/SidePanel.tsx`): flat
  Void, hairline left edge, mono header + count, one close `×`, and the same `ah-side-panel`
  enter/exit motion (`pause-panel-in` 0.28s / `pause-panel-out` 0.22s, held mounted for
  `SIDE_PANEL_EXIT_MS = 220` so the exit can play). Both close from the `×`, from Escape, or from
  their own trigger, and both swallow their own pointer events — `pointer-events` only affects
  hit-testing, not propagation, so without that a click on a chapter row would also play/pause the
  film behind it.
- **Chapters is a real layout column.** It renders as a flex sibling of the video stage inside the
  player shell, so opening it shrinks the video instead of covering it. Below the app's mobile
  breakpoint (768px, `useCompact`) it switches to `overlay` and floats over the video instead. The
  details overlay is always an overlay; only chapters reflows the video.
- Opening chapters suppresses the details overlay for that pause and the pause effect early-returns
  while it is open (via `rightPanelRef`), so closing the list does not summon the details overlay. It
  persists during playback until dismissed; seeking from a row does not close it. The active chapter
  carries a `NOW` tag and a Riso progress rail.

## 6. Controls and settings

- Transport (three zones): timecode + volume on the left; chapter nav flanking a larger play button
  in the centre; ticket-stub chips (audio, CC, quality), chapters, settings and fullscreen on the
  right. The scrubber sits above the transport inside the island.
- The island is **permanent inline**: chrome only auto-hides in fullscreen, and only while playing
  and not buffering (2.6s). Leaving fullscreen always restores it. The cursor is hidden only when
  fullscreen + chrome hidden + playing.
- The watch page renders the player full-bleed with **no top banner** (no Back/title/Details strip
  over the video). The film's dossier stays reachable from the details overlay's "Film Details" link,
  and browser back still leaves the page. The player shell — the flex row holding the stage plus the
  panels — is the fullscreen target, so the chapter column is part of fullscreen too.
- Surface click toggles play/pause after a 200ms deferral, so the first half of a double-click never
  toggles playback; double-click toggles fullscreen.
- Settings menu (click/keyboard only — it never opens on hover): Speed (submenu), Picture-in-Picture,
  Details overlay, Video stats. `role="menu"` with arrows/Home/End, Escape closes and returns focus to
  the trigger, Tab closes without stealing focus, and only one popover is open at a time. The chip
  popovers share the same keyboard contract (`useMenuKeys`); listboxes open on the active option,
  menus on the first item.
- Every icon/chip control carries `.ah-ctl` (globals.css) so hover, `:focus-visible` and `[disabled]`
  colours actually apply — an inline `color` used to beat the stylesheet silently. Disabled controls
  are Smoke at 55% (WCAG 1.4.3 exempts inactive components).
- Preferences persist in localStorage: ah_volume, ah_rate, ah_quality, ah_audio, ah_pause_info.
- Keyboard: space/k play-pause, j/l ±10s, ←/→ ±5s, ↑/↓ volume, m mute, n stats, f fullscreen, 0-9
  seek to a tenth. Focused buttons own Space/Enter and open menus own their arrow keys, so a focused
  control never double-fires.
- Scrubber: `role="slider"` with aria-valuetext, ←/→ ±5s, PageUp/PageDown ±30s, Home/End. Volume is
  a keyboard-operable slider too; the speaker button always toggles mute.
- PausePanel appears after a real pause (~2s, not transient interruptions), on the same `SidePanel`
  frame as the chapter list (close `×`, Escape, same in/out motion), and stays an overlay so it never
  resizes the video. It carries the film meta and the "Film Details" link.
- The buffering spinner waits ~400ms (`DelayedSpinner` mounts only while buffering) so a micro-stall
  never flashes.

## 7. Playback observation (Studio measurement)

The watch page creates a session id (secure-context-safe uuid) and passes it plus an
onPlaybackProgress callback. The player tracks the monotonic maximum of watched seconds in a ref
and calls the callback at most every 5s with {watchedSeconds, duration: {known, seconds}}; the watch
page posts it to /api/studio/playback (fire-and-forget, keepalive). The server derives completion
percent; the client never computes percentages.

## 8. Diagnostics

- **Video stats** (Settings → Video stats, or `n`): a top-left click-through overlay that re-samples
  `getDiagnostics()` at 2 Hz while open. Reads the engine and media element directly, so the panel
  costs no React renders anywhere else and the hook stays out of state. Sections:
  Playback (resolution, playing rung, quality mode, dropped/total frames, decoded frames, rate,
  volume), Stream (video codec, colour space — primaries + transfer function of the playing variant
  in plain names, audio codec, frame rate, bitrate, ABR connection estimate, buffer health, buffered
  ranges, duration, position) and Tracks (audio label, language, channel layout, subtitles).
- The panel reports playback facts only — **no URLs, hostnames, query strings, tokens or ids** — so
  it can never leak distribution credentials or storage paths. Colour space reads `colorGamut` /
  `hdr` from the active variant (`srgb` → Rec.709, `rec2020` → Rec.2020, `p3` → Display P3;
  `PQ` → HDR10, `HLG` → HLG, `SDR` → SDR) and shows `—` when the manifest declares no colour flags,
  which is the current state for every ladder the packager writes.
- [VideoPlayer] ladder ready (console.info, visible by default): per variant {height, codec,
  audioGroup, lang, channels} plus the text-track list. One paste tells whether the ladder exposes
  4K VP9 or HEVC, the audio tracks and groups, and the subtitle track.
- Control logs: [Player] quality request, [Player] audio key, [Player] subtitle toggle log inputs,
  MSE-decodability of the relevant codecs, and whether the Shaka methods exist.

## 9. Pipeline coupling (what feeds the player)

| Piece | Produces | Consumed by |
| --- | --- | --- |
| stage0 probe (-show_chapters) | audio_tracks / subtitle_tracks / chapters metadata | wizard readouts, chapters |
| stage3 audio | per-track labels, distinct languages (zxx/mul/mis), group ids, manifests | player overrides, packager tagging |
| stage4 package | language + hls_name + hls_group_id per audio file; WebVTT text tracks | manifest Shaka parses |
| films.ts / metadata | tracks.audio, tracks.subtitles, subtitles (sidecar), chapters | watch page - player props |
| upload wizard | sidecar subtitle uploads and name overrides | films.metadata.tracks / subtitles |

## 10. Known constraints

- Shaka 5.2.5 exposes no HLS audio group id on variants; switching between same-language renditions
  works only because the pipeline keeps source-track languages distinct.
- Browser MSE codec caps decide which rungs appear and play; 4K VP9 is the portable 4K option and
  HEVC is device-dependent. MSE itself can be absent in embedded webviews; the pre-flight surfaces
  a readable message instead of a crash.
- Ladder-carried features (4K rungs, distinct audio languages, packaged text, chapters) require a
  film encoded with the current pipeline; display names and sidecar subtitles apply immediately
  without re-encoding.
- crypto.randomUUID needs a secure context; the player uses a v4 fallback generator otherwise.