// Catch-all so the media proxy can serve URIs with a shaka-recognizable
// extension in the path (e.g. /api/media/f.m3u8, /api/media/f.mp4). The actual
// object is resolved from the ?u= query param by the base handler.
export { GET } from '../route';
