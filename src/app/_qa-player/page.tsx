'use client';

import { useState } from 'react';
import VideoPlayer from '@/components/VideoPlayer';
import PlayerControls from '@/components/PlayerControls';
import { DEFAULT_CAPTION_PREFS } from '@/lib/captionPrefs';

const noop = () => {};

const CHAPTERS = [
  { time: 0, label: 'Opening' },
  { time: 4, label: 'Second scene' },
];

export default function QaPlayerPage() {
  const [open, setOpen] = useState(false);

  return (
    <div style={{ padding: 0 }}>
      <div style={{ height: 420, position: 'relative' }}>
        <VideoPlayer
          src="/_qa-player/master.m3u8"
          fit="stage"
          info={{ title: 'QA Player', year: '2026', detailHref: '/film/1' }}
          chapters={CHAPTERS}
        />
      </div>

      <div data-qa="standalone" style={{ marginTop: 20, padding: 12, background: '#050505' }}>
        <PlayerControls
          playing
          buffering
          currentTime={30}
          duration={120}
          buffered={[{ start: 0, end: 40 }]}
          volume={0.7}
          muted={false}
          rate={1}
          fullscreen={false}
          fullscreenSupported
          pipSupported
          pip={false}
          qualities={[{ height: 480 }, { height: 1080 }]}
          qualityHeight={1080}
          chapters={CHAPTERS}
          chaptersOpen={open}
          subtitles={[{ key: 'en', lang: 'en', label: 'English' }]}
          activeSubtitle={null}
          audioTracks={[
            { key: 'a', lang: 'en', kind: 'main', label: 'English · Surround' },
            { key: 'b', lang: 'en', kind: 'alt', label: 'English · Stereo Downmix' },
          ]}
          activeAudio="a"
          statsOn={false}
          infoOn={false}
          captionPrefs={DEFAULT_CAPTION_PREFS}
          onCaptionPrefs={noop}
          onPlayPause={noop}
          onSeek={noop}
          onSkip={noop}
          onVolume={noop}
          onToggleMute={noop}
          onRate={noop}
          onToggleFullscreen={noop}
          onTogglePip={noop}
          onQuality={noop}
          onSubtitle={noop}
          onAudio={noop}
          onToggleStats={noop}
          onToggleInfo={noop}
          onToggleChapters={() => setOpen(o => !o)}
        />
      </div>
    </div>
  );
}
