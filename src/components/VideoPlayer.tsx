'use client';

import { useRef, useState, useEffect } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize, Minimize } from 'lucide-react';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  title?: string;
  onEnded?: () => void;
}

export default function VideoPlayer({ src, poster, title, onEnded }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onTimeUpdate = () => { setCurrentTime(video.currentTime); };
    const onLoadedMetadata = () => { setDuration(video.duration); };
    const onEndedHandler = () => { setPlaying(false); onEnded?.(); };
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('loadedmetadata', onLoadedMetadata);
    video.addEventListener('ended', onEndedHandler);
    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('ended', onEndedHandler);
    };
  }, [onEnded]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (playing) { videoRef.current.pause(); setPlaying(false); }
    else { videoRef.current.play(); setPlaying(true); }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !muted;
    setMuted(!muted);
  };

  const handleVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseFloat(e.target.value);
    if (!videoRef.current) return;
    videoRef.current.volume = v;
    setVolume(v);
    if (v === 0) { videoRef.current.muted = true; setMuted(true); }
    else if (muted) { videoRef.current.muted = false; setMuted(false); }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const t = parseFloat(e.target.value);
    if (!videoRef.current) return;
    videoRef.current.currentTime = t;
    setCurrentTime(t);
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen();
      setFullscreen(true);
    } else {
      await document.exitFullscreen();
      setFullscreen(false);
    }
  };

  useEffect(() => {
    const onFSChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFSChange);
    return () => document.removeEventListener('fullscreenchange', onFSChange);
  }, []);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', background: '#000', overflow: 'hidden', borderRadius: 2 }}>
      <video ref={videoRef} src={src} poster={poster} onClick={togglePlay} style={{ width: '100%', display: 'block', maxHeight: '80vh', cursor: 'pointer' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
        {!playing && (
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(109,0,26,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', pointerEvents: 'auto' }} onClick={togglePlay}>
            <Play size={28} fill="#F4EFE7" color="#F4EFE7" style={{ marginLeft: 4 }} />
          </div>
        )}
      </div>
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 100%)', padding: '40px 20px 12px', opacity: playing ? 0 : 1, transition: 'opacity 0.3s' }}
        onMouseEnter={e => { if (playing) e.currentTarget.style.opacity = '1'; }}
        onMouseLeave={e => { if (playing) e.currentTarget.style.opacity = '0'; }}>
        {title && <div style={{ fontSize: 13, fontWeight: 600, color: '#F4EFE7', marginBottom: 8, fontFamily: "'Inter', sans-serif" }}>{title}</div>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 11, color: 'rgba(244,239,231,0.6)', fontFamily: "'Inter', sans-serif", minWidth: 36 }}>{formatTime(currentTime)}</span>
          <input type="range" min={0} max={duration || 0} value={currentTime} onChange={handleSeek} style={{ flex: 1, height: 4, accentColor: '#6d001a', cursor: 'pointer' }} />
          <span style={{ fontSize: 11, color: 'rgba(244,239,231,0.6)', fontFamily: "'Inter', sans-serif", minWidth: 36 }}>{formatTime(duration)}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8 }}>
          <button onClick={togglePlay} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#F4EFE7', padding: 0, display: 'flex' }}>
            {playing ? <Pause size={16} /> : <Play size={16} fill="#F4EFE7" color="#F4EFE7" />}
          </button>
          <button onClick={toggleMute} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#F4EFE7', padding: 0, display: 'flex' }}>
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={handleVolume} style={{ width: 64, height: 4, accentColor: '#6d001a', cursor: 'pointer' }} />
          <div style={{ flex: 1 }} />
          <button onClick={toggleFullscreen} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#F4EFE7', padding: 0, display: 'flex' }}>
            {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
