'use client';

import { useRouter } from 'next/navigation';
import { Swiper, SwiperSlide } from 'swiper/react';
import { EffectCoverflow, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-coverflow';
import 'swiper/css/pagination';

export interface CollectionSlide {
  id: number;
  src: string;
  alt: string;
  title: string;
  slug: string;
}

export default function CollectionCoverflow({ slides }: { slides: CollectionSlide[] }) {
  const router = useRouter();

  if (slides.length === 0) return null;

  return (
    <div style={{ width: '100%', position: 'relative' }}>
      <style>{`
        .coverflow-wrap { width: 100%; }
        .coverflow-wrap .swiper-slide { width: 300px; height: 400px; }
        @media (max-width: 767px) {
          .coverflow-wrap .swiper-slide { width: 240px; height: 340px; }
        }
        .coverflow-wrap .swiper-slide-visible { opacity: 1; }
        .coverflow-wrap .swiper-slide:not(.swiper-slide-visible) { opacity: 0.3; }
        .coverflow-wrap .swiper-pagination { bottom: -36px !important; }
        .coverflow-wrap .swiper-pagination-bullet {
          width: 8px; height: 8px; background: rgba(237,230,214,0.25); opacity: 1;
          transition: all 0.25s ease; border-radius: 0;
        }
        .coverflow-wrap .swiper-pagination-bullet-active {
          background: #2D5FE8; width: 24px;
        }
        .coverflow-slide {
          width: 100%; height: 100%; cursor: pointer; position: relative;
          overflow: hidden; border: 1px solid rgba(255,255,255,0.06);
          transition: border 0.25s, transform 0.25s;
        }
        .coverflow-slide:hover, .coverflow-slide:focus-visible {
          border-color: rgba(45,95,232,0.6); transform: translateY(-4px);
        }
        .coverflow-slide:focus-visible {
          outline: 2px solid #2D5FE8; outline-offset: 2px;
        }
        .coverflow-overlay {
          position: absolute; inset: 0;
          background: linear-gradient(180deg, rgba(5,5,5,0.12) 0%, transparent 25%, rgba(5,5,5,0.75) 70%, #050505 100%);
          z-index: 1;
        }
        .coverflow-title {
          position: absolute; bottom: 16px; left: 16px; right: 16px; z-index: 2;
        }
      `}</style>
      <div className="coverflow-wrap" style={{ animation: 'fade-up 0.6s ease' }}>
        <Swiper
          effect="coverflow"
          grabCursor
          centeredSlides
          slidesPerView="auto"
          loop
          coverflowEffect={{ rotate: 40, stretch: 0, depth: 100, modifier: 1, slideShadows: true }}
          pagination={{ clickable: true }}
          modules={[EffectCoverflow, Pagination]}
          className="coverflow-wrap"
        >
          {slides.map((slide) => (
            <SwiperSlide key={slide.id}>
              <div
                className="coverflow-slide"
                role="link"
                tabIndex={0}
                onClick={() => router.push(`/browse?collection=${encodeURIComponent(slide.slug)}`)}
                onKeyDown={(e) => e.key === 'Enter' && router.push(`/browse?collection=${encodeURIComponent(slide.slug)}`)}
              >
                <img
                  src={slide.src}
                  alt={slide.alt}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.6) saturate(0.9)' }}
                  loading="lazy"
                />
                <div className="coverflow-overlay" />
                <div className="coverflow-title">
                  <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 16, color: '#EDE6D6', lineHeight: 1.15 }}>{slide.title}</div>
                </div>
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </div>
  );
}