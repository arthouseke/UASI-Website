'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Play, X, CreditCard, User, Camera, XCircle, Loader, Shield } from 'lucide-react';
import { useWindowWidth } from '@/lib/data';
import { getAllFilms } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import type { Database } from '@/lib/supabase/types';
import { createClient } from '@/lib/supabase/client';

interface WatchHistoryEntry {
  film_id: number;
  progress: number;
  watched_at: string;
}

const SMOKE = '#9BA0AC';

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '10px 12px',
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
  color: '#EDE6D6', fontSize: 13,
  fontFamily: "'Hanken Grotesk', sans-serif",
   boxSizing: 'border-box',
  transition: 'border 0.2s, background 0.2s',
};

const inputFocusStyle: React.CSSProperties = {
  ...inputStyle,
  border: '1px solid rgba(155,160,172,0.4)',
  background: 'rgba(155,160,172,0.03)',
};

const COUNTRIES = [
  'Argentina', 'Australia', 'Brazil', 'Canada', 'China', 'Colombia', 'Denmark',
  'Egypt', 'Finland', 'France', 'Germany', 'Ghana', 'Greece', 'India',
  'Indonesia', 'Iran', 'Ireland', 'Israel', 'Italy', 'Japan', 'Jordan',
  'Kenya', 'Lebanon', 'Malaysia', 'Mexico', 'Morocco', 'Netherlands',
  'New Zealand', 'Nigeria', 'Norway', 'Pakistan', 'Peru', 'Philippines',
  'Poland', 'Portugal', 'Romania', 'Senegal', 'Serbia', 'Singapore',
  'South Africa', 'South Korea', 'Spain', 'Sweden', 'Switzerland',
  'Tanzania', 'Thailand', 'Turkey', 'Uganda', 'United Arab Emirates',
  'United Kingdom', 'United States', 'Vietnam', 'Zambia', 'Zimbabwe',
];

const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'];

export default function ProfilePage() {
  const router = useRouter();
  const w = useWindowWidth();
  const isMobile = w < 768;
  const pad = isMobile ? 24 : 64;
  const supabase = createClient();

  const [hoveredWL, setHoveredWL] = useState<number | null>(null);
  const [films, setFilms] = useState<Film[]>([]);
  const [watchlistFilmIds, setWatchlistFilmIds] = useState<number[]>([]);
  const [watchHistory, setWatchHistory] = useState<WatchHistoryEntry[]>([]);
  const [recentFilms, setRecentFilms] = useState<(Film & { progress: number; watched_at: string })[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState('');
  const [dob, setDob] = useState('');
  const [country, setCountry] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cropOpen, setCropOpen] = useState(false);
  const [cropImage, setCropImage] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [subscription, setSubscription] = useState<{ plan: string; status: string; current_period_end: string } | null>(null);
  const [memberSince, setMemberSince] = useState<string | null>(null);
  const [subscribing, setSubscribing] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setEmail(user.email ?? '');
        const { data: profile } = await (supabase.from('profiles') as any)
          .select('*')
          .eq('id', user.id)
          .single() as { data: Database['public']['Tables']['profiles']['Row'] | null; error: any };
        if (profile) {
          setDisplayName(profile.display_name || '');
          setAvatarUrl(profile.avatar_url);
          setGender(profile.gender || '');
          setDob(profile.date_of_birth || '');
          setCountry(profile.country || '');
          setUsername(profile.display_name || user.email?.split('@')[0] || '');
          if (profile.role) setRole(profile.role);
          if (profile.created_at) setMemberSince(String(new Date(profile.created_at).getFullYear()));
        } else {
          setUsername(user.email?.split('@')[0] || '');
        }
      }
      const allFilms = await getAllFilms();
      setFilms(allFilms);
      let ids: number[] = [];
      try {
        const res = await fetch('/api/watchlist');
        const json = await res.json();
        if (json.watchlist && json.watchlist.length > 0) {
          ids = json.watchlist.map((w: any) => w.film_id);
        }
      } catch {}
      try {
        const stored = JSON.parse(localStorage.getItem('arthouse_watchlist') || '[]');
        if (stored.length > 0) {
          const localIds = stored.map((f: any) => f.id).filter(Boolean);
          localIds.forEach((id: number) => { if (!ids.includes(id)) ids.push(id); });
        }
      } catch {}

      setWatchlistFilmIds(ids);

      try {
        const histRes = await fetch('/api/watch-history');
        const histJson = await histRes.json();
        if (histJson.history && histJson.history.length > 0) {
          setWatchHistory(histJson.history);
        }
      } catch {}

      const { data: subData } = await (supabase.from('subscriptions') as any)
        .select('plan, status, current_period_end')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (subData) setSubscription(subData);

      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (films.length > 0 && watchHistory.length > 0) {
      const derived = watchHistory
        .map(entry => {
          const film = films.find(f => f.id === entry.film_id);
          if (!film) return null;
          return { ...film, progress: entry.progress, watched_at: entry.watched_at };
        })
        .filter((f): f is Film & { progress: number; watched_at: string } => !!f);
      setRecentFilms(derived);
    }
  }, [films, watchHistory]);

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const goToFilm = (film: Film) => router.push(`/film/${film.id}`);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { alert('File too large. Max 2MB.'); return; }
    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setCropImage(reader.result as string);
      setCropOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const uploadAvatar = async (): Promise<string | null> => {
    if (!avatarFile) return avatarUrl;
    const ext = avatarFile.name.split('.').pop();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const filePath = `${user.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from('avatars')
      .upload(filePath, avatarFile, { upsert: true });
    if (error) { console.error('Upload error:', error); return null; }
    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);
    return publicUrl;
  };

  const handleSave = async () => {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const url = await uploadAvatar();
      const { error } = await (supabase.from('profiles') as any)
        .upsert({
          id: user.id,
          display_name: displayName || username,
          avatar_url: url,
          gender,
          date_of_birth: dob,
          country,
        });
    if (error) console.error('Save error:', error);
    else { setAvatarUrl(url); setAvatarFile(null); setAvatarPreview(null); }
    setSaving(false);
    setEditOpen(false);
  };

  const onCropComplete = useCallback((_croppedArea: Area, croppedPixels: Area) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  const createImage = (url: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });

  const applyCrop = async () => {
    if (!cropImage || !croppedAreaPixels || !avatarFile) return;
    const image = await createImage(cropImage);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y, width, height } = croppedAreaPixels;
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(image, x, y, width, height, 0, 0, width, height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, avatarFile.type));
    if (!blob) return;
    const croppedFile = new File([blob], avatarFile.name, { type: avatarFile.type });
    setAvatarFile(croppedFile);
    setAvatarPreview(URL.createObjectURL(blob));
    if (fileInputRef.current) fileInputRef.current.value = '';
    setCropOpen(false);
    setCropImage(null);
    setZoom(1);
  };

  const cancelCrop = () => {
    setCropOpen(false);
    setCropImage(null);
    setAvatarFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const avatarInitial = (displayName || username || '?').charAt(0).toUpperCase();

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#050505', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader size={24} color="#2D5FE8" style={{ animation: 'spin 1s linear infinite' }} />
      </div>
    );
  }

  return (
    <div className="page-fade" style={{
      minHeight: '100vh', background: '#050505', color: '#EDE6D6',
      fontFamily: "'Hanken Grotesk', sans-serif",
      padding: `${isMobile ? 28 : 48}px ${pad}px 80px`,
    }}>
      <div style={{ marginBottom: 48 }}>
        <div style={{
          display: 'flex', alignItems: isMobile ? 'flex-start' : 'center',
          justifyContent: 'space-between', gap: 24, flexWrap: 'wrap',
        }}>
          <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
            <div style={{
              width: 80, height: 80, borderRadius: '50%', flexShrink: 0,
              background: 'linear-gradient(135deg, #E8362F 0%, #2a1a00 60%, #E8362F 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 26, fontWeight: 800, color: '#EDE6D6',
              border: '2px solid rgba(155,160,172,0.25)',
              boxShadow: '0 4px 20px rgba(155,160,172,0.12)',
              position: 'relative', overflow: 'hidden',
            }}>
              {avatarUrl ? (
                <img src={avatarUrl} alt="avatar"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
              ) : (
                <span style={{ fontSize: 28, fontWeight: 800, color: '#EDE6D6' }}>{avatarInitial}</span>
              )}
            </div>
            <div>
              <h1 style={{
                margin: '0 0 2px', fontSize: isMobile ? 26 : 34, fontWeight: 800,
                letterSpacing: '-0.02em', color: '#EDE6D6', lineHeight: 1,
                fontFamily: "'Syne', sans-serif",
              }}>{greeting()}, {displayName || username}</h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#2D5FE8', border: '1px solid rgba(45,95,232,0.35)', padding: '3px 10px', fontFamily: "'IBM Plex Mono', monospace" }}>{subscription && subscription.status === 'active' ? (subscription.plan === 'standard' ? 'Standard' : subscription.plan) : 'Free'}</span>
                {country && <span style={{ fontSize: 11, color: '#9BA0AC' }}>{country}</span>}
                {country && <span style={{ color: 'rgba(155,160,172,0.3)', fontSize: 11 }}>·</span>}
                {watchHistory.length > 0 && <span style={{ fontSize: 11, color: '#9BA0AC' }}>{watchHistory.length} film{watchHistory.length === 1 ? '' : 's'} watched</span>}
                {watchHistory.length > 0 && <span style={{ color: 'rgba(155,160,172,0.3)', fontSize: 11 }}>·</span>}
                {memberSince && <span style={{ fontSize: 11, color: '#9BA0AC' }}>Member since {memberSince}</span>}
              </div>
            </div>
          </div>
          <button onClick={() => setEditOpen(true)}
            style={{
              padding: '9px 20px', background: 'transparent',
              border: '1px solid rgba(155,160,172,0.4)',
              color: SMOKE, fontSize: 11, fontWeight: 700,
              letterSpacing: '0.08em', textTransform: 'uppercase',
              cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif",
              transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 8,
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(155,160,172,0.08)'; e.currentTarget.style.borderColor = SMOKE; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'rgba(155,160,172,0.4)'; }}>
            <User size={13} /> Edit Profile
          </button>
        </div>
      </div>

        {(() => {
          const watchlistFilms = films.filter(f => watchlistFilmIds.includes(f.id));
          return (
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.3fr 1fr',
            gap: isMobile ? 24 : 40,
            alignItems: 'start',
          }}>
            <div style={{
              background: '#161616',
              border: '1px solid rgba(155,160,172,0.06)',
              padding: isMobile ? 20 : 28,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                <div style={{ width: 3, height: 22, background: SMOKE }} />
                <span style={{ fontSize: 11, letterSpacing: '0.16em', color: SMOKE, textTransform: 'uppercase', fontWeight: 700 }}>My List</span>
                <span style={{ fontSize: 10, color: '#9BA0AC', marginLeft: 'auto' }}>{watchlistFilms.length} films</span>
              </div>
              {watchlistFilms.length === 0 ? (
                <div style={{ padding: '40px 0', textAlign: 'center', fontSize: 12, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}>Your watchlist is empty. Tap the + icon on any film to save it here.</div>
              ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? 90 : 110}px, 1fr))`,
                gap: '10px 8px',
              }}>
                {watchlistFilms.map((film, i) => (
                  <div key={film.id}
                    onClick={() => goToFilm(film)} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && goToFilm(film)}
                    onMouseEnter={() => setHoveredWL(i)}
                    onMouseLeave={() => setHoveredWL(null)}
                    style={{ cursor: 'pointer', transition: 'transform 0.2s, opacity 0.2s', transform: hoveredWL === i ? 'translateY(-4px)' : 'none', opacity: hoveredWL !== null && hoveredWL !== i ? 0.4 : 1 }}>
                    <div style={{ position: 'relative', width: '100%', aspectRatio: '2/3', borderRadius: 2, overflow: 'hidden', border: hoveredWL === i ? '1px solid rgba(155,160,172,0.4)' : '1px solid rgba(255,255,255,0.05)', boxShadow: hoveredWL === i ? '0 8px 24px rgba(0,0,0,0.6)' : '0 2px 6px rgba(0,0,0,0.3)', transition: 'all 0.2s' }}>
                      <img src={film.portrait} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      {hoveredWL === i && (
                        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                          <button style={{ width: 32, height: 32, borderRadius: '50%', background: '#E8362F', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Play size={12} fill="#050505" color="#050505" />
                          </button>
                          <button style={{ width: 32, height: 32, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <X size={12} color="#EDE6D6" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div style={{ marginTop: 6, paddingLeft: 1 }}>
                      <div style={{ fontSize: 10, color: '#9BA0AC', fontWeight: 600, lineHeight: 1.3 }}>{film.title}</div>
                      <div style={{ fontSize: 9, color: '#9BA0AC', marginTop: 1 }}>{film.year}</div>
                    </div>
                  </div>
                ))}
              </div>
              )}
            </div>

            <div style={{
              background: '#161616',
              border: '1px solid rgba(155,160,172,0.06)',
              padding: isMobile ? 20 : 28,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                <div style={{ width: 3, height: 22, background: SMOKE }} />
                <span style={{ fontSize: 11, letterSpacing: '0.16em', color: SMOKE, textTransform: 'uppercase', fontWeight: 700 }}>Recently Watched</span>
              </div>
              {recentFilms.length === 0 ? (
                <div style={{ padding: '40px 0', textAlign: 'center', fontSize: 12, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}>No recently watched films</div>
              ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                {recentFilms.map((film, i) => {
                  const dateStr = (() => {
                    const d = new Date(film.watched_at);
                    const diff = Date.now() - d.getTime();
                    const days = Math.floor(diff / 86400000);
                    if (days === 0) return 'Today';
                    if (days === 1) return 'Yesterday';
                    if (days < 7) return `${days} days ago`;
                    if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
                    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                  })();
                  return (
                  <div key={film.id} role="link" tabIndex={0} onClick={() => goToFilm(film)} onKeyDown={(e) => e.key === 'Enter' && goToFilm(film)} style={{
                    display: 'flex', alignItems: 'center', gap: 16, cursor: 'pointer',
                    padding: '14px 0',
                    borderBottom: i < recentFilms.length - 1 ? '1px solid rgba(155,160,172,0.06)' : 'none',
                    transition: 'opacity 0.15s',
                  }}>
                    <div style={{
                      width: 44, height: 66, borderRadius: 1, overflow: 'hidden', flexShrink: 0,
                      border: '1px solid rgba(255,255,255,0.05)',
                    }}>
                      <img src={film.portrait} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#EDE6D6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{film.title}</div>
                      <div style={{ fontSize: 10, color: '#9BA0AC', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>{film.year}</span>
                        <span style={{ color: 'rgba(155,160,172,0.2)' }}>·</span>
                        <span>{dateStr}</span>
                      </div>
                      <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1, maxWidth: 120, height: 2, background: 'rgba(255,255,255,0.08)' }}>
                          <div style={{ width: `${film.progress}%`, height: '100%', background: SMOKE }} />
                        </div>
                        <span style={{ fontSize: 9, color: 'rgba(155,160,172,0.6)' }}>{film.progress}%</span>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
              )}
            </div>
          </div>
          );
        })()}

      {cropOpen && (
        <>
          <div onClick={cancelCrop} style={{
            position: 'fixed', inset: 0, zIndex: 100,
            background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)',
          }} />
          <div style={{
            position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            zIndex: 110, width: isMobile ? '94%' : 480, background: '#1a1a1a',
            border: '1px solid rgba(155,160,172,0.15)',
            boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
            overflow: 'hidden',
          }}>
            <div style={{ position: 'relative', width: '100%', height: isMobile ? 300 : 380, background: '#000' }}>
              {cropImage && (
                <Cropper
                  image={cropImage}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  cropShape="round"
                  showGrid={false}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={onCropComplete}
                  style={{ containerStyle: { background: '#000' } }}
                />
              )}
            </div>
            <div style={{ padding: '16px 20px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <span style={{ fontSize: 9, letterSpacing: '0.18em', color: SMOKE, textTransform: 'uppercase', fontWeight: 600 }}>Crop Avatar</span>
                <span style={{ fontSize: 10, color: '#9BA0AC', marginLeft: 'auto' }}>Drag to adjust · Scroll to zoom</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                <span style={{ fontSize: 10, color: '#9BA0AC' }}>Zoom</span>
                <input type="range" min={1} max={3} step={0.05} value={zoom}
                  onChange={e => setZoom(Number(e.target.value))}
                  style={{ flex: 1, height: 3, accentColor: '#E8362F', cursor: 'pointer' }} />
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={cancelCrop}
                  style={{
                    flex: 1, padding: '10px', background: 'transparent',
                    border: '1px solid rgba(155,160,172,0.3)', color: SMOKE,
                    fontSize: 11, fontWeight: 600, letterSpacing: '0.1em',
                    textTransform: 'uppercase', cursor: 'pointer',
                    fontFamily: "'Hanken Grotesk', sans-serif",
                  }}>Cancel</button>
                <button onClick={applyCrop}
                  style={{
                    flex: 1, padding: '10px', background: '#E8362F',
                    border: '1px solid #E8362F', color: '#050505',
                    fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
                    textTransform: 'uppercase', cursor: 'pointer',
                    fontFamily: "'Hanken Grotesk', sans-serif",
                  }}>Apply</button>
              </div>
            </div>
          </div>
        </>
      )}

      {editOpen && (
        <>
          <div onClick={() => setEditOpen(false)} style={{
            position: 'fixed', inset: 0, zIndex: 80,
            background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
          }} />
          <div style={{
            position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            zIndex: 90, width: isMobile ? '90%' : 440, maxHeight: '90vh', overflowY: 'auto',
            background: '#1a1a1a',
            border: '1px solid rgba(155,160,172,0.15)',
            boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
            padding: isMobile ? 24 : 36,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
              <span style={{ fontSize: 9, letterSpacing: '0.18em', color: SMOKE, textTransform: 'uppercase', fontWeight: 600 }}>Edit Profile</span>
              <button onClick={() => setEditOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9BA0AC', padding: 0, display: 'flex' }}>
                <XCircle size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 28 }}>
              <div style={{
                width: 68, height: 68, borderRadius: '50%', flexShrink: 0,
                background: 'linear-gradient(135deg, #E8362F 0%, #2a1a00 60%, #E8362F 100%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 22, fontWeight: 800, color: '#EDE6D6',
                border: '2px solid rgba(155,160,172,0.2)',
                position: 'relative', overflow: 'hidden',
              }}>
                {(avatarPreview || avatarUrl) ? (
                  <img src={avatarPreview || avatarUrl!} alt="avatar"
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                ) : (
                  <span style={{ fontSize: 24, fontWeight: 800, color: '#EDE6D6' }}>{avatarInitial}</span>
                )}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                  onClick={() => fileInputRef.current?.click()}>
                  <Camera size={13} color={SMOKE} />
                  <span style={{ fontSize: 11, color: SMOKE, cursor: 'pointer', borderBottom: '1px solid rgba(155,160,172,0.3)' }}>Change photo</span>
                </div>
                <div style={{ fontSize: 10, color: '#9BA0AC', marginTop: 4 }}>PNG or JPG. Max 2MB.</div>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/jpg"
                  style={{ display: 'none' }} onChange={handleFileSelect} />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.1em', color: '#9BA0AC', textTransform: 'uppercase', display: 'block', marginBottom: 6, fontWeight: 500 }}>Display Name</label>
                <input type="text" value={displayName} onChange={e => setDisplayName(e.target.value)}
                  style={inputStyle}
                  onFocus={e => Object.assign(e.target.style, inputFocusStyle)}
                  onBlur={e => Object.assign(e.target.style, inputStyle)} />
              </div>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.1em', color: '#9BA0AC', textTransform: 'uppercase', display: 'block', marginBottom: 6, fontWeight: 500 }}>Username</label>
                <input type="text" value={username} onChange={e => setUsername(e.target.value)}
                  style={inputStyle}
                  onFocus={e => Object.assign(e.target.style, inputFocusStyle)}
                  onBlur={e => Object.assign(e.target.style, inputStyle)} />
              </div>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.1em', color: '#9BA0AC', textTransform: 'uppercase', display: 'block', marginBottom: 6, fontWeight: 500 }}>Email</label>
                <input type="email" value={email} readOnly
                  style={{ ...inputStyle, opacity: 0.5, cursor: 'not-allowed' }} />
              </div>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.1em', color: '#9BA0AC', textTransform: 'uppercase', display: 'block', marginBottom: 6, fontWeight: 500 }}>Gender</label>
                <select value={gender} onChange={e => setGender(e.target.value)}
                  style={{ ...inputStyle, cursor: 'pointer', appearance: 'none' }}>
                  <option value="">Select gender</option>
                  {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.1em', color: '#9BA0AC', textTransform: 'uppercase', display: 'block', marginBottom: 6, fontWeight: 500 }}>Date of Birth</label>
                <input type="date" value={dob} onChange={e => setDob(e.target.value)}
                  style={{ ...inputStyle, colorScheme: 'dark' }}
                  onFocus={e => Object.assign(e.target.style, inputFocusStyle)}
                  onBlur={e => Object.assign(e.target.style, inputStyle)} />
              </div>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.1em', color: '#9BA0AC', textTransform: 'uppercase', display: 'block', marginBottom: 6, fontWeight: 500 }}>Country</label>
                <select value={country} onChange={e => setCountry(e.target.value)}
                  style={{ ...inputStyle, cursor: 'pointer', appearance: 'none' }}>
                  <option value="">Select country</option>
                  {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div style={{
              marginTop: 24, padding: '16px', background: 'rgba(155,160,172,0.03)',
              border: '1px solid rgba(155,160,172,0.1)',
              borderRadius: 2,
            }}>
              {subscription && subscription.status === 'active' ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#EDE6D6' }}>{subscription.plan === 'standard' ? 'Standard Plan' : subscription.plan} · Active</div>
                    <div style={{ fontSize: 10, color: '#9BA0AC', marginTop: 2 }}>
                      {subscription.current_period_end ? `Renews ${new Date(subscription.current_period_end).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                    </div>
                  </div>
                  <span style={{ fontSize: 11, color: SMOKE, cursor: 'pointer', borderBottom: '1px solid rgba(155,160,172,0.3)' }}
                    onClick={() => window.open('https://billing.stripe.com/p/login/test', '_blank')}>Manage</span>
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#EDE6D6' }}>No Active Plan</div>
                    <div style={{ fontSize: 10, color: '#9BA0AC', marginTop: 2 }}>Subscribe to unlock unlimited streaming</div>
                  </div>
                  <button onClick={async () => {
                    const { data: { user } } = await supabase.auth.getUser();
                    if (!user) { router.push('/auth'); return; }
                    setSubscribing(true);
                    try {
                      const res = await fetch('/api/stripe/checkout', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ priceId: 'price_standard_monthly' }),
                      });
                      const json = await res.json();
                      if (json.url) window.location.href = json.url;
                    } catch {}
                    setSubscribing(false);
                  }} disabled={subscribing} style={{ padding: '8px 18px', background: '#E8362F', border: 'none', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif" }}>
                    {subscribing ? 'Loading...' : 'Subscribe'}
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 12, marginTop: 28 }}>
              <button onClick={handleSave} disabled={saving}
                style={{
                  flex: 1, padding: '12px', background: '#E8362F',
                  border: '1px solid #E8362F', color: '#050505',
                  fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
                  textTransform: 'uppercase', cursor: saving ? 'not-allowed' : 'pointer',
                  fontFamily: "'Hanken Grotesk', sans-serif", opacity: saving ? 0.6 : 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                }}>
                {saving ? <><Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> Saving...</> : 'Save Changes'}
              </button>
              <button onClick={() => { setEditOpen(false); setAvatarPreview(null); setAvatarFile(null); }}
                style={{
                  flex: 1, padding: '12px', background: 'transparent',
                  border: '1px solid rgba(155,160,172,0.3)', color: SMOKE,
                  fontSize: 11, fontWeight: 600, letterSpacing: '0.1em',
                  textTransform: 'uppercase', cursor: 'pointer',
                  fontFamily: "'Hanken Grotesk', sans-serif", transition: 'all 0.2s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(155,160,172,0.06)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>Cancel</button>
            </div>

            <Link href="/creator"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                width: '100%', marginTop: 16, padding: '10px',
                background: 'transparent', border: '1px solid rgba(255,255,255,0.06)',
                color: '#9BA0AC', fontSize: 11, fontWeight: 600, letterSpacing: '0.06em',
                textTransform: 'uppercase', cursor: 'pointer', textDecoration: 'none',
                fontFamily: "'Hanken Grotesk', sans-serif", transition: 'all 0.2s',
              }}
              onMouseEnter={e => { e.currentTarget.style.color = SMOKE; e.currentTarget.style.borderColor = 'rgba(155,160,172,0.3)'; }}
              onMouseLeave={e => { e.currentTarget.style.color = '#9BA0AC'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; }}>
              Creator Dashboard
            </Link>

            {role === 'admin' && (
              <Link href="/admin"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  width: '100%', marginTop: 12, padding: '10px',
                  background: 'transparent', border: '1px solid rgba(255,255,255,0.06)',
                  color: '#9BA0AC', fontSize: 11, fontWeight: 600, letterSpacing: '0.06em',
                  textTransform: 'uppercase', cursor: 'pointer', textDecoration: 'none',
                  fontFamily: "'Hanken Grotesk', sans-serif", transition: 'all 0.2s',
                }}
                onMouseEnter={e => { e.currentTarget.style.color = SMOKE; e.currentTarget.style.borderColor = 'rgba(155,160,172,0.3)'; }}
                onMouseLeave={e => { e.currentTarget.style.color = '#9BA0AC'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; }}>
                <Shield size={12} /> Admin Panel
              </Link>
            )}

            <button onClick={handleSignOut}
              style={{
                display: 'block', width: '100%', marginTop: 12, padding: '8px 0',
                background: 'none', border: 'none', cursor: 'pointer',
                color: '#444', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif",
                textAlign: 'center', transition: 'color 0.2s',
              }}
              onMouseEnter={e => e.currentTarget.style.color = '#E8362F'}
              onMouseLeave={e => e.currentTarget.style.color = '#444'}>
              Sign Out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
